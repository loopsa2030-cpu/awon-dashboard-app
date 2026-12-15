// Read-only Odoo tools for the "C4C Odoo" MCP connector (api/mcp/c4c/[token].js).
// Same rules as the C4C dashboard (c4c-dashboard on Vercel) and its nightly refresh:
//  - C4C lead = crm.lead with tag Cash4Clothes (id 3) OR source name containing "c4c" / "cash4"
//  - archived leads count (active in [true, false]); contacts named "test" and leads closed as junk
//    (lost reason 36 طلب مكرر / 44 Test Leads / 45 Missing Data) never count
//  - lead day = create_date in Riyadh time; pickup = stage Won (4), day = date_closed in Riyadh time
//  - kg = total_weight, payout = revenue (SAR; USD at 3.75)
//  - channel from the Odoo source, same as the dashboard's build_data.py: paid / igc / wa / organic
const odoo = require('./odoo');

const FX = 3.75;
const C4C_TAG_ID = 3;
const JUNK_LOST_REASONS = [36, 44, 45];
const SCOPE = [
  '|', '|', ['tag_ids', 'in', [C4C_TAG_ID]], ['source_id.name', 'ilike', 'c4c'], ['source_id.name', 'ilike', 'cash4'],
  ['partner_id.name', 'not ilike', 'test'],
  ['lost_reason_id', 'not in', JUNK_LOST_REASONS],
  ['active', 'in', [true, false]],
];
const SCOPE_WITH_JUNK = [
  '|', '|', ['tag_ids', 'in', [C4C_TAG_ID]], ['source_id.name', 'ilike', 'c4c'], ['source_id.name', 'ilike', 'cash4'],
  ['active', 'in', [true, false]],
];
const WON_STAGE = 4;
const CITY_BY_STATE = { 2122: 'Riyadh', 2127: 'Jeddah', 2129: 'Makkah' };

