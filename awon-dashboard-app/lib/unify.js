// Rebuilds every old month of the MTD workbook in the current "Awon <Month> <Year> (Daily)" layout, as new tabs made by copying
// the December 2026 tab. The original tabs are never changed (October and November 2026 are only renamed to "OLD ...", because
// the new tab needs their name). Recorded numbers are kept; empty days are filled from the ad accounts and Odoo; what is still
// missing is coloured by the team that has to add it, and counted live in the "Data status" tab.
//
// Helper columns AO:AY (hidden) in every tab: AO / AP / AQ = this city owes WA spend / weight / pickups that day (1);
// AR..AY on the day's total row = day still open for paid spend, organic spend, WA spend, paid / organic / WA leads, pickups, weights.
const google = require('./google');
const odoo = require('./odoo');
const windsor = require('./windsor');
const H = require('./mtdhistory');
const { cityFromText } = require('./cities');
const { findTab, parseForecast } = require('./parse');
const { leadsFor, pickupsFor, PLATFORMS } = require('./dailyfill');

const ID = process.env.MTD_SHEET_ID || google.MTD_FILE_ID;
const TEMPLATE = 'Awon December 2026 (Daily)';
const FIRST = '2024-01', LAST = '2026-11', ODOO_FROM = '2026-03';
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const label = ym => `${NAMES[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const title = ym => `Awon ${label(ym)} (Daily)`;
const sheetId = ym => 700000000 + Number(ym.replace('-', ''));
const STATUS_ID = 700000001;
const LABELS = { riyadh: 'Riyadh', jeddah: 'Jeddah', mecca: 'Mecca', taif: 'Taif', madina: 'Medinah', sharqia: 'Sharqia', asir: 'Asir', qassim: 'Qassim', hail: 'Hail' };
// Paid spend and native CPL taken from the ad accounts instead of the team's figures, which were 9-14% lower (user's decision, 31 Dec 2026)
const USE_CHANNELS = new Set(['2025-07', '2025-08', '2025-09', '2025-10']);
const HOLIDAYS = new Set(['2024-04-10', '2024-06-15', '2024-06-16', '2024-09-23', '2025-03-30', '2025-06-07', '2025-09-23']);
const CLR = { marketing: '#FFD966', logistics: '#9FC5E8', pickups: '#D5A6E6', none: '#F4B6B6' };
const rgb = h => ({ red: parseInt(h.slice(1, 3), 16) / 255, green: parseInt(h.slice(3, 5), 16) / 255, blue: parseInt(h.slice(5, 7), 16) / 255 });
const r2 = H.r2;
const colName = i => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const colIdx = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const months = (from, to) => { const out = []; let [y, m] = from.split('-').map(Number); for (;;) { const k = `${y}-${String(m).padStart(2, '0')}`; if (k > to) return out; out.push(k); if (++m > 12) { m = 1; y++; } } };
const friday = d => new Date(d + 'T00:00:00Z').getUTCDay() === 5;
const serial = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const F = v => (Number.isInteger(v) ? String(v) : `${Math.round(v * 100)}/100`);   // no decimal sign: the sheet's locale uses another one

// ---------- ad accounts ----------
// Campaigns of other brands that ran in the same accounts. ("Ghaith" is Awon's own campaign name of 2024: the team counted it.)
const OTHER = /c4c|cash ?4|sutra|gento|^\s*loop\b|^\s*pp\b/i;
// TikTok ran in an older account, billed in SAR, until 8 Sep 2025 (connected to Windsor on 31 Dec 2026)
const OLD_TIKTOK = { account: '7215110791673282561', until: '2025-09', fx: 1 / 3.75 };
async function channelSpend(ym) {
  const ds = H.daysOf(ym), out = Object.fromEntries(ds.map(d => [d, { paid: {}, brand: {}, leads: {} }])), seen = {};
  const from = [['google'], ['meta'], ['snapchat'], ['tiktok'], ...(ym <= OLD_TIKTOK.until ? [['tiktok', OLD_TIKTOK]] : [])];
  await Promise.all(from.map(async ([name, alt]) => {
    const p = PLATFORMS[name], fx = alt ? alt.fx : 1;
    const rows = await windsor.query(p.connector, alt ? alt.account : p.account, ['date', 'campaign', p.objective, 'spend', p.leads], ds[0], ds[ds.length - 1], [['spend', 'gt', 0]]);
    for (const r of rows) {
      const d = String(r.date).slice(0, 10), sp = (Number(r.spend) || 0) * fx; if (!sp || !out[d] || OTHER.test(r.campaign || '')) continue;
      const sk = alt ? 'tiktokOld' : name; seen[sk] = (seen[sk] || 0) + sp;
      const lg = windsor.isLeadgen(name, r[p.objective], r.campaign), o = out[d][lg ? 'paid' : 'brand'], c = H.city(cityFromText(r.campaign)) || '';
      o[c] = (o[c] || 0) + sp;
      if (lg) out[d].leads[c] = (out[d].leads[c] || 0) + (Number(r[p.leads]) || 0);
    }
  }));
  return { days: out, seen };
}

// ---------- one month ----------
async function grids(ym, titles) {
  const g = {};
  await Promise.all(H.tabsFor(ym, titles).map(async x => { g[x.role] = await google.values.get(ID, `'${x.name.replace(/'/g, "''")}'`); }));
  return g;
}
// WhatsApp spend that is only known as a month total: cells of the old weekly / MTD tabs, added up
const WA_MONTH = { '2025-12': ['Dec 2025 Weekly', 'H13'], '2026-01': ['Jan 2026 Weekly', 'H13'], '2026-02': ['Feb 2026 Weekly', 'H13'],
  '2026-04': ['Awon April 2026(MTD )', 'Q15'], '2026-05': ['Awon May 2026(MTD )', 'Q20', 'T20', 'Q28', 'T28'], '2026-06': ['Awon June 2026(MTD)', 'Q20', 'T20', 'Q28', 'T28'] };

