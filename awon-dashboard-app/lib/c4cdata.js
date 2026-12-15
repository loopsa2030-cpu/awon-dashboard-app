// Builds data.json for the C4C (Cash4Clothes) performance dashboard (Vercel project c4c-dashboard) on the server,
// from Odoo, Windsor.ai (ads + GA4) and the "C4C Dashboard Inputs" tab of the Forecast workbook.
// JS port of the dashboard's tools/build_data.py, but it rebuilds the whole history from the sources each time
// instead of merging into yesterday's file, so a missed night heals itself.
// Output shape (unchanged, read by the C4C page):
//   leads   [date, city, channel, source, n]
//   pickups [date, city, channel, n, kg, payout_usd]
//   ads     [date, platform, city, spend_usd, impressions, clicks, platform_leads]
//   manual  [date, channel, city, usd, note]
//   ga4     [date, landing group, sessions, users]      ga4ev [date, event, count]
//   targets {YYYY-MM: parse_forecast result + tab}
// The last good result is kept in the project's private Vercel Blob store (snapshots/c4c-data.json.gz).
const zlib = require('zlib');
const odoo = require('./odoo');
const windsor = require('./windsor');
const google = require('./google');
const { channelOf, cityOf } = require('./c4cmcp');

const START = process.env.C4C_START || '2026-01-01';
const GA4_START = '2026-12-05';   // the C4C site had no GA4 tag before
const C4C = {
  meta: { connector: 'facebook', account: process.env.C4C_META_ACCOUNT || '1073124017046509', leads: 'actions_lead', clicks: 'clicks', cur: 'account_currency' },
  tiktok: { connector: 'tiktok', account: process.env.C4C_TIKTOK_ACCOUNT || '7285282600610955265', leads: 'conversions', clicks: 'clicks', cur: 'currency' },
  snapchat: { connector: 'snapchat', account: process.env.C4C_SNAP_ACCOUNT || '008c359d-fb45-49a8-ac26-8695f028cedf', leads: 'conversion_sign_ups', clicks: 'swipes', cur: 'currency' },
};
const GA4_ACCOUNT = process.env.C4C_GA4_ACCOUNT || '406305568';
const INPUTS_TAB = 'C4C Dashboard Inputs';
const SCOPE = [
  '|', '|', ['tag_ids', 'in', [3]], ['source_id.name', 'ilike', 'c4c'], ['source_id.name', 'ilike', 'cash4'],
  ['partner_id.name', 'not ilike', 'test'], ['lost_reason_id', 'not in', [36, 44, 45]], ['active', 'in', [true, false]],
];

const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const todayKSA = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const ksaDay = utc => new Date(new Date(String(utc).replace(' ', 'T') + 'Z').getTime() + 3 * 3600e3).toISOString().slice(0, 10);
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
function num(v) {
  if (v === null || v === undefined || v === false || v === '') return 0;
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v).replace(/[,$%]/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}
function cityOfCampaign(name) {
  const s = String(name || '').toLowerCase();
  if (['riyadh', 'ryd', 'riy', 'الرياض'].some(k => s.includes(k))) return 'Riyadh';
  if (['jeddah', 'jed', 'jdh', 'جدة'].some(k => s.includes(k))) return 'Jeddah';
  return 'All';
}
const srcName = s => (Array.isArray(s) ? s[1] : s) || '';

