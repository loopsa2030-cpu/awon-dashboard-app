// Read-only Odoo tools for the "Awon Odoo" MCP connector (api/mcp/[token].js).
// Same rules as the dashboard and the nightly Daily fill: active Awon leads (Sutra / Cash4Clothes excluded via odoo.SCOPE),
// day and hour in KSA time by create_date, source groups paid / organic / wa from lib/leadgroups.js, cities from the region.
const odoo = require('./odoo');
const { cityKey } = require('./cities');
const { favouriteGroups, makeGroupOf } = require('./leadgroups');

const SHEET_CITIES = { riyadh: 'Riyadh', jeddah: 'Jeddah', mecca: 'Mecca', taif: 'Taif', madina: 'Medinah', sharqia: 'Sharqia', asir: 'Asir', qassim: 'Qassim' };
const stateName = s => (s ? String(s[1]).replace(/\s*\(SA\)\s*$/, '') : '');
const cityLabel = s => { const k = cityKey(stateName(s)); return (k && SHEET_CITIES[k]) || (k ? `other: ${k}` : 'unknown'); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const nowKSA = () => new Date(Date.now() + 3 * 3600e3);
const todayKSA = () => nowKSA().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const ksa = utc => new Date(new Date(String(utc).replace(' ', 'T') + 'Z').getTime() + 3 * 3600e3).toISOString();   // "YYYY-MM-DDTHH:..." in KSA
const r1 = v => Math.round(v * 10) / 10;

function dates(args, maxDays) {
  const to = isDate(args.date_to) ? args.date_to : isDate(args.date) ? args.date : todayKSA();
  const from = isDate(args.date_from) ? args.date_from : isDate(args.date) ? args.date : to;
  if (from > to) throw new Error('date_from is after date_to');
  if ((new Date(to) - new Date(from)) / 864e5 + 1 > maxDays) throw new Error(`range too long (max ${maxDays} days)`);
  return { from, to };
}
async function grouping() { const fav = await favouriteGroups(); return makeGroupOf(fav); }

// ---------- tools ----------
async function leadsByDay(args) {
  const { from, to } = dates(args, 400);
  const by = new Set([].concat(args.breakdown || []));
  const groupOf = await grouping();
  const res = await odoo.readGroup('crm.lead', [...odoo.SCOPE, ...odoo.ksaRange('create_date', from, to)], ['total_weight:sum'],
    ['create_date:day', 'state_id', 'source_id']);
  const days = {}, sources = {};
  for (const g of res) {
    const utc = g.__range && g.__range['create_date:day'] && g.__range['create_date:day'].from;
    if (!utc) continue;
    const d = ksa(utc).slice(0, 10);
    const { group, platform } = groupOf(g.source_id); const grp = group || 'organic';
    const day = days[d] = days[d] || { date: d, total: 0, paid: 0, organic: 0, wa: 0 };
    day.total += g.__count; day[grp] += g.__count;
    if (by.has('platform') && grp === 'paid') { day.paid_by_platform = day.paid_by_platform || {}; const p = platform || 'other'; day.paid_by_platform[p] = (day.paid_by_platform[p] || 0) + g.__count; }
    if (by.has('city')) { day.by_city = day.by_city || {}; const c = cityLabel(g.state_id); const x = day.by_city[c] = day.by_city[c] || { paid: 0, organic: 0, wa: 0 }; x[grp] += g.__count; }
    if (by.has('source')) { const k = g.source_id ? `${g.source_id[1]} (${g.source_id[0]})` : '(no source)'; const s = sources[k] = sources[k] || { source: k, group: grp, leads: 0 }; s.leads += g.__count; }
  }
  const rows = Object.values(days).sort((a, b) => a.date.localeCompare(b.date));
  const total = rows.reduce((a, r) => ({ total: a.total + r.total, paid: a.paid + r.paid, organic: a.organic + r.organic, wa: a.wa + r.wa }), { total: 0, paid: 0, organic: 0, wa: 0 });
  return { range: { from, to, timezone: 'Asia/Riyadh' }, totals: total, days: rows,
    ...(by.has('source') ? { sources: Object.values(sources).sort((a, b) => b.leads - a.leads) } : {}) };
}

async function hourRows(from, to) {
  return odoo.call('crm.lead', 'search_read', [[...odoo.SCOPE, ...odoo.ksaRange('create_date', from, to)]], { fields: ['create_date', 'source_id'] });
}

async function leadsByHour(args) {
  const { from, to } = dates(args, 31);
  const groupOf = await grouping();
  const raw = await hourRows(from, to);
  const days = {};
  for (const o of raw) {
    if (!o.create_date) continue;
    const t = ksa(o.create_date), d = t.slice(0, 10), h = Number(t.slice(11, 13)), g = groupOf(o.source_id).group || 'organic';
    const day = days[d] = days[d] || { date: d, hours: Array.from({ length: 24 }, (_, i) => ({ hour: i, paid: 0, organic: 0, wa: 0 })) };
    day.hours[h][g]++;
  }
  return { range: { from, to, timezone: 'Asia/Riyadh' }, days: Object.values(days).sort((a, b) => a.date.localeCompare(b.date)) };
}

// End-of-day forecast: leads so far today / the share of a day's leads that had normally arrived by this time,
// using the same weekday over the last `weeks` weeks (fallback: all of the last 28 days).
async function todayForecast(args) {
  const weeks = Math.min(Math.max(Number(args.weeks) || 4, 1), 8);
  const now = nowKSA(), today = todayKSA();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const from = addDays(today, -7 * weeks);
  const groupOf = await grouping();
  const raw = await hourRows(from, today);
  const G = ['paid', 'organic', 'wa'];
  const sofar = { paid: 0, organic: 0, wa: 0 };
  const hist = {};   // date -> { before: {g}, total: {g} }
  for (const o of raw) {
    if (!o.create_date) continue;
    const t = ksa(o.create_date), d = t.slice(0, 10), m = Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16)), g = groupOf(o.source_id).group || 'organic';
    if (d === today) { sofar[g]++; continue; }
    const x = hist[d] = hist[d] || { before: { paid: 0, organic: 0, wa: 0 }, total: { paid: 0, organic: 0, wa: 0 } };
    x.total[g]++; if (m < mins) x.before[g]++;
  }
  const wd = new Date(today + 'T00:00:00Z').getUTCDay();
  const same = Object.keys(hist).filter(d => new Date(d + 'T00:00:00Z').getUTCDay() === wd);
  const basis = same.length >= 2 ? same : Object.keys(hist);
  const out = {};
  let fTot = 0;
  for (const g of [...G, 'total']) {
    const pick = (x, k) => g === 'total' ? G.reduce((a, y) => a + x[k][y], 0) : x[k][g];
    const before = basis.reduce((a, d) => a + pick(hist[d], 'before'), 0), total = basis.reduce((a, d) => a + pick(hist[d], 'total'), 0);
    const share = total ? before / total : null;
    const now_ = g === 'total' ? G.reduce((a, y) => a + sofar[y], 0) : sofar[g];
    const fc = share ? now_ / share : null;
    out[g] = { so_far: now_, typical_share_by_now: share != null ? Math.round(share * 1000) / 1000 : null, forecast_end_of_day: fc != null ? Math.round(fc) : null,
      basis_day_average: basis.length ? Math.round(total / basis.length) : null };
    if (g !== 'total' && fc != null) fTot += fc;
  }
  out.total.forecast_sum_of_groups = Math.round(fTot);
  return { now_ksa: now.toISOString().slice(0, 16).replace('T', ' '), date: today,
    basis: { days: basis.sort(), rule: same.length >= 2 ? `same weekday, last ${weeks} weeks` : 'all days in the window' },
    method: 'forecast = leads so far / share of the day\'s leads that had arrived by this time on the basis days', groups: out };
}

