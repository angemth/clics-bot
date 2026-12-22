// Poste le récap des visites via un webhook Discord
// - Chaque jour à 00:00 : récap de la veille
// - Chaque dimanche à 00:00 : récap de la semaine (lundi → dimanche) en plus
// npm run now       -> poste le récap quotidien tout de suite (test)
// npm run weekly    -> poste le récap hebdo tout de suite (test)
// npm start         -> tourne en continu, poste automatiquement
require('dotenv').config();
const { fetchTeamVisits, formatMessage } = require('./gms');

const { DISCORD_WEBHOOK_URL } = process.env;
const POST_TIME = process.env.POST_TIME || '00:00';

if (!DISCORD_WEBHOOK_URL) {
  console.error('Il manque DISCORD_WEBHOOK_URL dans .env');
  process.exit(1);
}

function parisNow() {
  const p = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(new Date());
  const g = (t) => p.find((x) => x.type === t).value;
  const h = g('hour') === '24' ? '00' : g('hour');
  return { hm: `${h}:${g('minute')}`, key: `${g('year')}-${g('month')}-${g('day')}` };
}

function parisDayOfWeek() {
  // 0 = dimanche, 1 = lundi, ..., 6 = samedi
  const str = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris', weekday: 'short'
  }).format(new Date());
  return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[str] ?? -1;
}

function yesterdayLabel() {
  const d = new Date(Date.now() - 24 * 3600 * 1000);
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long', day: '2-digit', month: '2-digit'
  }).format(d);
}

// Calcule les dates lundi → dimanche de la semaine qui vient de finir
// Appelé dimanche à 00:00, donc "aujourd'hui" en heure de Paris = dimanche
// La semaine = lundi d'il y a 6 jours → dimanche d'hier (= samedi)...
// Non : tu veux lundi → dimanche, donc le dimanche = hier (samedi) ?
// En fait dimanche à minuit = début du lundi. La semaine = lundi -6j → dimanche -0j (hier).
// Mais "dimanche à 00:00" c'est techniquement déjà lundi 00:00...
// Le POST_TIME=00:00 se déclenche quand l'heure de Paris affiche 00:00.
// Si on est dimanche 23:59 → 00:00, on passe à lundi 00:00.
// Donc quand le bot poste "dimanche à minuit", on est en réalité lundi 00:00.
// La semaine = lundi -7j → dimanche -1j.
function weekRange() {
  // "Maintenant" en UTC, mais on raisonne en Paris
  const now = new Date();
  // Date d'hier en Paris (= dimanche, puisqu'on est lundi 00:00)
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
  // Jour de la semaine d'hier (devrait être dimanche = 0)
  const yParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short'
  }).formatToParts(yesterday);
  const yg = (t) => yParts.find(x => x.type === t).value;

  // Dimanche = fin de semaine. Lundi = dimanche - 6 jours.
  const sundayDate = new Date(`${yg('year')}-${yg('month')}-${yg('day')}T00:00:00`);
  const mondayDate = new Date(sundayDate.getTime() - 6 * 24 * 3600 * 1000);

  const fmt = (d) => d.toISOString().split('T')[0]; // YYYY-MM-DD
  const fmtFr = (d) => new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit'
  }).format(d);

  return {
    start_date: fmt(mondayDate),
    end_date: fmt(sundayDate),
    label: `semaine du ${fmtFr(mondayDate)} au ${fmtFr(sundayDate)}`
  };
}

async function send(content) {
  const r = await fetch(DISCORD_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content })
  });
  if (!r.ok) throw new Error(`Discord ${r.status}`);
}

async function postDaily() {
  try {
    const rows = await fetchTeamVisits({ timeframe: 'yesterday' });
    const label = yesterdayLabel();
    await send(formatMessage(rows, label));
    console.log('Récap quotidien posté.');
  } catch (e) {
    console.error('Erreur quotidien :', e.message);
    await send('⚠️ Impossible de récupérer les clics : ' + e.message.slice(0, 500)).catch(() => {});
  }
}

async function postWeekly() {
  try {
    const range = weekRange();
    const rows = await fetchTeamVisits({ start_date: range.start_date, end_date: range.end_date });
    await send(formatMessage(rows, range.label));
    console.log('Récap hebdo posté.');
  } catch (e) {
    console.error('Erreur hebdo :', e.message);
    await send('⚠️ Impossible de récupérer les clics hebdo : ' + e.message.slice(0, 500)).catch(() => {});
  }
}

if (process.argv.includes('--now')) {
  postDaily().then(() => process.exit(0));
} else if (process.argv.includes('--weekly')) {
  postWeekly().then(() => process.exit(0));
} else {
  let lastDailyKey = null;
  let lastWeeklyKey = null;

  setInterval(async () => {
    const n = parisNow();
    if (n.hm !== POST_TIME) return;

    const dayKey = n.key;

    // Récap quotidien (tous les jours)
    if (lastDailyKey !== dayKey) {
      lastDailyKey = dayKey;
      await postDaily();
    }

    // Récap hebdo (seulement le lundi à 00:00, car dimanche minuit = lundi 00:00)
    const dow = parisDayOfWeek(); // 1 = lundi
    if (dow === 1 && lastWeeklyKey !== dayKey) {
      lastWeeklyKey = dayKey;
      // Petit délai pour pas coller les deux messages
      await new Promise(r => setTimeout(r, 5000));
      await postWeekly();
    }
  }, 30 * 1000);

  console.log(`Récap quotidien chaque jour à ${POST_TIME} + récap hebdo chaque dimanche (heure de Paris).`);
}
