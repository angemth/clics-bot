// Récupère les visites de toute la team via le serveur MCP GetMySocial
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const GMS_URL = process.env.GMS_URL || 'https://mcp.getmysocial.com/mcp';

async function connect() {
  const token = process.env.GMS_TOKEN;
  if (!token) throw new Error('GMS_TOKEN manquant dans .env');

  const client = new Client({ name: 'clics-bot', version: '2.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(GMS_URL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } }
  });
  await client.connect(transport);
  return client;
}

async function fetchTeamVisits(opts = {}) {
  const teamId = process.env.GMS_TEAM_ID;
  if (!teamId) throw new Error('GMS_TEAM_ID manquant dans .env');

  const client = await connect();

  try {
    let allRows = [];
    let cursor = undefined;
    let hasMore = true;

    while (hasMore) {
      const args = {
        team_id: teamId,
        timezone: 'Europe/Paris',
        sort: '-pageviews',
        limit: 100
      };

      // Soit timeframe, soit start_date/end_date
      if (opts.start_date && opts.end_date) {
        args.start_date = opts.start_date;
        args.end_date = opts.end_date;
      } else {
        args.timeframe = opts.timeframe || 'yesterday';
      }

      if (cursor) args.cursor = cursor;

      const result = await client.callTool({
        name: 'get_link_metrics',
        arguments: args
      });

      // Le résultat MCP est dans result.content[0].text (JSON stringifié)
      let data;
      if (result.content && result.content[0]) {
        const text = result.content[0].text;
        try {
          data = JSON.parse(text);
        } catch {
          // Si c'est pas du JSON, c'est peut-être déjà un objet
          data = result.content[0];
        }
      } else {
        data = result;
      }

      // Extraire les rows
      const items = data.data || data.items || [];
      for (const d of items) {
        allRows.push({
          name: d.label || d.shortcode || d.name || 'Sans nom',
          visits: d.pageviews || 0
        });
      }

      // Pagination
      hasMore = data.has_more === true;
      cursor = data.next_cursor || null;
      if (!cursor) hasMore = false;
    }

    return allRows;
  } finally {
    try { await client.close(); } catch {}
  }
}

function formatMessage(rows, dateLabel) {
  if (!rows || rows.length === 0) return '⚠️ Aucune donnée trouvée.';

  // Trier par visites décroissantes
  rows.sort((a, b) => b.visits - a.visits);

  // Liens actifs (> 0 visites)
  const active = rows.filter(r => r.visits > 0);
  const total = rows.reduce((s, r) => s + r.visits, 0);

  const medals = ['🥇', '🥈', '🥉'];
  const lines = [];

  for (let i = 0; i < active.length; i++) {
    const r = active[i];
    const prefix = i < 3 ? medals[i] : `\`${i + 1}.\``;
    const v = r.visits.toLocaleString('fr-FR');
    lines.push(`${prefix}  **${r.name}** — ${v} visites`);
  }

  const header = `🏆  **Visites du ${dateLabel}**`;
  const totalStr = total.toLocaleString('fr-FR');
  const footer = `\n📊  **Total : ${totalStr} visites**  ·  ${rows.length} liens`;

  return `${header}\n\n${lines.join('\n')}\n${footer}`.slice(0, 1990);
}

module.exports = { fetchTeamVisits, formatMessage };
