require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, Events } = require('discord.js');
const { fetchTeamClicks, formatMessage } = require('./gms');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID, CHANNEL_ID } = process.env;
const POST_TIME = process.env.POST_TIME || '00:05'; // heure de Paris, HH:MM
if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID || !CHANNEL_ID) {
  console.error('Il manque DISCORD_TOKEN, CLIENT_ID, GUILD_ID ou CHANNEL_ID dans .env');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

function parisNow() {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const g = (t) => p.find((x) => x.type === t).value;
  return { day: `${g('day')}/${g('month')}/${g('year')}`, hm: `${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`, key: `${g('year')}-${g('month')}-${g('day')}` };
}

function yesterdayLabel() {
  const d = new Date(Date.now() - 24 * 3600 * 1000);
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: '2-digit', month: '2-digit' }).format(d);
}

async function build(timeframe) {
  const rows = await fetchTeamClicks(timeframe);
  const title = timeframe === 'yesterday' ? `Clics de la journée d'hier (${yesterdayLabel()})` : `Clics d'aujourd'hui (jusqu'à ${parisNow().hm})`;
  return formatMessage(rows, title);
}

async function postDaily() {
  const channel = await client.channels.fetch(CHANNEL_ID);
  try {
    await channel.send(await build('yesterday'));
  } catch (e) {
    console.error('Erreur GetMySocial :', e.message);
    await channel.send('⚠️ Impossible de récupérer les clics GetMySocial : ' + e.message.slice(0, 500));
  }
}

client.once(Events.ClientReady, async () => {
  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), {
    body: [
      new SlashCommandBuilder()
        .setName('clics')
        .setDescription("Afficher les clics GetMySocial de toute l'équipe")
        .addStringOption((o) =>
          o.setName('jour').setDescription("Aujourd'hui (défaut) ou hier").addChoices({ name: "Aujourd'hui", value: 'today' }, { name: 'Hier', value: 'yesterday' })
        )
        .toJSON(),
    ],
  });
  console.log(`Bot connecté en tant que ${client.user.tag}.`);

  let lastKey = null;
  setInterval(() => {
    const n = parisNow();
    if (n.hm === POST_TIME && lastKey !== n.key) {
      lastKey = n.key;
      postDaily();
    }
  }, 30 * 1000);
  console.log(`Récap automatique chaque jour à ${POST_TIME} (heure de Paris), pour la journée de la veille.`);
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || i.commandName !== 'clics') return;
  await i.deferReply();
  try {
    await i.editReply(await build(i.options.getString('jour') || 'today'));
  } catch (e) {
    console.error('Erreur GetMySocial :', e.message);
    await i.editReply('⚠️ Impossible de récupérer les clics : ' + e.message.slice(0, 500));
  }
});

client.login(DISCORD_TOKEN);