const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const todayKSA = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const ksa = utc => new Date(new Date(String(utc).replace(' ', 'T') + 'Z').getTime() + 3 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const r2 = v => Math.round(v * 100) / 100;

function dates(args, maxDays, defFrom) {
  const to = isDate(args.date_to) ? args.date_to : isDate(args.date) ? args.date : todayKSA();
  const from = isDate(args.date_from) ? args.date_from : isDate(args.date) ? args.date : (defFrom ? defFrom(to) : to);
  if (from > to) throw new Error('date_from is after date_to');
  const n = Math.round((new Date(to) - new Date(from)) / 864e5) + 1;
  if (n > maxDays) throw new Error(`range too long (max ${maxDays} days)`);
  const list = []; for (let d = from; d <= to; d = addDays(d, 1)) list.push(d);
  return { from, to, list };
}
// Riyadh day X = (X-1) 21:00 UTC .. X 21:00 UTC (KSA is UTC+3, no DST)
function dayWindow(field, from, to) {
  return [[field, '>=', `${addDays(from, -1)} 21:00:00`], [field, '<', `${to} 21:00:00`]];
}
function cityOf(state) {
  if (!state) return 'Other';
  const [id, name] = Array.isArray(state) ? state : [null, String(state)];
  if (CITY_BY_STATE[id]) return CITY_BY_STATE[id];
  const s = String(name || '').toLowerCase();
  if (/رياض|riyadh/.test(s)) return 'Riyadh';
  if (/جدة|jeddah/.test(s)) return 'Jeddah';
  if (/مكة|makkah|mecca/.test(s)) return 'Makkah';
  return 'Other';
}
const PAID = new Set(['fb', 'ig', 'an', 'msg', 'facebook', 'instagram', 'meta', 'tiktok', 'snapchat', 'snap']);
const META = new Set(['fb', 'ig', 'an', 'msg', 'facebook', 'instagram']);
function channelOf(src) {
  const s = String(src || '').toLowerCase().trim();
  if (PAID.has(s)) return 'paid';
  if (['landingmeta', 'landingtiktok', 'landingsnap', 'landinggoogle', 'paid', 'cpc'].some(k => s.includes(k))) return 'paid';
  if (['igc', 'ugc', 'influ', 'creator'].some(k => s.includes(k))) return 'igc';
  if (['whatsapp', 'wa-', 'crm', 'sms'].some(k => s.includes(k))) return 'wa';
  return 'organic';
}
function platformOf(src) {
  const s = String(src || '').toLowerCase().trim();
  if (META.has(s)) return 'meta';
  for (const [k, p] of [['meta', 'meta'], ['tiktok', 'tiktok'], ['snap', 'snapchat'], ['google', 'google']]) if (s.includes(k)) return p;
  return 'other';
}
const srcName = s => (Array.isArray(s) ? s[1] : s) || '';

async function groupsFor(kind, day) {
  if (kind === 'leads') {
    return odoo.readGroup('crm.lead', [...dayWindow('create_date', day, day), ...SCOPE], ['total_weight:sum'], ['state_id', 'source_id'], { limit: 500 });
  }
  return odoo.readGroup('crm.lead', [['stage_id', '=', WON_STAGE], ...dayWindow('date_closed', day, day), ...SCOPE],
    ['total_weight:sum', 'revenue:sum'], ['state_id', 'source_id'], { limit: 500 });
}
const slim = (g, kind) => ({ state_id: g.state_id || false, source_id: g.source_id || false, __count: g.__count || 0,
  ...(kind === 'pickups' ? { total_weight: g.total_weight || 0, revenue: g.revenue || 0 } : {}) });

// ---------- tools ----------
async function nightlyInputs(args) {
  const { list } = dates(args, 7, to => addDays(to, -2));
  const files = {};
  await Promise.all(list.flatMap(d => ['leads', 'pickups'].map(async kind => {
    const g = await groupsFor(kind, d);
    files[`${kind}_${d}_${d}.json`] = { groups: g.map(x => slim(x, kind)) };
  })));
  const ordered = {}; for (const k of Object.keys(files).sort()) ordered[k] = files[k];
  return { note: 'Save each value as in/<file name> exactly as given (an empty groups list is valid: it resets that day).', files: ordered };
}

async function leadsByDay(args) {
  const { from, to, list } = dates(args, 62);
  const by = new Set([].concat(args.breakdown || []));
  const days = [], sources = {};
  const res = await Promise.all(list.map(d => groupsFor('leads', d)));
  list.forEach((d, i) => {
    const day = { date: d, total: 0, paid: 0, igc: 0, wa: 0, organic: 0 };
    for (const g of res[i]) {
      const src = srcName(g.source_id), ch = channelOf(src), n = g.__count || 0;
      day.total += n; day[ch] += n;
      if (by.has('platform') && ch === 'paid') { const p = platformOf(src); day.paid_by_platform = day.paid_by_platform || {}; day.paid_by_platform[p] = (day.paid_by_platform[p] || 0) + n; }
      if (by.has('city')) { const c = cityOf(g.state_id); day.by_city = day.by_city || {}; const x = day.by_city[c] = day.by_city[c] || { total: 0, paid: 0, igc: 0, wa: 0, organic: 0 }; x.total += n; x[ch] += n; }
      if (by.has('source')) { const k = src || '(no source)'; const s = sources[k] = sources[k] || { source: k, channel: ch, leads: 0 }; s.leads += n; }
    }
    days.push(day);
  });
  const totals = days.reduce((a, r) => { for (const k of ['total', 'paid', 'igc', 'wa', 'organic']) a[k] += r[k]; return a; }, { total: 0, paid: 0, igc: 0, wa: 0, organic: 0 });
  return { range: { from, to, timezone: 'Asia/Riyadh' }, totals, days,
    ...(by.has('source') ? { sources: Object.values(sources).sort((a, b) => b.leads - a.leads) } : {}) };
}

async function pickupsByDay(args) {
  const { from, to, list } = dates(args, 62);
  const by = new Set([].concat(args.breakdown || []));
  const res = await Promise.all(list.map(d => groupsFor('pickups', d)));
  const days = list.map((d, i) => {
    const day = { date: d, pickups: 0, kg: 0, payout_sar: 0 };
    for (const g of res[i]) {
      const n = g.__count || 0, kg = g.total_weight || 0, sar = g.revenue || 0;
      day.pickups += n; day.kg += kg; day.payout_sar += sar;
      if (by.has('city')) { const c = cityOf(g.state_id); day.by_city = day.by_city || {}; const x = day.by_city[c] = day.by_city[c] || { pickups: 0, kg: 0 }; x.pickups += n; x.kg = r2(x.kg + kg); }
      if (by.has('channel')) { const src = srcName(g.source_id); const ch = src ? channelOf(src) : 'organic'; day.by_channel = day.by_channel || {}; const x = day.by_channel[ch] = day.by_channel[ch] || { pickups: 0, kg: 0 }; x.pickups += n; x.kg = r2(x.kg + kg); }
    }
    day.kg = r2(day.kg); day.payout_sar = r2(day.payout_sar); day.payout_usd = r2(day.payout_sar / FX);
    return day;
  });
  const t = days.reduce((a, r) => ({ pickups: a.pickups + r.pickups, kg: a.kg + r.kg, payout_sar: a.payout_sar + r.payout_sar }), { pickups: 0, kg: 0, payout_sar: 0 });
  return { range: { from, to, timezone: 'Asia/Riyadh' }, totals: { pickups: t.pickups, kg: r2(t.kg), payout_sar: r2(t.payout_sar), payout_usd: r2(t.payout_sar / FX) }, days };
}

const LEAD_FIELDS = ['id', 'name', 'create_date', 'source_id', 'state_id', 'stage_id', 'tag_ids', 'active', 'lost_reason_id', 'reason_id', 'date_closed', 'total_weight', 'revenue', 'delivery_status', 'delivery_employee_id'];
async function searchLeads(args) {
  const domain = Array.isArray(args.domain) ? args.domain : [];
  const range = (args.date_from || args.date_to || args.date) ? dates(args, 400) : null;
  const field = args.date_field === 'date_closed' ? 'date_closed' : 'create_date';
  const fields = Array.isArray(args.fields) && args.fields.length ? args.fields : ['id', 'name', 'create_date', 'source_id', 'state_id', 'stage_id', 'active'];
  const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 500);
  const full = [...(args.include_junk ? SCOPE_WITH_JUNK : SCOPE), ...(range ? dayWindow(field, range.from, range.to) : []), ...domain];
  if (args.count_only) return { count: await odoo.call('crm.lead', 'search_count', [full]) };
  const rows = await odoo.call('crm.lead', 'search_read', [full], { fields, limit, order: args.order || 'create_date desc' });
  return { count: rows.length, limit, rows: rows.map(r => ({ ...r,
    ...(r.create_date ? { create_date_ksa: ksa(r.create_date) } : {}), ...(r.date_closed ? { date_closed_ksa: ksa(r.date_closed) } : {}) })) };
}