async function month(ym, titles) {
  const rec = H.readMonth(ym, await grids(ym, titles)), before = H.totals(rec), fills = {}, info = [];
  const days = H.daysOf(ym), has = (d, k) => { const t = rec.days[d].total[k]; return (t !== undefined && t !== null && t !== 0) || !!rec.sum(d, k); };
  const note = (d, k, t) => { rec.cellNotes = rec.cellNotes || {}; (rec.cellNotes[`${d}|${k}`] = rec.cellNotes[`${d}|${k}`] || []).push(t); };
  const set = (d, c, k, v) => { rec.days[d][c] = rec.days[d][c] || {}; rec.days[d][c][k] = v; if (v) rec.cities.add(c); };
  rec.brandChecked = new Set();

  const swap = USE_CHANNELS.has(ym);
  if (swap) { for (const d of days) { for (const c of [...H.CITIES, 'hail']) if (rec.days[d][c]) { delete rec.days[d][c].spend; delete rec.days[d][c].cplN; } delete rec.days[d].total.spend; } rec.notes = {}; }

  // Odoo: pickups for days without any (Odoo holds Awon's pickups since March 2026), paid leads for 28-30 June 2026
  if (ym >= ODOO_FROM) {
    const p = await pickupsFor(days[0], days[days.length - 1]);
    let n = 0, sheet = 0, same = 0; const dd = [];
    for (const d of days) {
      const o = p[d] || {}, tot = Object.values(o).reduce((a, b) => a + b, 0);
      if (ym >= '2026-08' && friday(d) && !has(d, 'pickups')) continue;   // complete months: the team leaves Fridays empty
      if (has(d, 'pickups')) { sheet += rec.sum(d, 'pickups'); same += tot; continue; }
      let any = false; for (const [c, v] of Object.entries(o)) if (v && (H.CITIES.includes(c) || c === 'hail')) { set(d, c, 'pickups', v); n += v; any = true; }
      if (any) dd.push(+d.slice(8));
    }
    const alt = await pickupsFor(days[0], days[days.length - 1], 'deadline').catch(() => ({})), sumOf = o => days.filter(d => !dd.includes(+d.slice(8))).reduce((a, d) => a + Object.values(o[d] || {}).reduce((x, y) => x + y, 0), 0), all = o => Object.values(o).reduce((a, x) => a + Object.values(x).reduce((p, y) => p + y, 0), 0);
    fills.pickups = { days: dd.length, total: n, checkOnSheetDays: { sheet, byClosed: same, byDeadline: sumOf(alt) }, monthByClosed: all(p), monthByDeadline: all(alt) };
    if (dd.length > 4) info.push(`Pickups of ${dd.length} days filled from Odoo.`);
  }
  if (ym === '2026-06') {
    let n = 0;
    for (const d of H.DROP_SPEND) { const L = await leadsFor(d); for (const [c, x] of Object.entries(L.leads)) if (x.paid) { set(d, c, 'paid', x.paid); n += x.paid; } note(d, 'paid', 'Paid leads from Odoo (never entered).'); }
    fills.paid = { days: 3, total: n }; info.push('28-30 June: paid leads from Odoo and spend from the ad accounts (the sheet had a copy of 27 June).');
  }

  // Ad accounts: paid spend of empty days, organic (branding) spend wherever the team never kept it by day
  const noSpend = days.filter(d => !has(d, 'spend')), noBrand = days.filter(d => !has(d, 'brand'));
  if (noSpend.length || (noBrand.length && ym < '2026-07')) {
    const S = await channelSpend(ym);
    rec.patch = { spend: noSpend, cplN: swap ? days : [], brand: ym < '2026-07' ? noBrand : [] };
    const active = H.CITIES.filter(c => c !== 'qassim' && (rec.cities.has(c)));
    if (!active.length) for (const d of days) for (const o of [S.days[d].paid, S.days[d].brand]) for (const c of Object.keys(o)) if (c && !active.includes(c)) active.push(c);
    let sp = 0, br = 0;
    for (const d of noSpend) {
      const o = S.days[d].paid, tot = r2(Object.values(o).reduce((a, b) => a + b, 0)); if (!tot) continue;
      for (const [c, v] of Object.entries(o)) if (c) { set(d, c, 'spend', r2(v)); if (swap && v && S.days[d].leads[c]) set(d, c, 'cplN', r2(v / S.days[d].leads[c])); }
      if (o['']) rec.days[d].total.spend = tot;
      sp += tot; note(d, 'spend', 'From the ad accounts.');
    }
    if (noBrand.length && ym < '2026-07') for (const d of noBrand) {
      const o = S.days[d].brand; rec.brandChecked.add(d);
      const share = active.length ? (o[''] || 0) / active.length : 0;
      for (const c of new Set([...active, ...Object.keys(o).filter(Boolean)])) { const v = r2((o[c] || 0) + (active.includes(c) ? share : 0)); if (v) { set(d, c, 'brand', v); br += v; } }
    }
    fills.spend = { days: noSpend.length, total: r2(sp) }; fills.brand = { days: noBrand.length, total: r2(br) }; fills.seen = Object.fromEntries(Object.entries(S.seen).map(([k, v]) => [k, Math.round(v)]));
    if (noSpend.length && ym !== '2026-06') info.push(`Paid spend of ${noSpend.length === days.length ? 'the whole month' : 'day ' + noSpend.map(d => +d.slice(8)).join(', ')} from the ad accounts${swap ? ', replacing lower figures typed at the time' : ''}.`);
    if (noBrand.length > 10) info.push('Organic spend is the branding campaigns of the connected ad accounts.');
  }

  // WhatsApp month total, when the days are not known
  if (WA_MONTH[ym] && !days.some(d => has(d, 'waSpend'))) {
    const [t, ...cells] = WA_MONTH[ym], name = H.tabName(titles, t);
    if (name) { let s = 0; for (const c of cells) { const v = await google.values.get(ID, `'${name}'!${c}`); s += H.num(v[0] && v[0][0]) || 0; } if (s) { rec.month.waSpend = { total: r2(s) }; info.push('WA spend is known only as a month total (shown in row 12) until the days are added.'); } }
  }

  // What the reader should know about this month
  const only = k => days.some(d => rec.days[d].total[k] !== undefined && rec.sum(d, k) === null);
  const part = k => days.some(d => rec.days[d].total[k] !== undefined && rec.sum(d, k) !== null);
  const lost = [['paid', 'paid leads'], ['org', 'organic leads'], ['wa', 'WA leads'], ['weight', 'weights']].filter(([k]) => only(k)).map(x => x[1]);
  if (lost.length) info.push(`Recorded only as day totals, without cities: ${lost.join(', ')}.`);
  if (part('spend') || part('paid')) info.push('On some days the cities do not add up to the day total: the total row holds the official figure.');
  if ((H.LAYOUT[ym] || {}).scale) info.push('City paid spend is the team\'s marketing spend per city, scaled to the day\'s paid spend.');
  if (ym === '2026-03') info.push('Makkah\'s weights are inside Jeddah: the drivers\' tab did not separate them.');
  if (rec.combined) info.push('Jeddah includes Makkah where the old tab had one row for both.');
  if (ym === '2025-06') info.push('Pickups and weights are known only as month totals per city (rows 4-11).');
  if (H.SPREAD[ym] && !swap) info.push(`Paid spend of ${H.SPREAD[ym].map(x => x.join('-')).join(' and ')} was spread evenly over the days by the team.`);
  for (const [k, t] of [['onGround', 'on-ground'], ['affiliate', 'affiliate']]) if (rec.extra[k] > 1) info.push(`${Math.round(rec.extra[k])} ${t} leads stay in the old tab (no column in this layout).`);
  if (ym < '2024-05') info.push('No tab existed for this month: leads, pickups and weights are not in the workbook or in Odoo.');
  return { ym, rec, before, after: H.totals(rec), fills, info };
}

