// Version simple : pas de bot Discord, juste un webhook de salon.
// npm start       -> tourne en continu et poste chaque jour à POST_TIME (heure de Paris)
// npm run now     -> poste tout de suite (pour tester)
require('dotenv').config();
const { fetchTeamClicks, formatMessage } = require('./gms');

const { DISCORD_WEBHOOK_URL } = process.env;
const POST_TIME = process.env.POST_TIME || '00:05';
if (!DISCORD_WEBHOOK_URL) {
  console.error('Il manque DISCORD_WEBHOOK_URL dans .env');
  process.exit(1);
}

function parisNow() {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const g = (t) => p.find((x) => x.type === t).value;
  return { hm: `${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`, key: `${g('year')}-${g('month')}-${g('day')}` };
}

async function send(content) {
  const r = await fetch(DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }) });
  if (!r.ok) throw new Error(`Discord a refusé le message (${r.status})`);
}

async function postYesterday() {
  try {
    const label = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(Date.now() - 24 * 3600 * 1000));
    await send(formatMessage(await fetchTeamClicks('yesterday'), `Clics de la journée d'hier (${label})`));
    console.log('Récap posté.');
  } catch (e) {
    console.error('Erreur :', e.message);
    await send('⚠️ Impossible de récupérer les clics GetMySocial : ' + e.message.slice(0, 500)).catch(() => {});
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
