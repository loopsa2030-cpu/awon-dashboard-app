// Nightly fill of the team's Daily tab ("Awon <Month> <Year> (Daily)" in the MTD sheet), one block per day, one row per city.
// Replaces the scheduled Claude task that did this until 13 Dec 2026. Rules were rebuilt from what that task wrote
// (backtested on 1-12 Dec 2026) and are written down in the project's handover notes.
//
// Columns written (everything else in the block is sheet formulas or typed by the team):
//   C / I / N  daily lead targets (paid / organic / WA): copied from the previous day in the tab, or forecast / days in month
//   D / J / O  leads achieved (paid / organic / WA): Odoo, active Awon leads created that day (KSA), by region and source group
//   F          paid spend: lead-gen ad spend, by the city in the campaign name, else in the ad group / ad set / ad squad name
//   H          native CPL: F / platform-reported leads for the same campaigns
//   L          "organic spend": branding (non lead-gen) ad spend, same city rules; branding with no city is split equally
//              over the 7 cities (Qassim excluded), except Meta "Profile Visits", which follows Meta's region breakdown
// Re-check (resync): the platforms revise spend and Odoo leads get archived or re-sourced after a day is filled, so the nightly run
// also re-reads the 7 days before and corrects D, F and H, to keep the sheet equal to the ad accounts and Odoo.
//   AF         pickups: won Awon leads closed that day (KSA) in Odoo, by region. Only empty cells: a number typed by logistics stays.
// Never touched: Q (WA spend, marketing team), AI (weights, logistics) and, apart from the re-check, anything already filled unless force is set.
const odoo = require('./odoo');
const google = require('./google');
const windsor = require('./windsor');
const { cityKey, cityFromText } = require('./cities');
const { findTab, parseForecast } = require('./parse');
const { favouriteGroups, makeGroupOf } = require('./leadgroups');

const SHEET_ID = process.env.MTD_SHEET_ID || google.MTD_FILE_ID;
const FX = Number(process.env.ADS_FX_TO_USD || 1);
const SHEET_CITIES = { riyadh: 'Riyadh', jeddah: 'Jeddah', mecca: 'Mecca', taif: 'Taif', madina: 'Medinah', sharqia: 'Sharqia', asir: 'Asir', qassim: 'Qassim' };
const SPLIT_CITIES = ['riyadh', 'jeddah', 'mecca', 'taif', 'madina', 'sharqia', 'asir'];   // equal split of city-less branding
// Places with no row of their own in the sheet, counted under the nearest city that has one (team decision, 29 Dec 2026)
const SHEET_UNDER = { kharj: 'riyadh', yanbu: 'madina' };
const sheetCity = state => { const c = cityKey(stateName(state)) || 'unknown'; return SHEET_UNDER[c] || c; };
const COL = { paidTarget: 'C', paidLeads: 'D', paidSpend: 'F', cplNative: 'H', orgTarget: 'I', orgLeads: 'J', brand: 'L', waTarget: 'N', waLeads: 'O', pickups: 'AF' };
const colIdx = L => [...L].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const r2 = v => Math.round(v * 100) / 100;
const stateName = s => (s ? String(s[1]).replace(/\s*\(SA\)\s*$/, '') : '');

// Awon ad accounts only (Sutra / Cash4Clothes accounts are separate and never read here)
const PLATFORMS = {
  google:   { connector: 'google_ads', account: process.env.WINDSOR_GOOGLE_ACCOUNT || '505-956-3249', objective: 'advertising_channel_type', leads: 'conversions', adset: 'ad_group_name' },
  meta:     { connector: 'facebook', account: process.env.WINDSOR_META_ACCOUNT || '1219983855612087', objective: 'campaign_objective', leads: 'actions_offsite_conversion_fb_pixel_lead', adset: 'adset_name', region: 'region' },
  snapchat: { connector: 'snapchat', account: process.env.WINDSOR_SNAP_ACCOUNT || 'd73ea452-c58a-44e5-aa37-29e3205fcebe', objective: 'objective', leads: 'conversion_sign_ups', adset: 'ad_squad_name', region: 'region' },
  tiktok:   { connector: 'tiktok', account: process.env.WINDSOR_TIKTOK_ACCOUNT || '7282306257200005121', objective: 'objective_type', leads: 'conversions', adset: 'ad_group_name', region: 'province_name' },
  // X and OpenAI (ChatGPT) campaigns can cover all cities: lead-gen spend with no city in any name is shared over the cities by
  // where that channel's own CRM leads came from (last 30 days), so it is not lost from the sheet
  x:        { connector: 'twitter', account: process.env.WINDSOR_X_ACCOUNT || '18ce55r65qw', objective: 'objective', leads: 'conversion_sign_ups', adset: 'adgroup', shareByLeads: true },
  openai:   { connector: 'openai_ads', account: process.env.WINDSOR_OPENAI_ACCOUNT || '1317', objective: null, leads: 'conversions', adset: 'ad_group', shareByLeads: true },
};