const LEAD_FIELDS = ['id', 'name', 'create_date', 'source_id', 'state_id', 'stage_id', 'user_id', 'tag_ids', 'active', 'type', 'date_closed', 'total_weight', 'delivery_status'];
async function searchLeads(args) {
  const domain = Array.isArray(args.domain) ? args.domain : [];
  const { from, to } = (args.date_from || args.date_to || args.date) ? dates(args, 400) : {};
  const fields = Array.isArray(args.fields) && args.fields.length ? args.fields : ['id', 'name', 'create_date', 'source_id', 'state_id', 'stage_id'];
  const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 500);
  const full = [...odoo.SCOPE, ...(from ? odoo.ksaRange('create_date', from, to) : []), ...domain];
  if (args.count_only) return { count: await odoo.call('crm.lead', 'search_count', [full]) };
  const rows = await odoo.call('crm.lead', 'search_read', [full], { fields, limit, order: args.order || 'create_date desc' });
  return { count: rows.length, limit, rows: rows.map(r => ({ ...r, ...(r.create_date ? { create_date_ksa: ksa(r.create_date).slice(0, 19).replace('T', ' ') } : {}) })) };
}

async function sources() {
  const fav = await favouriteGroups();
  const groupOf = makeGroupOf(fav);
  const rows = await odoo.call('utm.source', 'search_read', [[]], { fields: ['id', 'name'], limit: 2000 });
  return { favourites_used: fav.used, sources: rows.map(s => ({ id: s.id, name: s.name, ...groupOf([s.id, s.name]) })) };
}