// ---------- the tab ----------
const IN = { C: 'tPaid', D: 'paid', F: 'spend', H: 'cplN', I: 'tOrg', J: 'org', L: 'brand', N: 'tWa', O: 'wa', Q: 'waSpend', T: 'pr', W: 'ugc', AF: 'pickups', AI: 'weight' };
const SUMS = ['C', 'D', 'F', 'I', 'J', 'L', 'N', 'O', 'Q', 'S', 'T', 'V', 'W', 'AF', 'AI'];
function derived(r) {
  return { E: `=IFERROR(D${r}-C${r},"")`, G: `=IFERROR(F${r}/D${r},"")`, K: `=IFERROR(J${r}-I${r},"")`, M: `=IFERROR(L${r}/J${r},"")`, P: `=IFERROR(O${r}-N${r},"")`, R: `=IFERROR(Q${r}/O${r},"")`,
    U: `=IFERROR(T${r}-S${r},"")`, X: `=IFERROR(W${r}-V${r},"")`, Z: `=IFERROR(F${r}+L${r}+Q${r},"")`, AA: `=IFERROR(C${r}+I${r}+N${r},"")`, AB: `=IFERROR(D${r}+J${r}+O${r},"")`, AC: `=AB${r}-AA${r}`, AD: `=IFERROR(Z${r}/AB${r},"")`,
    AG: `=IFERROR((F${r}+L${r}+Q${r})/AF${r},"0")`, AH: `=IFERROR(AF${r}/(D${r}+J${r}+O${r}),"0")`, AJ: `=IFERROR((F${r}+L${r}+Q${r})/AI${r},"0")` };
}
// Helper columns of one day block (first row s). own: static flags per city for months whose sheet cannot tell
function helpers(s, opt = {}) {
  const t = s + 8, past = `$A$${s}<>"",$A$${s}<TODAY()`, cities = [];
  for (let i = 0; i < 8; i++) {
    const r = s + i, o = (opt.own && opt.own[i]) || {};
    cities.push({ AO: o.wa !== undefined ? o.wa : `=IF(AND(N(O${r})>0,WEEKDAY($A$${s})<>6),1,0)`, AP: o.weight !== undefined ? o.weight : `=IF(AND(N(AF${r})>0,WEEKDAY($A$${s})<>6),1,0)`, AQ: o.pickups || 0 });
  }
  const open = c => `=IF(AND(${past},N(${c}${t})=0),1,0)`;
  const owe = (flag, c) => `=IF(AND(${past}),IF(AND(COUNT(${c}${s}:${c}${s + 7})=0,N(${c}${t})>0),0,IF(COUNTIFS(${flag}${s}:${flag}${s + 7},1,${c}${s}:${c}${s + 7},"")>0,1,0)),0)`;
  return { cities, total: { AR: opt.spendChecked ? 0 : open('F'), AS: opt.brandChecked ? 0 : open('L'), AT: owe('AO', 'Q'), AU: open('D'), AV: open('J'), AW: opt.noWa ? 0 : open('O'), AX: owe('AQ', 'AF'), AY: owe('AP', 'AI') } };
}
function buildCells(M) {
  const { ym, rec } = M, days = H.daysOf(ym), last = 12 + 9 * days.length, cells = {}, notes = {};
  const put = (r, o) => { for (const [c, v] of Object.entries(o)) if (v !== null && v !== undefined && v !== '') cells[c + r] = v; };
  // Hail had its own row in Feb-July 2026, when Qassim was not served: it takes the eighth row there
  const eighth = rec.cities.has('hail') && days.some(d => rec.days[d].hail && Object.values(rec.days[d].hail).some(v => v)) ? 'hail' : 'qassim';
  const cities = [...H.CITIES.slice(0, 7), eighth];
  cells.A1 = label(ym); cells.AO2 = M.info.join(' ');
  const list = (c, off) => days.map((_, i) => `${c}${13 + 9 * i + off}`).join(',');
  for (let i = 0; i < 9; i++) {
    const r = 4 + i, sum = c => {
      const k = IN[c], base = `SUM(${list(c, i)})`, m = k && rec.month[k];
      if (!m) return '=' + base;
      if (i === 8) return m.total ? `=IF(${base}>0,${base},${F(m.total)})` : `=IF(${base}>0,${base},SUM(${c}4:${c}11))`;
      return m[cities[i]] ? `=IF(${base}>0,${base},${F(m[cities[i]])})` : '=' + base;
    };
    if (i < 8) cells['B' + r] = LABELS[cities[i]];
    put(r, Object.fromEntries(SUMS.map(c => [c, sum(c)]))); put(r, derived(r)); cells['H' + r] = `=IFERROR(G${r}*65/100,"")`;
  }
  const working = d => !friday(d) && !HOLIDAYS.has(d);
  const crew = cities.filter(c => rec.cities.has(c));
  days.forEach((d, i) => {
    const s = 13 + 9 * i, t = s + 8, D = rec.days[d];
    cells['A' + s] = serial(d);
    cities.forEach((c, j) => { const r = s + j; cells['B' + r] = LABELS[c]; const o = D[c] || {}; put(r, Object.fromEntries(Object.entries(IN).map(([L, k]) => [L, o[k]]))); put(r, derived(r)); });
    for (const c of SUMS) {
      const k = IN[c], range = `${c}${s}:${c}${s + 7}`, tv = k && D.total[k], cs = k ? rec.sum(d, k) : null;
      if (tv === undefined || tv === null || !k) cells[c + t] = `=IFERROR(SUM(${range}),"")`;
      else if (cs === null) cells[c + t] = `=IF(COUNT(${range})>0,SUM(${range}),${F(tv)})`;
      else { const x = r2(tv - cs); cells[c + t] = `=IFERROR(SUM(${range})${x < 0 ? '-' : '+'}${F(Math.abs(x))},"")`; if (!/^t[A-Z]/.test(k)) notes[c + t] = [`Day total as recorded: the cities add up to ${Math.abs(x)} ${x > 0 ? 'less' : 'more'}.`]; }
    }
    put(t, derived(t));
    const early = ym < ODOO_FROM;
    // Before March 2026 Odoo cannot say who worked: every served city on every working day owes pickups and weight, unless a day total exists
    const own = cities.map(c => ({
      ...(D.total.wa !== undefined && rec.sum(d, 'wa') === null ? { wa: crew.includes(c) && !friday(d) ? 1 : 0 } : {}),
      ...(early ? { weight: crew.includes(c) && working(d) && !D.total.weight ? 1 : 0, pickups: crew.includes(c) && working(d) ? 1 : 0 } : {}),
    }));
    if (early && H.CITIES.some(c => D[c] && D[c].weight)) own.forEach((o, j) => { if (!(D[cities[j]] && D[cities[j]].weight)) o.weight = 0; });        // cities without a crew that day
    if (early && H.CITIES.some(c => D[c] && D[c].pickups)) own.forEach((o, j) => { if (!(D[cities[j]] && D[cities[j]].pickups)) o.pickups = 0; });
    if (ym === '2026-03') own[H.CITIES.indexOf('mecca')].weight = 0;   // the drivers' tab of March lists Makkah's drivers under Jeddah
    const h = helpers(s, { own, brandChecked: rec.brandChecked.has(d), spendChecked: !!(rec.patch && rec.patch.spend.includes(d)), noWa: ym < '2024-11' });
    h.cities.forEach((o, j) => put(s + j, o)); put(t, h.total);
    for (const x of rec.notes[d] || []) (notes['F' + t] = notes['F' + t] || []).push(x);
    for (const [k, a] of Object.entries(rec.cellNotes || {})) { const [dd, m] = k.split('|'); if (dd === d) { const L = Object.keys(IN).find(z => IN[z] === m); (notes[L + t] = notes[L + t] || []).push(...a); } }
  });
  Object.assign(cells, M.extra || {});
  KEY.forEach(([txt], i) => { cells['AK' + (4 + i)] = txt; });
  return { cells, notes, last };
}
const KEY = [['Colour key: still missing', null], ['WA spend: marketing team', 'marketing'], ['Weight: logistics team', 'logistics'], ['Pickups: logistics team (not in Odoo)', 'pickups'], ['No record found', 'none']];