// ---------- leads (Odoo) ----------
// Two groupings are returned: `leads` uses the dashboard's rules (paid source IDs first, then the team's Odoo favourites);
// `leadsFav` uses the Odoo favourites first. The fill writes `leads`; the dry run shows both so they can be compared.
async function leadsFor(date) {
  const fav = await favouriteGroups();
  const groupOf = makeGroupOf(fav);
  const favFirst = src => { const id = src ? src[0] : null; return id && fav.map[id] ? fav.map[id] : odoo.classify(src ? src[1] : '').group; };
  const res = await odoo.readGroup('crm.lead', [...odoo.SCOPE, ...odoo.ksaRange('create_date', date, date)], ['total_weight:sum'], ['state_id', 'source_id']);
  const leads = {}, leadsFav = {}, outside = {}, outsidePaid = {}, bySource = {};   // bySource: group -> "source name (id)" -> count (all cities)
  const add = (o, c, g, n) => { o[c] = o[c] || { paid: 0, organic: 0, wa: 0 }; o[c][g] = (o[c][g] || 0) + n; };
  for (const g of res) {
    const c = sheetCity(g.state_id);
    const grp = groupOf(g.source_id).group || 'organic', sk = g.source_id ? `${g.source_id[1]} (${g.source_id[0]})` : '(no source)';
    bySource[grp] = bySource[grp] || {}; bySource[grp][sk] = (bySource[grp][sk] || 0) + g.__count;
    if (!SHEET_CITIES[c]) { outside[c] = (outside[c] || 0) + g.__count; if (grp === 'paid') outsidePaid[c] = (outsidePaid[c] || 0) + g.__count; continue; }
    add(leads, c, groupOf(g.source_id).group || 'organic', g.__count);
    add(leadsFav, c, favFirst(g.source_id) || 'organic', g.__count);
  }
  return { leads, leadsFav, outside, outsidePaid, bySource };
}

// Pickups per day and city: { date: { city: n } }. by 'closed' = day the lead was won; 'deadline' = scheduled pickup day of received orders
async function pickupsFor(from, to, by = 'closed') {
  const dom = by === 'closed' ? odoo.ksaRange('date_closed', from, to) : [['date_deadline', '>=', from], ['date_deadline', '<=', to], ['delivery_status', '=', '6']];
  const f = by === 'closed' ? 'date_closed:day' : 'date_deadline:day', out = {};
  for (const g of await odoo.readGroup('crm.lead', [...odoo.SCOPE, ['stage_id.is_won', '=', true], ...dom], [], [f, 'state_id'])) {
    const s = g.__range && g.__range[f] && String(g.__range[f].from); if (!s) continue;
    const d = s.length > 10 ? new Date(Date.parse(s.replace(' ', 'T') + 'Z') + 3 * 3600e3).toISOString().slice(0, 10) : s;
    const c = sheetCity(g.state_id); out[d] = out[d] || {}; out[d][c] = (out[d][c] || 0) + g.__count;
  }
  return out;
}