// ---------------------------------------------------------------- Odoo
async function odooRows(lastDay) {
  const end = `${lastDay} 21:00:00`, start = `${addDays(START, -1)} 21:00:00`;
  const [leads, won] = await Promise.all([
    odoo.call('crm.lead', 'search_read', [[['create_date', '>=', start], ['create_date', '<', end], ...SCOPE]], { fields: ['create_date', 'state_id', 'source_id'], limit: 50000 }),
    odoo.call('crm.lead', 'search_read', [[['stage_id', '=', 4], ['date_closed', '>=', start], ['date_closed', '<', end], ...SCOPE]], { fields: ['date_closed', 'state_id', 'source_id', 'total_weight', 'revenue'], limit: 50000 }),
  ]);
  const la = new Map();
  for (const o of leads) {
    const src = srcName(o.source_id) || '(none)';
    const k = [ksaDay(o.create_date), cityOf(o.state_id), channelOf(src), src].join('\u0001');
    la.set(k, (la.get(k) || 0) + 1);
  }
  const pa = new Map();
  for (const o of won) {
    const src = srcName(o.source_id);
    const k = [ksaDay(o.date_closed), cityOf(o.state_id), src ? channelOf(src) : 'organic'].join('\u0001');
    const v = pa.get(k) || [0, 0, 0]; v[0]++; v[1] += num(o.total_weight); v[2] += num(o.revenue); pa.set(k, v);
  }
  return {
    leads: [...la].map(([k, n]) => [...k.split('\u0001'), n]),
    pickupsRaw: [...pa].map(([k, v]) => [...k.split('\u0001'), v]),
    counts: { leads: leads.length, pickups: won.length },
  };
}

// ---------------------------------------------------------------- Windsor
async function adsRows(plat, from, to, fx) {
  const a = C4C[plat];
  const fields = ['date', 'account_name', 'campaign', 'spend', 'impressions', a.clicks, a.leads, a.cur];
  const filter = [['campaign', 'contains', 'C4C']];
  const raw = await windsor.query(a.connector, a.account, fields, from, to, filter);
  const agg = new Map();
  for (const r of raw) {
    const d = String(r.date || '').slice(0, 10); if (d < from || d > to) continue;
    // Only campaigns named C4C: the C4C ad accounts ("Sutra - C4C", "Loop (Sutra - C4C)", "Sutra KSA") also hold Sutra / Awon campaigns.
    const camp = String(r.campaign || '');
    if (!camp.toLowerCase().includes('c4c')) continue;
    let spend = num(r.spend); if (String(r[a.cur] || 'USD').toUpperCase() === 'SAR') spend /= fx;
    const imp = num(r.impressions), clk = num(r[a.clicks]), conv = num(r[a.leads]);
    if (!(spend || imp || clk || conv)) continue;
    const k = [d, plat, cityOfCampaign(camp)].join('\u0001');
    const v = agg.get(k) || [0, 0, 0, 0]; v[0] += spend; v[1] += imp; v[2] += clk; v[3] += conv; agg.set(k, v);
  }
  return [...agg].map(([k, v]) => [...k.split('\u0001'), r2(v[0]), Math.round(v[1]), Math.round(v[2]), Math.round(v[3])]);
}
const gaDate = d => { const s = String(d || '').replace(/-/g, ''); return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : ''; };
async function ga4Rows(from, to) {
  const [sess, evs] = await Promise.all([
    windsor.query('googleanalytics4', GA4_ACCOUNT, ['date', 'landing_page', 'sessions', 'totalusers'], from, to),
    windsor.query('googleanalytics4', GA4_ACCOUNT, ['date', 'event_name', 'event_count'], from, to),
  ]);
  const s = new Map(), e = new Map();
  for (const r of sess) {
    const d = gaDate(r.date); if (!d || d < from || d > to) continue;
    const lp = String(r.landing_page || '').toLowerCase();
    const g = lp.includes('landingmeta') ? 'meta' : lp.includes('landingtiktok') ? 'tiktok' : lp.includes('landingsnap') ? 'snapchat'
      : (['/', '', '(not set)'].includes(lp) || lp.startsWith('/?')) ? 'home' : 'other';
    const k = d + '\u0001' + g, v = s.get(k) || [0, 0]; v[0] += Math.round(num(r.sessions)); v[1] += Math.round(num(r.totalusers)); s.set(k, v);
  }
  for (const r of evs) {
    const d = gaDate(r.date); if (!d || d < from || d > to) continue;
    const ev = String(r.event_name || '');
    if (!['booking_start', 'generate_lead', 'whatsapp_click', 'booking_error'].includes(ev)) continue;
    const k = d + '\u0001' + ev; e.set(k, (e.get(k) || 0) + Math.round(num(r.event_count)));
  }
  return { ga4: [...s].filter(([, v]) => v[0] || v[1]).map(([k, v]) => [...k.split('\u0001'), v[0], v[1]]),
    ga4ev: [...e].filter(([, n]) => n).map(([k, n]) => [...k.split('\u0001'), n]) };
}