const range = { date: { type: 'string', description: 'Single day YYYY-MM-DD (KSA). Default today.' },
  date_from: { type: 'string', description: 'Start day YYYY-MM-DD (KSA)' }, date_to: { type: 'string', description: 'End day YYYY-MM-DD (KSA), inclusive' } };
const RO = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const TOOLS = [
  { name: 'awon_leads_by_day', annotations: { title: 'Awon CRM leads by day', ...RO },
    description: 'Awon CRM lead counts from Odoo per day (KSA), split into paid / organic / wa (retention) with the dashboard\'s rules (same numbers the nightly Daily-sheet fill writes). Sutra and Cash4Clothes excluded. Optional breakdowns: platform (paid leads by ad platform: meta, google, tiktok, snapchat, x, openai = ChatGPT ads, other), other), city (Riyadh, Jeddah, Mecca, Taif, Medinah, Sharqia, Asir, Qassim, other), source (Odoo UTM source).',
    inputSchema: { type: 'object', properties: { ...range, breakdown: { type: 'array', items: { type: 'string', enum: ['platform', 'city', 'source'] } } } }, run: leadsByDay },
  { name: 'awon_leads_by_hour', annotations: { title: 'Awon CRM leads by hour', ...RO },
    description: 'Awon CRM leads per hour of day (KSA, 0-23) and group (paid / organic / wa) for each day in the range (max 31 days).',
    inputSchema: { type: 'object', properties: range }, run: leadsByHour },
  { name: 'awon_today_forecast', annotations: { title: 'Today\'s leads and end-of-day forecast', ...RO },
    description: 'Awon CRM leads so far today (KSA) per group and a forecast of the end-of-day total, based on how much of a day\'s leads had normally arrived by the current time on the same weekday over the last N weeks.',
    inputSchema: { type: 'object', properties: { weeks: { type: 'integer', minimum: 1, maximum: 8, description: 'Weeks of history (default 4)' } } }, run: todayForecast },
  { name: 'awon_search_leads', annotations: { title: 'Search Awon CRM leads', ...RO },
    description: `Read Awon crm.lead records (Sutra / Cash4Clothes always excluded). Optional extra Odoo domain, e.g. [["stage_id.is_won","=",true]]. Default fields: id, name, create_date, source_id, state_id, stage_id; other useful fields: ${LEAD_FIELDS.join(', ')}. Max 500 rows; set count_only for a count. Read-only.`,
    inputSchema: { type: 'object', properties: { ...range, domain: { type: 'array', items: {} }, fields: { type: 'array', items: { type: 'string' } }, limit: { type: 'integer', minimum: 1, maximum: 500 }, order: { type: 'string' }, count_only: { type: 'boolean' } } }, run: searchLeads },
  { name: 'awon_lead_sources', annotations: { title: 'Odoo lead sources and their group', ...RO },
    description: 'All Odoo UTM sources with the group (paid / organic / wa) and paid platform the dashboard assigns to each, plus which Odoo favourite filters were used.',
    inputSchema: { type: 'object', properties: {} }, run: sources },
];

module.exports = { TOOLS };