// ---------- spend (Windsor) ----------
// City shares of a channel's own CRM leads over the 30 days up to `date`; equal shares when it has none
async function leadShares(platform, date) {
  const f = new Date(date + 'T00:00:00Z'); f.setUTCDate(f.getUTCDate() - 29);
  const by = {}; let tot = 0;
  const res = await odoo.readGroup('crm.lead', [...odoo.SCOPE, ...odoo.ksaRange('create_date', f.toISOString().slice(0, 10), date), ['source_id', 'in', odoo.PAID_SOURCES[platform]]], [], ['state_id']);
  for (const g of res) { const c = sheetCity(g.state_id); if (!SPLIT_CITIES.includes(c)) continue; by[c] = (by[c] || 0) + g.__count; tot += g.__count; }
  return { leads: tot, shares: SPLIT_CITIES.map(c => [c, tot ? (by[c] || 0) / tot : 1 / SPLIT_CITIES.length]).filter(x => x[1] > 0) };
}
// One query for a whole range, answered day by day (the re-check covers several days). Snapchat ad squad reports fail over more
// than one day unless they go down to the ad, so the ad name is added there.
function rangeQuery(from, to) {
  const memo = new Map();
  return async (connector, account, fields, date) => {
    if (connector === 'snapchat' && fields.includes('ad_squad_name')) fields = [...fields, 'ad_name'];
    const k = connector + '|' + fields.join(',');
    if (!memo.has(k)) memo.set(k, windsor.query(connector, account, fields, from, to));
    return (await memo.get(k)).filter(r => String(r.date).slice(0, 10) === date);
  };
}
const dayQuery = (connector, account, fields, date) => windsor.query(connector, account, fields, date, date);
async function spendFor(date, query = dayQuery) {
  const paid = {}, native = {}, brand = {}, notes = [];
  const add = (o, c, v) => { o[c] = (o[c] || 0) + v; };
  let splitBrand = 0;
  // The platforms run in parallel (each one's own queries stay in order)
  await Promise.all(Object.entries(PLATFORMS).map(async ([name, p]) => {
    const rows = await query(p.connector, p.account, ['date', 'campaign', 'campaign_id', ...(p.objective ? [p.objective] : []), 'spend', p.leads], date);
    const cityless = [];
    for (const r of rows) {
      const sp = (Number(r.spend) || 0) * FX, ld = Number(r[p.leads]) || 0;
      if (!sp && !ld) continue;
      const lg = windsor.isLeadgen(name, r[p.objective], r.campaign);
      const c = cityFromText(r.campaign);
      if (c) { if (lg) { add(paid, c, sp); add(native, c, ld); } else add(brand, c, sp); }
      else cityless.push({ campaign: String(r.campaign || ''), id: String(r.campaign_id || ''), lg, sp, ld });
    }
    if (!cityless.some(x => x.sp)) return;
    // Campaigns without a city: use the ad group / ad set / ad squad names
    const sets = await query(p.connector, p.account, ['date', 'campaign', 'campaign_id', p.adset, 'spend', p.leads], date);
    // Match by campaign ID: Windsor can report a renamed campaign under its old name in one report and the new one in another
    const same = (x, cl) => (cl.id && x.campaign_id ? String(x.campaign_id) === cl.id : String(x.campaign || '') === cl.campaign);
    for (const cl of cityless) {
      if (!cl.sp) continue;
      let left = cl.sp, leftLd = cl.ld;
      for (const s of sets) {
        if (!same(s, cl)) continue;
        const sp = (Number(s.spend) || 0) * FX, ld = Number(s[p.leads]) || 0, c = cityFromText(s[p.adset]);
        if (!c || (!sp && !ld)) continue;
        if (cl.lg) { add(paid, c, sp); add(native, c, ld); } else add(brand, c, sp);
        left -= sp; leftLd -= ld;
      }
      if (left < 0.01) continue;
      if (cl.lg && p.shareByLeads) {
        const { leads: n, shares } = await leadShares(name, date);
        for (const [c, f] of shares) { add(paid, c, left * f); add(native, c, Math.max(0, leftLd) * f); }
        notes.push(`${name} "${cl.campaign}": $${r2(left)} lead-gen spend with no city, shared ${n ? `by the channel's ${n} CRM leads of the last 30 days` : 'equally over 7 cities'}`);
        continue;
      }
      if (cl.lg) { notes.push(`${name} "${cl.campaign}": $${r2(left)} lead-gen spend with no city, left out of paid spend`); continue; }
      if (name === 'meta' && /profile.?visits/i.test(cl.campaign) && p.region) {
        // Meta Profile Visits: by Meta region; Makkah region goes to Jeddah
        const reg = await query(p.connector, p.account, ['date', 'campaign', 'campaign_id', p.region, 'spend'], date);
        let used = 0;
        for (const g of reg) {
          if (!same(g, cl)) continue;
          let c = cityFromText(g[p.region]); if (c === 'mecca') c = 'jeddah';
          const sp = (Number(g.spend) || 0) * FX;
          if (c && SPLIT_CITIES.includes(c) && sp) { add(brand, c, sp); used += sp; }
        }
        left -= used;
      }
      if (left > 0.01) { splitBrand += left; notes.push(`${name} "${cl.campaign}": $${r2(left)} branding split equally (ad sets seen: ${sets.filter(x => same(x, cl)).length})`); }
    }
  }));
  if (splitBrand) for (const c of SPLIT_CITIES) add(brand, c, splitBrand / SPLIT_CITIES.length);
  return { paid, native, brand, notes };
}

// ---------- sheet ----------
function parseDay(v) {
  if (typeof v === 'number' && v > 40000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v || '').trim());
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}
// Row numbers of each city's row for every dated block in the tab, plus the values already there.
async function tabLayout(date) {
  const [y, m] = date.split('-').map(Number);
  const tab = findTab(await google.sheet.titles(SHEET_ID), { year: y, month: m, kind: 'daily' });
  if (!tab) throw new Error(`No Daily tab for ${date.slice(0, 7)} in the MTD sheet`);
  const grid = await google.sheet.get(SHEET_ID, `'${tab}'!A1:AF400`);
  const days = {};
  let cur = null;
  grid.forEach((row, i) => {
    const d = parseDay(row[0]);
    if (d) cur = d;
    const city = cityKey(row[1]);
    if (!cur || !city || !SHEET_CITIES[city]) return;
    const at = L => row[colIdx(L)];
    days[cur] = days[cur] || {};
    days[cur][city] = { row: i + 1, ...Object.fromEntries(Object.entries(COL).map(([k, L]) => [k, at(L)])) };
  });
  return { tab, days };
}
const empty = v => v === undefined || v === null || v === '';