// ---------------------------------------------------------------- inputs sheet + forecast
function parseInputs(values, fxDefault) {
  const cfg = {}, manualRaw = [];
  let inTable = false;
  for (const row of values || []) {
    const r = [...row.map(x => String(x == null ? '' : x).trim()), '', '', '', '', '', ''];
    if (!inTable) {
      if (r[0].toLowerCase() === 'date' && r[1].toLowerCase() === 'channel') { inTable = true; continue; }
      if (r[0] && r[1]) cfg[r[0].toLowerCase()] = r[1];
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(r[0])) manualRaw.push(r);
  }
  const fx = num(cfg['sar per usd']) || fxDefault;
  const manual = [];
  for (const r of manualRaw) {
    const c = r[1].toLowerCase();
    const ch = /^(influ|igc|ugc)/.test(c) ? 'igc' : c.startsWith('over') ? 'overhead' : (c.startsWith('paid') || c.startsWith('other paid')) ? 'paid'
      : c.startsWith('whats') ? 'wa' : /^(organic|brand)/.test(c) ? 'organic' : 'overhead';
    let city = r[2] ? r[2][0].toUpperCase() + r[2].slice(1).toLowerCase() : 'All';
    if (!['Riyadh', 'Jeddah', 'Makkah', 'Other'].includes(city)) city = 'All';
    let usd = num(r[3]); if (r[4].toLowerCase().startsWith('sar')) usd /= fx;
    if (usd) manual.push([r[0].slice(0, 10), ch, city, r2(usd), r[5].slice(0, 80)]);
  }
  return { cfg, fx, manual };
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function monthOfTab(tab) {
  const s = String(tab || '').toLowerCase();
  const y = (s.match(/20\d\d/) || [])[0];
  const m = MONTHS.findIndex(x => new RegExp('\\b' + x).test(s));
  return y && m >= 0 ? `${y}-${String(m + 1).padStart(2, '0')}` : null;
}
function parseForecast(values, month, fx) {
  const [y, m] = month.split('-').map(Number);
  const rows = (values || []).map(r => { const a = r.map(x => (x == null ? '' : x)); while (a.length < 40) a.push(''); return a; });
  const cityRows = {};
  for (const r of rows) {
    const b = String(r[1]).trim().toLowerCase();
    if (['riyadh', 'jeddah', 'makkah'].includes(b) && num(r[2]) > 0) cityRows[b[0].toUpperCase() + b.slice(1)] = r;
  }
  const cities = Object.keys(cityRows);
  if (!cities.length) throw new Error('forecast tab: no city rows found');
  const col = (r, j) => num(r[j]);
  const sum = j => cities.reduce((a, c) => a + col(cityRows[c], j), 0);
  const T = { spend: sum(2), leads: sum(3), paid_spend: sum(5), paid_leads: sum(6), org_spend: sum(7), org_leads: sum(8), wa_spend: sum(9), wa_leads: sum(10),
    og_spend: sum(11), og_leads: sum(12), igc_spend: sum(13), igc_leads: sum(14), pickups: sum(20), kg: sum(23), drivers: sum(16) };
  let payout = 0;
  for (const r of rows) if (String(r[2]).trim().toLowerCase().startsWith('payout per kg')) payout = num(r[5]);
  if (!payout) payout = 1.5 / fx;
  const weeks = [];
  const hdr = rows.findIndex(r => String(r[13]).trim().toLowerCase() === 'week' && String(r[14]).toLowerCase().includes('dates'));
  if (hdr >= 0) {
    for (const r of rows.slice(hdr + 1, hdr + 10)) {
      if (!String(r[13]).toLowerCase().startsWith('week')) break;
      const n = String(r[14]).match(/\d+/g) || []; if (n.length < 2) continue;
      weeks.push({ d0: +n[0], d1: +n[1], r_dd: num(r[19]), j_dd: num(r[20]), pickups: num(r[21]), kg: num(r[23]), leads: num(r[26]), budget: num(r[27]) });
    }
  }
  const ndays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (!weeks.length) weeks.push({ d0: 1, d1: ndays, r_dd: 2, j_dd: 1, pickups: T.pickups, kg: T.kg, leads: T.leads, budget: T.spend });
  const mk = {}, ld = {}, kgpp = {};
  for (const c of cities) {
    mk[c] = T.spend ? col(cityRows[c], 2) / T.spend : 1 / cities.length;
    ld[c] = T.leads ? col(cityRows[c], 3) / T.leads : 1 / cities.length;
    kgpp[c] = col(cityRows[c], 20) ? col(cityRows[c], 23) / col(cityRows[c], 20) : 0;
  }
  const ch = {}, sp = {};
  for (const k of ['paid', 'org', 'wa', 'og', 'igc']) { ch[k] = T.leads ? T[k + '_leads'] / T.leads : 0; sp[k] = T.spend ? T[k + '_spend'] / T.spend : 0; }
  const days = {};
  for (const w of weeks) {
    const cal = []; for (let d = w.d0; d <= Math.min(w.d1, ndays); d++) cal.push(d);
    let work = cal.filter(d => new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== 5); if (!work.length) work = cal;   // Friday off
    const ddTot = (w.r_dd + w.j_dd) || 1;
    const ddOf = c => (c === 'Riyadh' ? w.r_dd : c === 'Jeddah' ? w.j_dd : 0);
    for (const d of cal) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const out = {};
      for (const c of cities) {
        const spend = w.budget / cal.length * mk[c], leads = w.leads / cal.length * ld[c];
        let pk = 0, kg = 0;
        if (work.includes(d)) {
          const share = ['Riyadh', 'Jeddah'].includes(c) ? ddOf(c) / ddTot : 0;
          pk = w.pickups / work.length * share;
          const raw = {}; for (const cc of cities) raw[cc] = ddOf(cc) / ddTot * (kgpp[cc] || 0);
          const tot = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
          kg = w.kg / work.length * raw[c] / tot;
        }
        out[c] = [r3(spend), r3(leads), r3(leads * ch.paid), r3(leads * ch.igc), r3(leads * (ch.org + ch.wa + ch.og)), r3(pk), r2(kg),
          r3(spend * sp.paid), r3(spend * sp.igc), r3(spend * (sp.org + sp.wa + sp.og))];
      }
      days[iso] = out;
    }
  }
  const month_ = {}; for (const [k, v] of Object.entries(T)) month_[k] = r2(v);
  return { fields: ['spend', 'leads', 'paid_leads', 'igc_leads', 'org_leads', 'pickups', 'kg', 'paid_spend', 'igc_spend', 'org_spend'],
    payout_per_kg: Math.round(payout * 1e4) / 1e4, drivers: T.drivers, month: month_, days };
}