const val = v => (v === undefined || v === null ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : /^=/.test(v) ? { formulaValue: v } : { stringValue: v } });
function rowsOf(cells, notes, r0, r1, c0, c1) {
  const rows = [];
  for (let r = r0; r <= r1; r++) { const values = []; for (let c = c0; c <= c1; c++) { const a = colName(c) + r, x = val(cells[a]); if (notes[a]) x.note = notes[a].join('\n'); values.push(x); } rows.push({ values }); }
  return rows;
}
const cf = (sid, c, last, formula, color) => ({ addConditionalFormatRule: { index: 0, rule: { ranges: [{ sheetId: sid, startRowIndex: 12, endRowIndex: last, startColumnIndex: colIdx(c), endColumnIndex: colIdx(c) + 1 }],
  booleanRule: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] }, format: { backgroundColor: rgb(CLR[color]) } } } } });
const batch = requests => google.sheet.raw(ID, ':batchUpdate', 'POST', { requests });

// The December tab gets the helper columns, the colours and the key; every copy inherits them (January's tab too, when the team copies it)
async function decorateTemplate(meta) {
  const s = meta.find(x => x.title === TEMPLATE), sid = s.sheetId;
  if (s.gridProperties.columnCount >= 51) return false;
  const last = 291, cells = {}, req = [{ appendDimension: { sheetId: sid, dimension: 'COLUMNS', length: 51 - s.gridProperties.columnCount } }];
  for (let i = 0; i < 31; i++) { const st = 13 + 9 * i, h = helpers(st); h.cities.forEach((o, j) => Object.entries(o).forEach(([c, v]) => { cells[c + (st + j)] = v; })); Object.entries(h.total).forEach(([c, v]) => { cells[c + (st + 8)] = v; }); }
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 12, columnIndex: 40 }, rows: rowsOf(cells, {}, 13, last, 40, 50), fields: 'userEnteredValue' } });
  req.push({ updateDimensionProperties: { range: { sheetId: sid, dimension: 'COLUMNS', startIndex: 40, endIndex: 51 }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } });
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 3, columnIndex: 36 }, fields: 'userEnteredValue,userEnteredFormat(backgroundColor,textFormat,wrapStrategy)',
    rows: KEY.map(([t, c]) => ({ values: [{ userEnteredValue: { stringValue: t }, userEnteredFormat: { ...(c ? { backgroundColor: rgb(CLR[c]) } : {}), textFormat: { fontSize: 9, bold: !c }, wrapStrategy: 'WRAP' } }] })) } });
  const tot = 'ROW()-MOD(ROW()-13,9)+8';
  req.push(cf(sid, 'Q', last, `=AND($AO13=1,ISBLANK($Q13),INDEX($AT:$AT,${tot})=1)`, 'marketing'), cf(sid, 'AI', last, `=AND($AP13=1,ISBLANK($AI13),INDEX($AY:$AY,${tot})=1)`, 'logistics'),
    cf(sid, 'AF', last, `=AND($AQ13=1,ISBLANK($AF13),INDEX($AX:$AX,${tot})=1)`, 'pickups'));
  for (const [c, h] of [['F', 'AR'], ['L', 'AS'], ['D', 'AU'], ['J', 'AV'], ['O', 'AW']]) req.push(cf(sid, c, last, `=N($${h}13)=1`, 'none'));
  await batch(req);
  return true;
}
const sheetsMeta = () => google.sheet.raw(ID, '?fields=sheets.properties(sheetId,title,index,gridProperties)', 'GET').then(d => d.sheets.map(s => s.properties));