async function forecastTargets(date) {
  const [y, m] = date.split('-').map(Number);
  const wb = await google.workbook('forecast');
  const tab = findTab(wb.sheetNames, { year: y, month: m, kind: 'forecast' });
  if (!tab) return null;
  const f = parseForecast(wb.read([tab])[tab]);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Object.fromEntries(f.cities.map(c => [c.city, { paidTarget: c.paid.leads / dim, orgTarget: c.organic.leads / dim, waTarget: c.wa.leads / dim }]));
}

// ---------- main ----------
// opts: { dry: true } computes and compares without writing; { force: true } overwrites cells that are already filled.
async function fill(date, opts = {}) {
  const [layout, L, S, P] = await Promise.all([tabLayout(date), leadsFor(date), spendFor(date), pickupsFor(date, date).then(p => p[date] || {})]);
  const block = layout.days[date];
  if (!block) throw new Error(`No block for ${date} in "${layout.tab}"`);
  // Targets: previous day in the same tab, else forecast / days in month
  const prev = Object.keys(layout.days).filter(d => d < date && Object.values(layout.days[d]).some(x => !empty(x.paidTarget))).sort().pop();
  const fc = prev ? null : await forecastTargets(date).catch(() => null);
  const updates = [], cities = {}, skipped = [];
  for (const [c, cell] of Object.entries(block)) {
    // A city with no leads and no spend that day (e.g. Qassim) is left as the team keeps it
    const quiet = !(L.leads[c] && (L.leads[c].paid || L.leads[c].organic || L.leads[c].wa)) && !S.paid[c] && !S.brand[c] && !P[c];
    if (quiet) { cities[SHEET_CITIES[c]] = { new: null, now: null, leadsFavFirst: null, quiet: true }; continue; }
    const t = prev ? layout.days[prev][c] || {} : (fc && fc[c]) || {};
    const ld = L.leads[c] || { paid: 0, organic: 0, wa: 0 };
    const paid = r2(S.paid[c] || 0), nat = S.native[c] || 0;
    const v = {
      paidTarget: empty(t.paidTarget) ? null : t.paidTarget, orgTarget: empty(t.orgTarget) ? null : t.orgTarget, waTarget: empty(t.waTarget) ? null : t.waTarget,
      paidLeads: ld.paid, orgLeads: ld.organic, waLeads: ld.wa,
      paidSpend: paid || null, cplNative: paid && nat ? r2(paid / nat) : null, brand: r2(S.brand[c] || 0) || null, pickups: P[c] || null,
    };
    cities[SHEET_CITIES[c]] = { new: v, now: Object.fromEntries(Object.keys(COL).map(k => [k, cell[k] ?? null])), leadsFavFirst: L.leadsFav[c] || null };
    for (const [k, val] of Object.entries(v)) {
      if (val === null) continue;
      if (!empty(cell[k]) && (!opts.force || k === 'pickups')) { if (cell[k] !== val) skipped.push(`${SHEET_CITIES[c]} ${COL[k]}`); continue; }
      updates.push({ range: `'${layout.tab}'!${COL[k]}${cell.row}`, values: [[val]] });
    }
  }
  if (!opts.dry && updates.length) await google.sheet.batchUpdate(SHEET_ID, updates);
  return { date, tab: layout.tab, written: opts.dry ? 0 : updates.length, wouldWrite: updates.length, keptExisting: skipped,
    targetsFrom: prev ? `previous day ${prev}` : fc ? 'forecast' : 'none', notes: S.notes, leadsOutsideSheetCities: L.outside, cities,
    ...(opts.sources ? { leadsBySource: Object.fromEntries(Object.entries(L.bySource).map(([g, m]) => [g, Object.fromEntries(Object.entries(m).sort((x, y) => y[1] - x[1]))])) } : {}) };
}

