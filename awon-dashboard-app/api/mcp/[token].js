// "Awon Odoo" MCP server (Streamable HTTP, stateless, JSON responses). Read-only Odoo lead tools from lib/mcp.js.
// URL: https://dashboard.awonksa.com/api/mcp/<ODOO_MCP_TOKEN>  (add it in claude.ai > Settings > Connectors > Add custom connector).
// The token in the path is the only auth (claude.ai custom connectors cannot send the dashboard password); change
// ODOO_MCP_TOKEN in Vercel and redeploy to revoke it. middleware.js leaves /api/mcp out of the password gate.
const crypto = require('crypto');
const { TOOLS } = require('../../lib/mcp');

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null');
}
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function handle(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return err(msg && msg.id, -32600, 'Invalid request');
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;   // notification (e.g. notifications/initialized)
  switch (method) {
    case 'initialize': {
      const v = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0];
      return ok(id, { protocolVersion: v, capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'awon-odoo', title: 'Awon Odoo (read-only)', version: '1.0.0' },
        instructions: 'Read-only Awon CRM (Odoo) lead data with the Awon dashboard\'s rules: KSA dates, Sutra and Cash4Clothes excluded, groups paid / organic / wa (retention). Use awon_today_forecast for today\'s leads and an end-of-day forecast, awon_leads_by_day for daily counts (optionally by platform, city or source).' });
    }
    case 'ping': return ok(id, {});
    case 'tools/list': return ok(id, { tools: TOOLS.map(({ run, ...t }) => t) });
    case 'tools/call': {
      const t = TOOLS.find(x => x.name === params.name);
      if (!t) return err(id, -32602, `Unknown tool: ${params.name}`);
      try {
        const data = await t.run(params.arguments || {});
        return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
      } catch (e) {
        console.error('mcp tool', t.name, e.message);
        return ok(id, { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true });
      }
    }
    default: return err(id, -32601, `Method not found: ${method}`);
  }
}

module.exports = async (req, res) => {
  const token = process.env.ODOO_MCP_TOKEN;
  const given = new URL(req.url, 'http://x').pathname.split('/').pop();
  res.setHeader('Cache-Control', 'no-store');
  if (!token || token.length < 24 || !same(given, token)) { res.statusCode = 404; return res.end('Not found'); }
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end('Method not allowed'); }
  let body;
  try { body = await readBody(req); } catch (e) { res.statusCode = 400; res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(err(null, -32700, 'Parse error'))); }
  const out = Array.isArray(body) ? (await Promise.all(body.map(handle))).filter(Boolean) : await handle(body);
  if (out == null || (Array.isArray(out) && !out.length)) { res.statusCode = 202; return res.end(); }
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(out));
};