// A new month: empty blocks, and the forecast's targets on the 1st (the nightly fill copies them on from there)
async function newMonth(ym) {
  const rec = H.readMonth(ym, {}), [y, m] = ym.split('-').map(Number), days = H.daysOf(ym);
  rec.brandChecked = new Set();
  const wb = await google.workbook('forecast'), tab = findTab(wb.sheetNames, { year: y, month: m, kind: 'forecast' });
  if (!tab) throw new Error(`No Awon forecast tab for ${ym}`);
  const f = parseForecast(wb.read([tab])[tab]), D = rec.days[days[0]], day = v => Math.round(v / days.length);
  for (const c of H.CITIES) D[c] = { tPaid: 0, tOrg: 0 };
  let budget = 0, leads = 0;
  for (const c of f.cities) { budget += c.paid.budget + c.organic.budget + c.wa.budget; leads += c.totalLeads; if (D[c.city]) D[c.city] = { tPaid: day(c.paid.leads), tOrg: day(c.organic.leads), tWa: day(c.wa.leads) }; }
  const extra = { Y11: 'Target Spend/Day', Y12: `${Math.round(budget / days.length).toLocaleString('en-US')}$`, AE11: 'Target CPL', AE12: `${((budget + f.overhead) / leads).toFixed(1)}$` };
  return { ym, rec, before: H.totals(rec), after: H.totals(rec), fills: { targetsFrom: tab, ...extra, budget: r2(budget), leads: Math.round(leads), overhead: r2(f.overhead), day1: Object.fromEntries(Object.entries(D).filter(x => x[0] !== 'total')) }, info: [], extra };
}
async function writeMonth(M, meta) {
  const { ym } = M, sid = sheetId(ym), tpl = meta.find(x => x.title === TEMPLATE), { cells, notes, last } = buildCells(M), req = [];
  if (meta.some(x => x.sheetId === sid)) req.push({ deleteSheet: { sheetId: sid } });
  const clash = meta.find(x => x.title === title(ym) && x.sheetId !== sid);
  if (clash) req.push({ updateSheetProperties: { properties: { sheetId: clash.sheetId, title: 'OLD ' + title(ym) }, fields: 'title' } });
  const later = meta.filter(x => x.sheetId > 700202400 && x.sheetId < 700202700 && x.sheetId > sid).length;
  req.push({ duplicateSheet: { sourceSheetId: tpl.sheetId, insertSheetIndex: ym > '2026-12' ? tpl.index : tpl.index + 1 + later, newSheetId: sid, newSheetName: title(ym) } });
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 0, columnIndex: 0 }, rows: [{ values: [val(cells.A1)] }], fields: 'userEnteredValue' } });
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 1, columnIndex: 40 }, rows: [{ values: [val(cells.AO2)] }], fields: 'userEnteredValue' } });
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 3, columnIndex: 1 }, rows: rowsOf(cells, notes, 4, 12, 1, 50), fields: 'userEnteredValue,note' } });
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 12, columnIndex: 0 }, rows: rowsOf(cells, notes, 13, last, 0, 50), fields: 'userEnteredValue,note' } });
  req.push({ deleteDimension: { range: { sheetId: sid, dimension: 'ROWS', startIndex: last, endIndex: tpl.gridProperties.rowCount } } });
  await batch(req);
}