// ---------------------------------------------------------------- build
async function build(opts = {}) {
  const lastDay = opts.lastDay || addDays(todayKSA(), -1);
  const prev = opts.prev || null;
  const errors = [], log = [];
  let fx = 3.75;
  const data = { v: 1, fx, leads: [], pickups: [], ads: [], manual: [], ga4: [], ga4ev: [], targets: {}, notes: [] };

  // inputs sheet first (it can change FX and names the active forecast tab)
  let cfg = {};
  try {
    const vals = await google.sheet.get(google.FORECAST_FILE_ID, `'${INPUTS_TAB}'!A1:F400`, 'FORMATTED_VALUE');
    const p = parseInputs(vals, fx); cfg = p.cfg; fx = p.fx; data.fx = fx; data.manual = p.manual;
    log.push(`manual costs: ${p.manual.length} rows`);
  } catch (e) { errors.push('inputs sheet: ' + e.message); if (prev) { data.manual = prev.manual || []; data.fx = fx = prev.fx || fx; } }

  // Odoo is required: without it nothing is saved
  const od = await odooRows(lastDay);
  data.leads = od.leads;
  data.pickups = od.pickupsRaw.map(r => [r[0], r[1], r[2], r[3][0], r1(r[3][1]), r2(r[3][2] / fx)]);
  log.push(`odoo: ${od.counts.leads} leads, ${od.counts.pickups} pickups since ${START}`);

  for (const plat of Object.keys(C4C)) {
    try { const rows = await adsRows(plat, START, lastDay, fx); data.ads.push(...rows); log.push(`ads ${plat}: $${rows.reduce((a, r) => a + r[3], 0).toFixed(2)}`); }
    catch (e) { errors.push(`ads ${plat}: ${e.message}`); if (prev) data.ads.push(...(prev.ads || []).filter(r => r[1] === plat)); }
  }
  try { const g = await ga4Rows(GA4_START, lastDay); data.ga4 = g.ga4; data.ga4ev = g.ga4ev; log.push(`ga4: ${g.ga4.length} + ${g.ga4ev.length} rows`); }
  catch (e) { errors.push('ga4: ' + e.message); if (prev) { data.ga4 = prev.ga4 || []; data.ga4ev = prev.ga4ev || []; } }

  // targets: keep earlier months, (re)read the active forecast tab
  data.targets = { ...((prev && prev.targets) || {}) };
  const tab = cfg['active forecast tab'];
  if (tab) {
    const month = monthOfTab(tab) || lastDay.slice(0, 7);
    try {
      const vals = await google.sheet.get(google.FORECAST_FILE_ID, `'${tab}'!A1:AB30`, 'FORMATTED_VALUE');
      const t = parseForecast(vals, month, fx); t.tab = tab; data.targets[month] = t;
      log.push(`targets ${month} from ${tab}: spend $${t.month.spend.toFixed(0)}, kg ${t.month.kg.toFixed(0)}`);
    } catch (e) { errors.push(`forecast tab ${tab}: ${e.message}`); }
  } else errors.push('inputs sheet: no "Active forecast tab" value');

  for (const k of ['leads', 'pickups', 'ads', 'manual', 'ga4', 'ga4ev']) {
    data[k] = data[k].filter(r => r[0] <= lastDay).sort((a, b) => { for (let i = 0; i < 4; i++) { const x = String(a[i]), y = String(b[i]); if (x !== y) return x < y ? -1 : 1; } return 0; });
  }
  const now = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 16);
  data.generated_at = now + '+03:00';
  data.last_day = lastDay;
  data.sources = { odoo: 'loopksa-odoo crm.lead, tag Cash4Clothes or C4C source; Won = pickup',
    ads: "Windsor.ai: campaigns named C4C in Meta 'Sutra - C4C', TikTok 'Loop (Sutra - C4C)' and Snapchat 'Sutra KSA'",
    manual: "Google Sheet tab 'C4C Dashboard Inputs'", ga4: 'Windsor.ai GA4 property Cash4ClothesKSA (406305568)' };
  if (errors.length) data.notes = errors.map(e => 'Not refreshed: ' + e);
  return { data, log, errors };
}

