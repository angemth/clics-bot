// Poste le récap des visites de la veille via un webhook Discord
// npm run now   -> poste tout de suite (test)
// npm start     -> poste chaque jour à POST_TIME (heure de Paris)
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

function yesterdayLabel() {
  const d = new Date(Date.now() - 24 * 3600 * 1000);
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long', day: '2-digit', month: '2-digit'
  }).format(d);
}

async function send(content) {
  const r = await fetch(DISCORD_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content })
  });
  if (!r.ok) throw new Error(`Discord ${r.status}`);
}

async function postYesterday() {
  try {
    const rows = await fetchTeamVisits('yesterday');
    const label = yesterdayLabel();
    await send(formatMessage(rows, label));
    console.log('Récap posté.');
  } catch (e) {
    console.error('Erreur :', e.message);
    await send('⚠️ Impossible de récupérer les clics : ' + e.message.slice(0, 500)).catch(() => {});
  }
}

if (process.argv.includes('--now')) {
  postYesterday().then(() => process.exit(0));
} else {
  let lastKey = null;
  setInterval(() => {
    const n = parisNow();
    if (n.hm === POST_TIME && lastKey !== n.key) {
      lastKey = n.key;
      postYesterday();
    }
  }, 30 * 1000);
  console.log(`Récap automatique chaque jour à ${POST_TIME} (heure de Paris).`);
}