// Rewrites only the paid and organic spend this job filled from the ad accounts (days the old tab had none), in a tab that exists
async function patchSpend(M) {
  const { ym, rec } = M, sid = sheetId(ym), { cells, notes } = buildCells(M), days = H.daysOf(ym), req = [];
  for (const [k, c] of [['spend', 'F'], ['cplN', 'H'], ['brand', 'L']]) for (const d of (rec.patch || {})[k] || []) {
    const s = 13 + 9 * days.indexOf(d), j = colIdx(c);
    req.push({ updateCells: { start: { sheetId: sid, rowIndex: s - 1, columnIndex: j }, rows: rowsOf(cells, notes, s, s + 8, j, j), fields: 'userEnteredValue,note' } });
  }
  // a day read from the ad accounts is settled, also when nothing ran (e.g. Eid, 9-13 April 2024)
  for (const d of (rec.patch || {}).spend || []) req.push({ updateCells: { start: { sheetId: sid, rowIndex: 12 + 9 * days.indexOf(d) + 8, columnIndex: colIdx('AR') }, rows: [{ values: [val(0)] }], fields: 'userEnteredValue' } });
  if (!req.length) return 0;
  req.push({ updateCells: { start: { sheetId: sid, rowIndex: 1, columnIndex: 40 }, rows: [{ values: [val(cells.AO2)] }], fields: 'userEnteredValue' } });
  await batch(req);
  return req.length - 1;
}

