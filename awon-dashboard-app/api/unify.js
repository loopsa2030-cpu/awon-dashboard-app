// One-off (repeatable) job: rebuilds the old months of the MTD workbook in the current layout (lib/unify.js).
// ?key=<CRON_SECRET>&from=YYYY-MM&to=YYYY-MM  (default all months)   &dry=1 only reads and reports   &status=1 only rebuilds "Data status"   &force=1 rebuilds a month that already has its new tab
// &patch=1 only refreshes the paid and organic spend that came from the ad accounts, in tabs that exist
// Works newest month first and hands over to a new run before the time limit; each month's result is logged.
const U = require('../lib/unify');
const send = (res, s, b) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(b)); };
async function kick(params) {
  const host = process.env.DASHBOARD_HOST || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'dashboard.awonksa.com';
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try { await fetch(`https://${host}/api/unify?${params}&key=${encodeURIComponent(process.env.CRON_SECRET)}`, { signal: ctl.signal }); }
  catch (e) { if (e.name !== 'AbortError') console.error('unify: could not continue: ' + e.message); } finally { clearTimeout(t); }
}
module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams, t0 = Date.now();
  if (!process.env.CRON_SECRET || q.get('key') !== process.env.CRON_SECRET) return send(res, 401, { error: 'unauthorized' });
  const ok = v => /^20\d\d-\d\d$/.test(v || ''), from = ok(q.get('from')) ? q.get('from') : U.FIRST, to = ok(q.get('to')) ? q.get('to') : U.LAST, dry = q.get('dry') === '1';
  const out = [];
  try {
    let meta = await U.sheetsMeta();
    if (!dry && await U.decorateTemplate(meta)) meta = await U.sheetsMeta();
    // &new=YYYY-MM creates that month's empty tab with the forecast's targets, then rebuilds "Data status"
    if (ok(q.get('new'))) {
      const ym = q.get('new');
      if (meta.some(x => x.title === U.title(ym))) return send(res, 200, { ym, skipped: 'already there' });
      const M = await U.newMonth(ym), r = { ym, before: M.before, after: M.after, fills: M.fills, info: [] };
      if (!dry) { await U.writeMonth(M, meta); r.check = await U.check(M); await U.writeStatus(await U.sheetsMeta()); }
      console.log('unify ' + JSON.stringify(r)); return send(res, 200, r);
    }
    if (q.get('status') !== '1') for (const ym of U.months(from, to).reverse()) {
      if (Date.now() - t0 > 170000) { await kick(`from=${from}&to=${ym}${dry ? '&dry=1' : ''}${q.get('all') ? '&all=1' : ''}${q.get('patch') ? '&patch=1' : ''}`); return send(res, 200, { out, continuesAt: ym }); }
      // The teams type into these tabs: an existing one is only rebuilt with force=1 (that drops what they added)
      if (!dry && q.get('patch') === '1') {
        try {
          const M = await U.month(ym, meta.map(x => x.title)), n = await U.patchSpend(M), c = n ? await U.check(M) : null;
          const r = { ym, patchedDays: n, before: M.before, after: M.after, fills: M.fills, info: M.info, check: c };
          out.push({ ym, n, spend: M.after.spend, brand: M.after.brand, bad: c && c.bad, errors: c && c.errors }); console.log('unify ' + JSON.stringify(r));
        } catch (e) { out.push({ ym, error: e.message }); console.error(`unify ${ym} failed: ${e.message}`); }
        continue;
      }
      if (!dry && q.get('force') !== '1' && meta.some(x => x.sheetId === U.sheetId(ym))) { out.push({ ym, skipped: 'already there' }); continue; }
      try {
        const M = await U.month(ym, meta.map(x => x.title));
        const r = { ym, before: M.before, after: M.after, fills: M.fills, month: M.rec.month, info: M.info };
        if (!dry) { await U.writeMonth(M, meta); r.check = await U.check(M); meta = await U.sheetsMeta(); }
        out.push(r); console.log('unify ' + JSON.stringify(r));
      } catch (e) { out.push({ ym, error: e.message }); console.error(`unify ${ym} failed: ${e.message}`); }
    }
    if (!dry && (q.get('all') || q.get('status') === '1')) {
      await U.writeStatus(meta); console.log('unify status written');
    }
    send(res, 200, { out });
  } catch (e) { console.error('unify failed: ' + e.message); send(res, 500, { error: e.message, out }); }
};