// ---------- re-check of filled days ----------
// Corrects paid leads (D), paid spend (F) and native CPL (H) for every day from..to. opts.dry compares only.
// Guard (on unless opts.guard === false): when a day's new total is over 15% below the sheet, that column is kept and reported,
// so a half-loaded source or a day the team typed on purpose is never wiped by the nightly run.
async function resync(from, to, opts = {}) {
  const dates = []; for (let d = from; d <= to; d = new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)) dates.push(d);
  const q = rangeQuery(from, to), tabs = {}, out = [], updates = [], pk = pickupsFor(from, to).catch(e => { console.error('pickups', e.message); return {}; });
  const tabOf = d => tabs[d.slice(0, 7)] || (tabs[d.slice(0, 7)] = tabLayout(d));
  const one = async date => {
    const [layout, L, S, P] = await Promise.all([tabOf(date), leadsFor(date), spendFor(date, q), pk.then(p => p[date] || {})]);
    const block = layout.days[date];
    if (!block) return { date, error: 'no block in the tab' };
    const n = v => Number(v) || 0, was = { D: 0, F: 0 }, now = { D: 0, F: 0 }, val = {};
    for (const [c, cell] of Object.entries(block)) {
      const D = (L.leads[c] || {}).paid || 0, F = r2(S.paid[c] || 0), nat = S.native[c] || 0;
      val[c] = { paidLeads: D, paidSpend: F, cplNative: F && nat ? r2(F / nat) : null };
      was.D += n(cell.paidLeads); was.F += n(cell.paidSpend); now.D += D; now.F += F;
    }
    const kept = [], keep = (k, name) => { if (opts.guard !== false && now[k] < was[k] * 0.85) { kept.push(`${name}: sheet ${r2(was[k])}, source ${r2(now[k])}`); return true; } return false; };
    const noD = keep('D', 'paid leads'), noF = keep('F', 'paid spend');
    let cells = 0;
    for (const [c, cell] of Object.entries(block)) for (const [k, v] of Object.entries(val[c])) {
      if (v === null || (k === 'paidLeads' ? noD : noF)) continue;
      if (empty(cell[k]) ? !v : Math.abs(n(cell[k]) - v) < 0.005) continue;
      cells++; updates.push({ range: `'${layout.tab}'!${COL[k]}${cell.row}`, values: [[v]] });
    }
    for (const [c, cell] of Object.entries(block)) if (empty(cell.pickups) && P[c]) { cells++; updates.push({ range: `'${layout.tab}'!${COL.pickups}${cell.row}`, values: [[P[c]]] }); }
    // what cannot be in the sheet: paid leads outside its cities, and lead-gen spend with no city
    return { date, cells, leads: [was.D, now.D], spend: [r2(was.F), r2(now.F)], leadsOutside: L.outsidePaid, ...(kept.length ? { kept } : {}),
      ...(S.notes.some(x => /left out/.test(x)) ? { notes: S.notes.filter(x => /left out/.test(x)) } : {}) };
  };
  for (let i = 0; i < dates.length; i += 4) out.push(...await Promise.all(dates.slice(i, i + 4).map(d => one(d).catch(e => ({ date: d, error: e.message })))));
  if (!opts.dry && updates.length) await google.sheet.batchUpdate(SHEET_ID, updates);
  return { from, to, dry: !!opts.dry, cells: updates.length, written: opts.dry ? 0 : updates.length, days: out };
}

module.exports = { fill, resync, leadsFor, pickupsFor, PLATFORMS };
