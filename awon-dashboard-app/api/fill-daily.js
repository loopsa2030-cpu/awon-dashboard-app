// Nightly fill of the Daily tab (see lib/dailyfill.js). Run by Vercel Cron at 00:15 KSA for the day before.
// Auth: Vercel Cron sends "Authorization: Bearer <CRON_SECRET>"; manual runs can pass ?key=<CRON_SECRET>.
// Manual options: ?date=YYYY-MM-DD (default yesterday KSA), ?from=&to= for a range, ?dry=1 (compare only), ?force=1 (overwrite),
// ?sources=1 (also list lead counts per Odoo source in each group).
const { fill } = require('../lib/dailyfill');
const { send, todayKSA } = require('../lib/http');

const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || '';
  if (!secret || (auth !== `Bearer ${secret}` && q.get('key') !== secret)) return send(res, 401, { error: 'unauthorized' }, 0);
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const one = q.get('date');
  const from = iso.test(q.get('from') || '') ? q.get('from') : (iso.test(one || '') ? one : addDays(todayKSA(), -1));
  const to = iso.test(q.get('to') || '') ? q.get('to') : from;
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
  send(res, out.some(r => r.error) ? 500 : 200, { results: out }, 0);
};