// ---------- "Data status" ----------
const METRIC = [['Paid spend', 'AR', 'none'], ['Organic spend', 'AS', 'none'], ['Paid leads', 'AU', 'none'], ['Organic leads', 'AV', 'none'], ['WA leads', 'AW', 'none'], ['Pickups', 'AX', 'pickups'], ['WA spend', 'AT', 'marketing'], ['Weights', 'AY', 'logistics']];
const WHO = ['Claude: ad accounts', 'Claude: ad accounts', 'Claude: Odoo (from March 2026)', 'Claude: Odoo (from March 2026)', 'Claude: Odoo (from March 2026)', 'Claude: Odoo (before March 2026: logistics)', 'Marketing team', 'Logistics team'];
async function writeStatus(meta) {
  const list = [...months('2027-01', '2027-12').reverse().filter(m => meta.some(x => x.title === title(m))).map(m => ({ t: title(m), id: meta.find(x => x.title === title(m)).sheetId, name: label(m) })), { t: TEMPLATE, id: meta.find(x => x.title === TEMPLATE).sheetId, name: 'December 2026' }, ...months(FIRST, LAST).reverse().filter(m => meta.some(x => x.sheetId === sheetId(m))).map(m => ({ t: title(m), id: sheetId(m), name: label(m) }))];
  const req = [], n = list.length;
  if (meta.some(x => x.sheetId === STATUS_ID)) req.push({ deleteSheet: { sheetId: STATUS_ID } });
  req.push({ addSheet: { properties: { sheetId: STATUS_ID, title: 'Data status', index: 0, gridProperties: { rowCount: n + 8, columnCount: 10, frozenRowCount: 5, frozenColumnCount: 1 }, tabColorStyle: { rgbColor: rgb('#0B5563') } } } });
  const S = (v, f) => ({ ...val(v), userEnteredFormat: f });
  const head = { textFormat: { bold: true, foregroundColor: rgb('#FFFFFF') }, backgroundColor: rgb('#0B5563'), horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP' };
  const rows = [
    { values: [S('Data status: days still missing per month', { textFormat: { bold: true, fontSize: 14 } })] },
    { values: [S('Click a month to open it. Coloured cells in the month are the ones to fill; the colour and the count here go away as soon as they are filled. If you only have a day total, type it in that day\'s total row.', { textFormat: { fontSize: 10 }, wrapStrategy: 'OVERFLOW_CELL' })] },
    { values: [] },
    { values: [S('Month', head), ...METRIC.map(m => S(m[0], head)), S('Notes', head)] },
    { values: [S('Who adds it', { ...head, textFormat: { italic: true, fontSize: 9, foregroundColor: rgb('#FFFFFF') } }), ...WHO.map(w => S(w, { ...head, textFormat: { italic: true, fontSize: 9, foregroundColor: rgb('#FFFFFF') } })), S('', head)] },
    ...list.map(x => ({ values: [S(`=HYPERLINK("#gid=${x.id}","${x.name}")`, { textFormat: { bold: true }, verticalAlignment: 'MIDDLE' }),
      ...METRIC.map(m => S(`=SUM('${x.t}'!${m[1]}13:${m[1]}${12 + 9 * H.daysOf(ymOf(x.name)).length})`, { numberFormat: { type: 'NUMBER', pattern: '0" days";;"✓"' }, horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE' })),
      S(`=IF('${x.t}'!AO2="","",'${x.t}'!AO2)`, { wrapStrategy: 'WRAP', textFormat: { fontSize: 9 }, verticalAlignment: 'MIDDLE' })] })),
  ];
  req.push({ updateCells: { start: { sheetId: STATUS_ID, rowIndex: 0, columnIndex: 0 }, rows, fields: 'userEnteredValue,userEnteredFormat' } });
  METRIC.forEach((m, i) => req.push({ addConditionalFormatRule: { index: 0, rule: { ranges: [{ sheetId: STATUS_ID, startRowIndex: 5, endRowIndex: 5 + n, startColumnIndex: 1 + i, endColumnIndex: 2 + i }], booleanRule: { condition: { type: 'NUMBER_GREATER', values: [{ userEnteredValue: '0' }] }, format: { backgroundColor: rgb(CLR[m[2]]) } } } } }));
  for (const [a, b, px] of [[0, 1, 130], [1, 9, 105], [9, 10, 620]]) req.push({ updateDimensionProperties: { range: { sheetId: STATUS_ID, dimension: 'COLUMNS', startIndex: a, endIndex: b }, properties: { pixelSize: px }, fields: 'pixelSize' } });
  await batch(req);
}
const ymOf = name => { const [m, y] = name.split(' '); return `${y}-${String(NAMES.indexOf(m) + 1).padStart(2, '0')}`; };

// Reads the rebuilt tab back: month totals against what went in, and any formula error
async function check(M) {
  const g = await google.values.get(ID, `'${title(M.ym)}'`), bad = [], errors = [];
  for (const [c, k] of Object.entries(IN)) { if (k === 'cplN') continue; const got = H.num((g[11] || [])[colIdx(c)]) || 0, want = (M.after[k] || 0) || (M.rec.month[k] ? Object.values(M.rec.month[k]).reduce((a, b) => a + b, 0) : 0); if (Math.abs(got - want) > 1) bad.push(`${k}: tab ${r2(got)}, expected ${want}`); }
  g.forEach((row, i) => row.forEach((v, j) => { if (typeof v === 'string' && /^#(REF|NAME|VALUE|ERROR|N\/A|DIV)/.test(v) && errors.length < 5) errors.push(colName(j) + (i + 1) + v); }));
  const open = Object.fromEntries(METRIC.map(m => [m[0], g.reduce((a, row, i) => a + (i > 11 && (i - 11) % 9 === 0 ? H.num(row[colIdx(m[1])]) || 0 : 0), 0)]));
  return { ok: !bad.length && !errors.length, bad, errors, open };
}

module.exports = { newMonth, patchSpend, month, months, sheetsMeta, decorateTemplate, writeMonth, writeStatus, check, buildCells, title, sheetId, FIRST, LAST, H };
