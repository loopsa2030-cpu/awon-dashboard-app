// Reads every old month of the MTD workbook, whatever layout the team used at the time, into one shape per day and city.
// Pure functions over plain grids (arrays of rows, dates as sheet serial numbers), so they can be tested without Google.
// Used by lib/unify.js to rebuild each month in the current "Awon <Month> <Year> (Daily)" layout.
//
// Metrics: paid / org / wa leads, spend / brand / waSpend, cplN (native CPL), pickups, weight, targets tPaid / tOrg / tWa,
// pr / ugc leads (columns T and W of the layout).
const { cityKey } = require('./cities');

const CITIES = ['riyadh', 'jeddah', 'mecca', 'taif', 'madina', 'sharqia', 'asir', 'qassim'];
const METRICS = ['tPaid', 'paid', 'spend', 'cplN', 'tOrg', 'org', 'brand', 'tWa', 'wa', 'waSpend', 'pr', 'ugc', 'pickups', 'weight'];
const col = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\s*-?[\d,]+(\.\d+)?\s*$/.test(v) ? Number(v.replace(/[,\s]/g, '')) : null);
const iso = v => {
  if (typeof v === 'number' && v > 44000 && v < 60000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})\s*$/.exec(String(v ?? ''));
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

// City names of all eras. Null = not a city row of Awon (totals, C4C project rows).
function city(raw) {
  const s = String(raw ?? '').replace(/\\/g, '').replace(/\s+/g, ' ').trim();
  if (!s || /total|all cities|c4c/i.test(s)) return null;
  if (/^jeddah ?\+ ?makkah$/i.test(s)) return 'jeddah';          // one row for both in 2024 and early Feb 2026
  if (/ahsa/i.test(s) || /الاحساء|الشرقي/.test(s)) return 'sharqia';
  const k = cityKey(s.replace(/^al(\s*-\s*|\s+)/i, ''));
  if (k === 'kharj') return 'riyadh';
  if (k === 'yanbu') return 'madina';
  return CITIES.includes(k) || k === 'hail' ? k : null;
}