const ALLOWED_AGG = /^[a-z_]+(:(sum|avg|min|max|count|count_distinct))?$/;
const ALLOWED_GB = /^[a-z_]+(:(day|week|month|quarter|year))?$/;
async function aggregate(args) {
  const groupby = [].concat(args.groupby || []);
  const fields = [].concat(args.aggregates || []);
  if (!groupby.length) throw new Error('groupby is required, e.g. ["state_id","source_id"]');
  if (![...groupby].every(g => ALLOWED_GB.test(g)) || !fields.every(f => ALLOWED_AGG.test(f))) throw new Error('bad groupby / aggregates value');
  const domain = Array.isArray(args.domain) ? args.domain : [];
  const range = (args.date_from || args.date_to || args.date) ? dates(args, 400) : null;
  const field = args.date_field === 'date_closed' ? 'date_closed' : 'create_date';
  const full = [...(args.include_junk ? SCOPE_WITH_JUNK : SCOPE), ...(range ? dayWindow(field, range.from, range.to) : []), ...domain];
  const groups = await odoo.readGroup('crm.lead', full, fields.length ? fields : ['total_weight:sum'], groupby, { limit: Math.min(Number(args.limit) || 500, 2000) });
  return { note: 'Date groupings (e.g. create_date:day) follow Odoo\'s own day boundaries; for exact Riyadh days use c4c_leads_by_day / c4c_pickups_by_day.', groups };
}

async function dashboardRefresh() {
  const r = await require('./c4cdata').refresh();
  const d = r.data, day = d.last_day, sum = (rows, i) => rows.filter(x => x[0] === day).reduce((a, x) => a + Number(x[i] || 0), 0);
  return { ...r.summary, last_day_totals: { leads: sum(d.leads, 4), pickups: sum(d.pickups, 3), kg: Math.round(sum(d.pickups, 4) * 10) / 10, ad_spend_usd: Math.round(sum(d.ads, 3) * 100) / 100 } };
}