// ---------------------------------------------------------------- snapshot (Vercel Blob)
const PATH = 'snapshots/c4c-data.json.gz';
let blob = null;
const sdk = () => (blob = blob || require('@vercel/blob'));
const blobOn = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
async function save(data) {
  if (!blobOn()) return false;
  await sdk().put(PATH, zlib.gzipSync(Buffer.from(JSON.stringify(data))), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/gzip', cacheControlMaxAge: 60 });
  return true;
}
async function load() {
  if (!blobOn()) return null;
  try {
    const r = await sdk().get(PATH, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return JSON.parse(zlib.gunzipSync(Buffer.from(await new Response(r.stream).arrayBuffer())).toString('utf8'));
  } catch (e) { return null; }
}
// Rebuild and save. Keeps the earlier snapshot as the fallback for any source that fails.
async function refresh(opts = {}) {
  const prev = await load();
  const t0 = Date.now();
  const { data, log, errors } = await build({ ...opts, prev });
  const saved = await save(data);
  return { data, summary: { last_day: data.last_day, generated_at: data.generated_at, seconds: Math.round((Date.now() - t0) / 100) / 10, saved, log, errors } };
}
// Current data: the snapshot if it already covers yesterday (Riyadh), otherwise a rebuild.
async function current() {
  const snap = await load();
  if (snap && snap.last_day >= addDays(todayKSA(), -1)) return snap;
  try { return (await refresh()).data; } catch (e) { if (snap) return snap; throw e; }
}

module.exports = { build, refresh, current, load, parseForecast, parseInputs, monthOfTab };
