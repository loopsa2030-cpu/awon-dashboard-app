// Nightly fill of the Daily tab (see lib/dailyfill.js). Run by Vercel Cron at 00:15 KSA for the day before.
// Auth: Vercel Cron sends "Authorization: Bearer <CRON_SECRET>"; manual runs can pass ?key=<CRON_SECRET>.
// Manual options: ?date=YYYY-MM-DD (default yesterday KSA), ?from=&to= for a range, ?dry=1 (compare only), ?force=1 (overwrite),
// ?sources=1 (also list lead counts per Odoo source in each group), ?refresh=1 (only rebuild the dashboard data + snapshot).
// ?recheck=1&from=&to= (correct paid leads, paid spend and native CPL of filled days; dry=1 compares only, guard=0 allows big drops).
// The nightly run starts a re-check of the 7 days before the one it filled; that run then starts the refresh.
// After a run that wrote cells, it calls itself with ?refresh=1 (a separate run, with its own time limit) so the
// dashboard's saved data includes the new day before anyone opens it.
const { fill, resync } = require('../lib/dailyfill');
const { todayKSA } = require('../lib/http');
// Never cached by the browser or Vercel's CDN: every call must run.
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
const dataset = require('../lib/dataset');

const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

// Start the dashboard rebuild as its own run on the production domain (deployment URLs sit behind Vercel login).
// We only wait for it to start; the rebuild carries on after this run ends.
async function kick(secret, params = 'refresh=1') {
  const host = process.env.DASHBOARD_HOST || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'dashboard.awonksa.com';
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try { await fetch(`https://${host}/api/fill-daily?${params}&key=${encodeURIComponent(secret)}`, { signal: ctl.signal }); }
  catch (e) { if (e.name !== 'AbortError') console.error('fill-daily: could not start ' + params + ': ' + e.message); }
  finally { clearTimeout(t); }
}

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && q.get('key') !== secret)) return send(res, 401, { error: 'unauthorized' });
  if (q.get('refresh') === '1') {
    try { const r = await dataset.refresh(); console.log('fill-daily refresh ' + JSON.stringify(r)); return send(res, 200, r); }
    catch (e) { console.error('fill-daily refresh failed: ' + e.message); return send(res, 500, { error: e.message }); }
  }
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const one = q.get('date');
  const from = iso.test(q.get('from') || '') ? q.get('from') : (iso.test(one || '') ? one : addDays(todayKSA(), -1));
  const to = iso.test(q.get('to') || '') ? q.get('to') : from;
  if (q.get('recheck') === '1') {
    const dry = q.get('dry') === '1';
    // never let a slow re-check hold back the dashboard refresh
    const late = new Promise(r => setTimeout(() => r({ error: 'still running after 270 s' }), 270000));
    const r = await Promise.race([resync(from, to, { dry, guard: q.get('guard') !== '0' }).catch(e => ({ error: e.message })), late]);
    console[r.error ? 'error' : 'log']('fill-daily recheck ' + JSON.stringify(r));
    if (!dry) await kick(secret);
    return send(res, r.error ? 500 : 200, r);
  }
  const opts = { dry: q.get('dry') === '1', force: q.get('force') === '1', sources: q.get('sources') === '1' };
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    try { const r = await fill(d, opts); out.push(r); console.log('fill-daily ' + JSON.stringify({ date: d, dry: opts.dry, written: r.written, kept: r.keptExisting.length, targets: r.targetsFrom, notes: r.notes, outside: r.leadsOutsideSheetCities }));
      // Compact new-vs-sheet line per city (counts and money only): paid/org/wa leads, F, H, L, and the favourites-first leads
      const k = ['paidLeads', 'orgLeads', 'waLeads', 'paidSpend', 'cplNative', 'brand'];
      console.log('fill-daily cmp ' + d + ' ' + JSON.stringify(Object.fromEntries(Object.entries(r.cities).map(([c, x]) =>
        [c, x.quiet ? 'quiet' : [k.map(f => x.new[f]), k.map(f => x.now[f]), x.leadsFavFirst && [x.leadsFavFirst.paid, x.leadsFavFirst.organic, x.leadsFavFirst.wa]]])))); }
    catch (e) { console.error('fill-daily failed ' + d + ': ' + e.message); out.push({ date: d, error: e.message }); }
  }
  // Scheduled run: re-check the week before, which then refreshes the dashboard. Manual fills only refresh.
  if (!one && !q.get('from')) await kick(secret, `recheck=1&from=${addDays(from, -7)}&to=${addDays(from, -1)}`);
  else if (out.some(r => r.written > 0)) await kick(secret);
  send(res, out.some(r => r.error) ? 500 : 200, { results: out });
};
