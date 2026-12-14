// Connexion à GetMySocial (MCP) : clics par lien (= par personne) de toute la team
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function connect() {
  const url = process.env.GMS_URL || 'https://mcp.getmysocial.com/mcp';
  const headers = {};
  if (process.env.GMS_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GMS_TOKEN}`;
    headers['x-api-key'] = process.env.GMS_TOKEN;
  }
  const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } });
  const client = new Client({ name: 'clics-bot', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

async function listTools() {
  const client = await connect();
  try {
    return (await client.listTools()).tools;
  } finally {
    await client.close().catch(() => {});
  }
}

function parseResult(result) {
  if (result.isError) throw new Error('GetMySocial : ' + JSON.stringify(result.content).slice(0, 300));
  const text = (result.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  const start = text.indexOf('{');
  if (start < 0) throw new Error('Réponse inattendue de GetMySocial : ' + text.slice(0, 200));
  // Prend le premier objet JSON complet (une ligne NOTICE peut suivre)
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('JSON incomplet dans la réponse de GetMySocial');
}

// timeframe : "today" ou "yesterday" (jour calendaire à Paris)
async function fetchTeamClicks(timeframe) {
  const teamId = process.env.GMS_TEAM_ID;
  if (!teamId) throw new Error('GMS_TEAM_ID manquant dans .env');
  const client = await connect();
  try {
    const rows = [];
    let cursor;
    do {
      const args = { team_id: teamId, timeframe, timezone: 'Europe/Paris', sort: '-pageviews', limit: 100 };
      if (cursor) args.cursor = cursor;
      const data = parseResult(await client.callTool({ name: 'get_link_metrics', arguments: args }));
      for (const r of data.data || []) rows.push({ name: r.label || r.shortcode, visits: r.pageviews, buttons: r.button_clicks });
      cursor = data.has_more ? data.next_cursor : null;
    } while (cursor);
    return rows;
  } finally {
    await client.close().catch(() => {});
  }
}

function formatMessage(rows, title) {
  const sorted = [...rows].sort((a, b) => b.visits - a.visits || b.buttons - a.buttons || a.name.localeCompare(b.name));
  const w = Math.max(4, ...sorted.map((r) => r.name.length));
  const line = (n, v, b, i) => `${String(i).padStart(2)}  ${n.padEnd(w)}  ${String(v).padStart(7)}  ${String(b).padStart(9)}`;
  const head = `${'  '}  ${'Nom'.padEnd(w)}  ${'Visites'.padStart(7)}  ${'Av. clics'.padStart(9)}`;
  const body = sorted.map((r, i) => line(r.name, r.visits, r.buttons, i + 1));
  const totV = sorted.reduce((n, r) => n + r.visits, 0);
  const totB = sorted.reduce((n, r) => n + r.buttons, 0);
  const total = `    ${'TOTAL'.padEnd(w)}  ${String(totV).padStart(7)}  ${String(totB).padStart(9)}`;
  return `📊 **${title}**\n\`\`\`\n${head}\n${body.join('\n')}\n${'-'.repeat(head.length)}\n${total}\n\`\`\``;
}

module.exports = { listTools, fetchTeamClicks, formatMessage };