// Main tab(s) per month. t: tab, d: date column, c: city column; other letters are metric columns.
// A list of columns = first the total column, else the sum of the platform columns. track: tab with one total per day.
const LAYOUT = {
  '2024-05': { t: 'May 2024', spend: ['J', 'N', 'R', 'U'], paid: ['K', 'O', 'S', 'V'], brand: ['I', 'M', 'Q'], org: 'Y', x: { onGround: 'X' } },
  '2024-06': { t: 'June 2024', spend: ['I', 'M', 'Q', 'T'], paid: ['J', 'N', 'R', 'U'], brand: ['H', 'L', 'P'], org: 'X', x: { onGround: 'W' }, track: { t: 'June Daily Tracking', weight: 'R' } },
  '2024-07': { t: 'July 2024', spend: ['I', 'M', 'Q', 'T', 'W'], paid: ['J', 'N', 'R', 'U', 'X'], brand: ['H', 'L', 'P'], org: 'AA', x: { onGround: 'Z' }, track: { t: 'July Daily Tracking', y: 2024, weight: 'R' } },
  '2024-08': { t: 'August 2024', spend: ['I', 'M', 'Q', 'T', 'W'], paid: ['J', 'N', 'R', 'U', 'X'], brand: ['H', 'L', 'P'], org: 'AA', track: { t: 'Aug Daily Tracking', wa: 'R', weight: 'V' } },
  '2024-09': { t: 'Sep 2024', spend: ['I', 'M', 'Q', 'T', 'W'], paid: ['J', 'N', 'R', 'U', 'X'], brand: ['H', 'L', 'P'], org: 'AA', track: { t: 'September Daily Tracking', y: 2024, wa: 'T', weight: 'X' } },
  '2024-10': { t: ' Oct Cities Daily', exact: 1, scale: 1, spend: 'C', pickups: 'J', weight: 'K', track: { t: 'Oct Daily Tracking', wa: 'Z', ugc: 'M', pr: 'S', weight: 'AE' } },
  '2024-11': { t: 'Nov Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'Nov Daily Tracking', tWa: 'V', wa: 'W', ugc: 'M', pr: 'S', weight: 'AG' } },
  '2024-12': { t: 'DEC Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'DEC Daily Tracking', tWa: 'V', wa: 'W', ugc: 'M', pr: 'S', weight: 'AH' } },
  '2025-01': { t: 'JAN Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'Jan Daily Tracking', tWa: 'W', wa: 'X', ugc: 'M', pr: 'T', weight: 'AI' } },
  '2025-02': { t: 'FEB Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'Feb Daily Tracking', tWa: 'AA', wa: 'AB', ugc: 'Q', pr: 'X', weight: 'AM' } },
  '2025-03': { t: 'MAR 2025 Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'Mar Daily Tracking', tWa: 'AB', wa: 'AC', ugc: 'R', pr: 'Y', weight: 'AN' } },
  '2025-04': { t: 'APR Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'APR Daily Tracking', tWa: 'AC', wa: 'AD', ugc: 'S', pr: 'Z', weight: 'AO' } },
  '2025-05': { t: 'MAY Cities Daily', scale: 1, spend: 'C', pickups: 'G', weight: 'H', track: { t: 'MAY Daily Tracking', tWa: 'AC', wa: 'AD', ugc: 'S', pr: 'Z', weight: 'AS' } },
  '2025-06': { t: 'June Cities Daily', scale: 1, spend: 'C', track: { t: 'JUNE Daily Tracking', tWa: 'V', wa: 'W', ugc: 'S' } },
  '2025-07': { t: 'July Daily', d: 'B', c: 'C', tPaid: 'D', paid: 'E', spend: 'G', cplN: 'I', tOrg: 'J', org: 'K', tWa: 'M', wa: 'N', ugc: 'Q', x: { onGround: 'T' } },
  '2025-08': { t: 'August Daily', logistics: { c: 'S', weight: 'AA', pickups: 'AG' } },
  '2025-09': { t: 'September Daily' }, '2025-10': { t: 'October Daily' }, '2025-11': { t: 'November Daily' }, '2025-12': { t: 'December Daily' },
  '2026-01': { t: 'Jan 2026 Daily', drivers: 'Jan 2026' },
  '2026-02': { t: 'Awon Feb 2026 Daily', drivers: 'Feb 2026', x: { onGround: 'P', affiliate: 'S' } },
  '2026-03': { t: 'Awon Mar 2026 Daily', drivers: 'March 2026' },
  '2026-04': { t: 'Awon April 2026 Daily', drivers: 'April 2026' },
  '2026-05': { t: 'Awon May 2026 Daily', drivers: 'May 2026' },
  '2026-06': { t: 'Awon June 2026 Daily', drivers: 'June 2026' },
  '2026-07': { t: 'Awon July 2026 Daily', drivers: 'july 2026' },
  '2026-08': { t: 'Awon August 2026 Daily' }, '2026-09': { t: 'Awon September 2026 Daily' },
  '2026-10': { t: 'Awon October 2026 (Daily)' }, '2026-11': { t: 'Awon November 2026 (Daily)' },
};
// Aug 2025 - Feb 2026 share one set of columns; Mar 2026 on share another (pickups and weight are found by their titles)
const ERA1 = { tPaid: 'C', paid: 'D', spend: 'F', cplN: 'H', tOrg: 'I', org: 'J', tWa: 'L', wa: 'M', x: { onGround: 'P' } };
const ERA2 = { tPaid: 'C', paid: 'D', spend: 'F', cplN: 'H', tOrg: 'I', org: 'J', brand: 'L', tWa: 'N', wa: 'O', waSpend: 'Q' };
function layoutOf(ym) {
  const l = LAYOUT[ym]; if (!l) return null;
  if (ym >= '2025-08' && ym <= '2026-02') return { ...ERA1, ...l };
  if (ym >= '2026-03') return { ...ERA2, ...l, x: ym <= '2026-07' ? { onGround: 'T', affiliate: 'Y' } : undefined };
  return l;
}
const tabKey = s => String(s).replace(/\s+/g, ' ').trim().toLowerCase();
// Tab name in the workbook: spaces and case are ignored; tabs we renamed to "OLD ..." are found too
function tabName(titles, want, exact) {
  if (exact && titles.includes(want)) return want;
  return titles.find(t => tabKey(t) === 'old ' + tabKey(want)) || titles.find(t => t.trim() === want.trim()) || titles.find(t => tabKey(t) === tabKey(want)) || null;
}
// Tabs one month needs: [{ role, name }]
function tabsFor(ym, titles) {
  const l = layoutOf(ym); if (!l) return [];
  const out = [{ role: 'main', name: tabName(titles, l.t, l.exact) }];
  if (l.track) out.push({ role: 'track', name: l.track.t === 'July Daily Tracking' && l.track.y === 2024 ? titles.find(t => t === 'July Daily Tracking ') : l.track.t === 'September Daily Tracking' ? titles.find(t => t === 'September Daily Tracking ') : tabName(titles, l.track.t) });
  if (l.drivers) out.push({ role: 'drivers', name: tabName(titles, l.drivers) });
  const lost = out.filter(x => !x.name); if (lost.length) throw new Error(`${ym}: tab not found for ${lost.map(x => x.role).join(', ')}`);
  return out;
}

const r2 = v => Math.round(v * 100) / 100;
const pick = (row, c) => {
  if (!c) return null;
  if (!Array.isArray(c)) return num(row[col(c)]);
  const t = num(row[col(c[0])]); if (t) return t;
  const parts = c.slice(1).map(x => num(row[col(x)])).filter(v => v !== null);
  return parts.length ? r2(parts.reduce((a, b) => a + b, 0)) : t;
};
const daysOf = ym => { const [y, m] = ym.split('-').map(Number); return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`); };

// Spend the team spread evenly over some days (their week total is right, the single days are not measured)
const SPREAD = { '2025-10': [[22, 31]], '2025-11': [[2, 6], [23, 30]], '2025-12': [[12, 13], [20, 26]], '2026-01': [[1, 3], [4, 9]] };
// 28-30 June 2026: spend was pasted from 27 June and paid leads never entered. Both are taken from the ad accounts / Odoo.
const DROP_SPEND = ['2026-06-28', '2026-06-29', '2026-06-30'];

// grids: { main, track, drivers }. Returns { days: { date: { city: {metric}, total: {metric} } }, month: { metric: {city|total: v} }, notes: { date: [..] }, info: [..], extra: {} }
// `total` holds a day's total only where it is not the sum of the cities: recorded without a city split, or higher than the split.
function readMonth(ym, grids) {
  const out = { days: Object.fromEntries(daysOf(ym).map(d => [d, { total: {} }])), month: {}, notes: {}, info: [], extra: {}, cities: new Set() };
  const sum = (d, k) => { let s = 0, n = 0; for (const c of [...CITIES, 'hail']) { const v = out.days[d][c] && out.days[d][c][k]; if (v !== undefined && v !== null) { s += v; n++; } } return n ? r2(s) : null; };
  out.sum = sum;
  const l = layoutOf(ym); if (!l) return out;
  const cell = (d, c) => { const D = out.days[d]; return D[c] || (D[c] = {}); };
  const add = (d, c, k, v) => { if (v === null || v === undefined) return; const o = cell(d, c); o[k] = k === 'cplN' || o[k] === undefined ? v : r2(o[k] + v); };
  const note = (d, t) => { (out.notes[d] = out.notes[d] || []).push(t); };
  const g = grids.main;

  // pickups / weight columns by title (Mar 2026 on), only the pair on the header row next to "CAC"
  let pk = l.pickups, wt = l.weight;
  if (ym >= '2026-07') for (const row of g.slice(0, 4)) { const i = row.findIndex((v, j) => tabKey(v) === 'pickups' && tabKey(row[j + 1]) === 'cac'); if (i >= 0) { pk = i; wt = i + 3; break; } }
  const at = (row, c) => (typeof c === 'number' ? num(row[c]) : pick(row, c));

  let cur = null, blank = 0; const seen = new Set();
  const dc = col(l.d || 'A'), cc = col(l.c || 'B');
  for (const row of g) {
    if (!row) continue;
    let d = iso(row[dc]);
    // Dates typed with the wrong month (Nov 2024 tab: 5 Oct after 4 Nov ...): the next day in sequence keeps its place
    if (d && d.slice(0, 7) !== ym && seen.size && Number(d.slice(8)) === seen.size + 1) { d = `${ym}-${d.slice(8)}`; out.fixedDates = true; }
    if (d) { cur = d.slice(0, 7) === ym && !seen.has(d) ? d : null; if (cur) seen.add(d); }
    else if (/total/i.test(String(row[cc] ?? '')) || /total/i.test(String(row[dc] ?? '')) || !row[cc]) { if (/total/i.test(String(row[cc] ?? '') + String(row[dc] ?? '')) || ym === '2026-11') cur = ym === '2026-11' ? null : cur; }
    if (!cur) continue;
    const c = city(row[cc]);
    if (c) {
      const vals = Object.fromEntries(METRICS.filter(k => l[k] && k !== 'pickups' && k !== 'weight').map(k => [k, at(row, l[k])]));
      if (pk !== undefined) vals.pickups = at(row, pk);
      if (wt !== undefined) vals.weight = at(row, wt);
      for (const [k, v] of Object.entries(vals)) if (v !== null && (k !== 'cplN' || v)) add(cur, c, k, v);
      if (Object.values(vals).some(v => v)) out.cities.add(c);
      for (const [k, x] of Object.entries(l.x || {})) { const v = num(row[col(x)]); if (v) out.extra[k] = (out.extra[k] || 0) + v; }
      if (/\+/.test(String(row[cc]))) out.combined = true;
    }
    if (l.logistics) { const lc = city(row[col(l.logistics.c)]); if (lc) for (const k of ['weight', 'pickups']) { const v = num(row[col(l.logistics[k])]); if (v) add(cur, lc, k, v); } }
  }

  // Weights per driver and day (Jan - Jul 2026), used where the daily tab has none
  if (grids.drivers) {
    const h = grids.drivers[0], cols = h.map((v, j) => [iso(v), j]).filter(x => x[0] && x[0].slice(0, 7) === ym);
    const w = {};
    for (const row of grids.drivers.slice(1)) { const c = city(row[3]); if (!c) continue; for (const [d, j] of cols) { const v = num(row[j]); if (v) { w[d] = w[d] || {}; w[d][c] = r2((w[d][c] || 0) + v); } } }
    for (const [d, m] of Object.entries(w)) for (const [c, v] of Object.entries(m)) if (!(out.days[d][c] && out.days[d][c].weight)) { cell(d, c).weight = v; out.cities.add(c); }
  }


  // One total per day (Jun 2024 - Jun 2025): the team's official figure of the day
  if (grids.track) {
    const T = { tPaid: 'B', paid: 'C', spend: 'E', tOrg: 'H', org: 'I', ...l.track }; delete T.t; delete T.y;
    const day = {};
    for (const row of grids.track) { const d = iso(row[0]); if (!d || !out.days[d]) continue; const o = day[d] = day[d] || {}; for (const [k, c] of Object.entries(T)) { const v = num(row[col(c)]); if (v !== null && !o[k]) o[k] = v; } }
    for (const [d, o] of Object.entries(day)) for (const [k, v] of Object.entries(o)) {
      const s = sum(d, k);
      if (!v) { if (s === null && v === 0 && !/^t[A-Z]/.test(k)) out.days[d].total[k + '0'] = 1; continue; }
      if (k === 'spend' && l.scale && s) {
        // City figures of these months are all marketing spend (paid + branding): scaled so the day adds up to its paid spend
        const cs = CITIES.filter(c => out.days[d][c] && out.days[d][c].spend); let left = v;
        cs.forEach((c, i) => { const x = i === cs.length - 1 ? r2(left) : r2(out.days[d][c].spend * v / s); left -= x; out.days[d][c].spend = x; });
        continue;
      }
      if (k === 'weight' && s) continue;                                    // the city split is the detailed record
      if (s === null || s === 0) { for (const c of CITIES) if (out.days[d][c]) delete out.days[d][c][k]; out.days[d].total[k] = v; }
      else if (Math.abs(v - s) >= 1) out.days[d].total[k] = v;              // split incomplete (or off): the day total is the official one
    }
  }
  for (const d of DROP_SPEND) if (d.slice(0, 7) === ym) for (const c of [...CITIES, 'hail']) if (out.days[d][c]) { delete out.days[d][c].spend; delete out.days[d][c].cplN; delete out.days[d][c].paid; }
  for (const [a, b] of SPREAD[ym] || []) for (let i = a; i <= b; i++) note(`${ym}-${String(i).padStart(2, '0')}`, 'Paid spend was spread evenly over these days by the team: the period total is right, the single day is an estimate.');

  // June 2025: pickups and weights exist only as a month total per city (side panel)
  if (ym === '2025-06') {
    const m = { pickups: {}, weight: {} };
    for (const row of g.slice(0, 40)) {
      const c = city(row[col('L')]) || (/^riyad$/i.test(String(row[col('L')] ?? '').trim()) ? 'riyadh' : /^gad+a$/i.test(String(row[col('L')] ?? '').trim()) ? 'jeddah' : /^ass?er$/i.test(String(row[col('L')] ?? '').trim()) ? 'asir' : null);
      if (!c) continue;
      const w = num(row[col('S')]), p = num(row[col('M')]);
      if (w && w > 1000 && !m.weight[c]) m.weight[c] = w; else if (p && p > 100 && !m.pickups[c]) m.pickups[c] = p;
    }
    out.month = m;
  }
  out.sum = sum;
  return out;
}

// Metric totals of a parsed month (what the rebuilt tab must add up to)
function totals(rec) {
  const t = {};
  for (const k of METRICS) { let s = 0; for (const [, D] of Object.entries(rec.days)) { const v = D.total[k] !== undefined ? D.total[k] : [...CITIES, 'hail'].reduce((a, c) => a + ((D[c] && D[c][k]) || 0), 0); s += v || 0; } t[k] = r2(s); }
  return t;
}

module.exports = { CITIES, METRICS, LAYOUT, readMonth, totals, tabsFor, tabName, daysOf, iso, num, city, r2, SPREAD, DROP_SPEND };