const range = { date: { type: 'string', description: 'Single day YYYY-MM-DD (Riyadh). Default today.' },
  date_from: { type: 'string', description: 'Start day YYYY-MM-DD (Riyadh)' }, date_to: { type: 'string', description: 'End day YYYY-MM-DD (Riyadh), inclusive' } };
const RO = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const TOOLS = [
  { name: 'c4c_nightly_odoo_inputs', annotations: { title: 'C4C dashboard nightly Odoo inputs', ...RO },
    description: 'Odoo inputs for the C4C dashboard nightly refresh: for each Riyadh day in the range (default the 3 days ending date_to, max 7), the leads and pickups read_group results (groupby state_id, source_id; pickups with total_weight and revenue), keyed by the file name build_data.py expects (leads_<day>_<day>.json, pickups_<day>_<day>.json). C4C filter and junk exclusion already applied.',
    inputSchema: { type: 'object', properties: range }, run: nightlyInputs },
  { name: 'c4c_leads_by_day', annotations: { title: 'C4C CRM leads by day', ...RO },
    description: 'C4C (Cash4Clothes) CRM leads from Odoo per Riyadh day, split into paid / igc (influencers) / wa / organic with the C4C dashboard\'s rules (junk and test leads excluded, archived leads counted). Optional breakdowns: platform (paid leads by meta / tiktok / snapchat / google / other), city (Riyadh, Jeddah, Makkah, Other), source (Odoo source). Max 62 days.',
    inputSchema: { type: 'object', properties: { ...range, breakdown: { type: 'array', items: { type: 'string', enum: ['platform', 'city', 'source'] } } } }, run: leadsByDay },
  { name: 'c4c_pickups_by_day', annotations: { title: 'C4C pickups (Won) by day', ...RO },
    description: 'C4C completed pickups (stage Won) per Riyadh day by close date, with kg collected and payout to customers (SAR and USD at 3.75). Optional breakdowns: city, channel (from the lead source). Max 62 days.',
    inputSchema: { type: 'object', properties: { ...range, breakdown: { type: 'array', items: { type: 'string', enum: ['city', 'channel'] } } } }, run: pickupsByDay },
  { name: 'c4c_search_leads', annotations: { title: 'Search C4C CRM leads', ...RO },
    description: `Read C4C crm.lead records (C4C filter always applied; junk/test leads left out unless include_junk). Optional Riyadh-day range on create_date (or date_closed with date_field), extra Odoo domain, fields (useful: ${LEAD_FIELDS.join(', ')}), limit (max 500), order, count_only. Read-only.`,
    inputSchema: { type: 'object', properties: { ...range, date_field: { type: 'string', enum: ['create_date', 'date_closed'] }, domain: { type: 'array', items: {} }, fields: { type: 'array', items: { type: 'string' } }, limit: { type: 'integer', minimum: 1, maximum: 500 }, order: { type: 'string' }, count_only: { type: 'boolean' }, include_junk: { type: 'boolean' } } }, run: searchLeads },
  { name: 'c4c_aggregate', annotations: { title: 'Aggregate C4C CRM leads', ...RO },
    description: 'Odoo read_group on C4C crm.lead (C4C filter always applied; junk left out unless include_junk): groupby fields (e.g. ["state_id","source_id"], ["lost_reason_id"], ["stage_id"]), aggregates (e.g. ["total_weight:sum","revenue:sum"]), extra domain, optional Riyadh-day range on create_date or date_closed.',
    inputSchema: { type: 'object', required: ['groupby'], properties: { ...range, date_field: { type: 'string', enum: ['create_date', 'date_closed'] }, groupby: { type: 'array', items: { type: 'string' } }, aggregates: { type: 'array', items: { type: 'string' } }, domain: { type: 'array', items: {} }, include_junk: { type: 'boolean' }, limit: { type: 'integer' } } }, run: aggregate },
  { name: 'c4c_dashboard_refresh', annotations: { title: 'Rebuild the C4C dashboard data', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'Rebuild the C4C dashboard\'s data now (Odoo + Windsor ads and GA4 + the C4C Dashboard Inputs sheet, all history up to yesterday in Riyadh time) and save it; the dashboard shows it on the next page load. Runs automatically every night at 00:05 Riyadh. Returns the log, any source that failed, and yesterday\'s leads, pickups, kg and ad spend.',
    inputSchema: { type: 'object', properties: {} }, run: dashboardRefresh },
];

module.exports = { TOOLS, channelOf, cityOf, dayWindow };
