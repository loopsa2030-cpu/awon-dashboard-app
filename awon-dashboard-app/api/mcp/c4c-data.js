// data.json for the C4C dashboard (c4c-dashboard on Vercel), built on the server by lib/c4cdata.js.
// GET /api/mcp/c4c-data  with header "x-c4c-key: <C4C_DATA_KEY>" (the C4C dashboard's middleware sends it) or ?key=.
//   default: the saved snapshot if it already covers yesterday (Riyadh), otherwise a rebuild
//   ?refresh=1: rebuild now; returns a summary unless &full=1
// Vercel Cron calls it nightly at 00:05 Riyadh with "Authorization: Bearer <CRON_SECRET>" (rebuild).
// Lives under /api/mcp so the Awon dashboard password gate (middleware.js) leaves it alone.
const crypto = require('crypto');
const c4c = require('../../lib/c4cdata');

const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const key = process.env.C4C_DATA_KEY, cron = process.env.CRON_SECRET;
  const isCron = !!cron && (req.headers.authorization || '') === `Bearer ${cron}`;
  const isKey = !!key && key.length >= 24 && (same(req.headers['x-c4c-key'], key) || same(q.get('key'), key));
  if (!isCron && !isKey) return send(res, 404, { error: 'not found' });
  try {
    if (isCron || q.get('refresh') === '1') {
      const r = await c4c.refresh();
      console.log('c4c-data refresh ' + JSON.stringify(r.summary));
      return send(res, r.summary.errors.length && !r.summary.saved ? 500 : 200, q.get('full') === '1' ? r.data : r.summary);
    }
    return send(res, 200, await c4c.current());
  } catch (e) {
    console.error('c4c-data failed: ' + e.message);
    return send(res, 500, { error: e.message });
  }
};
