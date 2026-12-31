/* Awon performance calculator: pure function shared by the browser and the server.
   Input: the compact dataset from /api/dataset. Output: totals, groups, cities, platforms, series.
   Running it in the browser makes switching timeframes instant (no server round-trip). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AwonCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const GROUPS = ['paid', 'organic', 'wa'];
  const PLATS = ['snapchat', 'meta', 'google', 'tiktok', 'x', 'openai'];
  const LABELS = {
    riyadh: { en: 'Riyadh', ar: 'الرياض' }, jeddah: { en: 'Jeddah', ar: 'جدة' },
    mecca: { en: 'Makkah', ar: 'مكة' }, taif: { en: 'Taif', ar: 'الطائف' },
    madina: { en: 'Madinah', ar: 'المدينة' }, sharqia: { en: 'Eastern Province', ar: 'الشرقية' },
    asir: { en: 'Asir', ar: 'عسير' }, hail: { en: 'Hail', ar: 'حائل' },
    qassim: { en: 'Qassim', ar: 'القصيم' }, kharj: { en: 'Al Kharj', ar: 'الخرج' }, yanbu: { en: 'Yanbu', ar: 'ينبع' },
  };
  const div = (a, b) => (b ? a / b : null);
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const eachDay = (a, b) => { const o = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; };
  const dim = k => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const isFriday = iso => new Date(iso + 'T00:00:00Z').getUTCDay() === 5;
  const blank = () => ({ spend: 0, spendT: 0, leads: 0, leadsT: 0, pickups: 0, pickupsT: 0, weight: 0, weightT: 0 });
  function finish(o) {
    o.cpl = div(o.spend, o.leads); o.cplT = div(o.spendT, o.leadsT);
    o.cac = div(o.spend, o.pickups); o.cacT = div(o.spendT, o.pickupsT);
    o.cpk = div(o.spend, o.weight); o.cpkT = div(o.spendT, o.weightT);
    o.pickupRate = div(o.pickups, o.leads); o.pickupRateT = div(o.pickupsT, o.leadsT);
    o.kgPerPickup = div(o.weight, o.pickups); o.kgPerPickupT = div(o.weightT, o.pickupsT);
    return o;
  }

  // ds.months[k].rows: [date, city, paidLeads, paidSpend, orgLeads, orgSpend, waLeads, waSpend, pickups, kg]
  // ds.odoo.rows:      [date, city, group, platform|null, won(0/1), n, kg]
  // ds.ads.platforms:  { google: [[date, spend, platformLeads]], ... }
  function compute(ds, from, to) {
    const first = ds.firstMonth + '-01';
    if (from < first) from = first;
    const notes = [...(ds.notes || [])];

    const rows = [];
    const logisticsMonths = new Set();
    let lastReported = null;
    // A day only counts once its Paid columns are filled in the Daily tab: when the ad platforms spent that day but the
    // sheet still shows no Paid spend or leads, the day is left out so spend, leads and kg all cover the same days.
    const paidDay = {}, adsDay = {};
    for (const m of Object.values(ds.months)) for (const r of m.rows) paidDay[r[0]] = (paidDay[r[0]] || 0) + r[2] + r[3];
    for (const p of PLATS) for (const a of (ds.ads.platforms[p] || [])) adsDay[a[0]] = (adsDay[a[0]] || 0) + a[1];
    const unfilled = new Set();
    for (const [mk, m] of Object.entries(ds.months)) {
      if (m.rows.some(r => r[8] > 0 || r[9] > 0)) logisticsMonths.add(mk);
      if (mk < from.slice(0, 7) || mk > to.slice(0, 7)) continue;
      for (const r of m.rows) {
        if (r[0] < from || r[0] > to) continue;
        if (!paidDay[r[0]] && adsDay[r[0]] > 50) { unfilled.add(r[0]); continue; }
        rows.push(r);
        if (!lastReported || r[0] > lastReported) lastReported = r[0];
      }
    }
    const targetEnd = lastReported && lastReported < to ? lastReported : to;
    if (unfilled.size) { const u = [...unfilled].sort(); notes.push(`Paid spend and leads are not filled in the Daily tab yet for ${u.length > 3 ? u[0] + ' to ' + u[u.length - 1] : u.join(', ')}; those days are left out so spend, leads and kg cover the same days.`); }

    const oKg = {}, oWon = {}, oLog = {}, oOpen = {};
    const plat = Object.fromEntries(PLATS.map(p => [p, { crmLeads: 0, pickups: 0, weight: 0 }]));
    for (const [date, city, group, platform, won, n, kg] of ds.odoo.rows) {
      if (date < from || date > to) continue;
      const oc = oOpen[city] || (oOpen[city] = [0, 0]); oc[0] += n; if (won) oc[1] += n;   // leads created in the period, and how many reached Won
      if (won) {
        (oKg[city] = oKg[city] || { paid: 0, organic: 0, wa: 0 })[group] += kg;
        (oWon[city] = oWon[city] || { paid: 0, organic: 0, wa: 0 })[group] += n;
        const l = oLog[date + '|' + city] || (oLog[date + '|' + city] = { pickups: 0, kg: 0 });
        l.pickups += n; l.kg += kg;
      }
      if (platform && plat[platform]) {
        plat[platform].crmLeads += n;
        if (won) { plat[platform].pickups += n; plat[platform].weight += kg; }
      }
    }

    const total = blank();
    const groups = Object.fromEntries(GROUPS.map(g => [g, blank()]));
    const cities = {}, series = {};
    const cityOf = c => cities[c] || (cities[c] = { city: c, ...blank(), g: Object.fromEntries(GROUPS.map(g => [g, { leads: 0, spend: 0, leadsT: 0, spendT: 0 }])) });
    const day = d => series[d] || (series[d] = { date: d, spend: 0, leads: 0, pickups: 0, weight: 0, spendT: 0, weightT: 0, leadsT: 0, pickupsT: 0 });
    let usedOdoo = false;
    const dayCityKg = {};
    // Paid budget counts only lead-gen campaigns; branding campaigns move to Organic (national share per day).
    const adDay = {};
    let lgSum = 0, brSum = 0;
    for (const p of PLATS) for (const [d, lg, br] of (ds.ads.platforms[p] || [])) {
      if (d < from || d > to) continue;
      const a = adDay[d] || (adDay[d] = [0, 0]); a[0] += lg; a[1] += br; lgSum += lg; brSum += br;
    }
    const brShare = d => { const a = adDay[d]; return a && a[0] + a[1] > 0 ? a[1] / (a[0] + a[1]) : (lgSum + brSum > 0 ? brSum / (lgSum + brSum) : 0); };
    let brandingMoved = 0;
    for (let r of rows) {
      const [date, city] = r;
      const c = cityOf(city), s = day(date);
      const shift = 0;   // the Daily tab's Paid spend (column F) is lead-gen only; branding is already in Organic spend (column L)
      brandingMoved += shift;
      r = [...r]; r[3] -= shift; r[5] += shift;
      GROUPS.forEach((g, i) => {
        const leads = r[2 + i * 2], spend = r[3 + i * 2];
        c.g[g].leads += leads; c.g[g].spend += spend;
        groups[g].leads += leads; groups[g].spend += spend;
        c.leads += leads; c.spend += spend; s.leads += leads; s.spend += spend;
        s['sp_' + g] = (s['sp_' + g] || 0) + spend;
        s['ld_' + g] = (s['ld_' + g] || 0) + leads;
      });
      let pk = r[8], kg = r[9];
      if (!logisticsMonths.has(date.slice(0, 7))) { const l = oLog[date + '|' + city]; pk = l ? l.pickups : 0; kg = l ? l.kg : 0; usedOdoo = true; }
      c.pickups += pk; c.weight += kg; s.pickups += pk; s.weight += kg;
      (dayCityKg[date] = dayCityKg[date] || {})[city] = ((dayCityKg[date] || {})[city] || 0) + kg;
    }
    if (usedOdoo) notes.push('Pickups/kg for months without logistics columns in the Daily tab come from Odoo (Won orders).');

    let overheadT = 0;
    const opCache = {};
    const opDays = mk => opCache[mk] ?? (opCache[mk] = eachDay(mk + '-01', mk + '-' + String(dim(mk)).padStart(2, '0')).filter(d => !isFriday(d)).length);
    for (const d of eachDay(from, targetEnd)) {
      const mk = d.slice(0, 7);
      const f = ds.months[mk] && ds.months[mk].forecast;
      if (!f) continue;
      const days = f.daysInMonth || dim(mk), od = opDays(mk), s = day(d), fri = isFriday(d);
      for (const fc of f.cities) {
        const c = cityOf(fc.city);
        const oh = (fc.overhead || 0) / days;     // marketing overhead, prorated with the direct budget
        const budgetDay = GROUPS.reduce((a, g) => a + fc[g].budget, 0) / days;
        c.spendT += oh; s.spendT += oh; overheadT += oh;
        const leadsDay = GROUPS.reduce((a, g) => a + fc[g].leads, 0) / days;
        const wDay = fri ? 0 : fc.weight / od, pDay = fri ? 0 : fc.pickups / od;
        for (const g of GROUPS) {
          const sp = fc[g].budget / days + (budgetDay ? oh * (fc[g].budget / days) / budgetDay : 0);   // direct budget plus its share of overhead
          const ld = fc[g].leads / days;
          c.g[g].spendT += sp; c.g[g].leadsT += ld; groups[g].spendT += sp; groups[g].leadsT += ld;
          if (leadsDay) { groups[g].weightT += wDay * ld / leadsDay; groups[g].pickupsT += pDay * ld / leadsDay; }
          c.spendT += sp - (budgetDay ? oh * (fc[g].budget / days) / budgetDay : 0); c.leadsT += ld; s.leadsT += ld; s.spendT += sp - (budgetDay ? oh * (fc[g].budget / days) / budgetDay : 0);
        }
        c.pickupsT += pDay; c.weightT += wDay; s.weightT += wDay; s.pickupsT += pDay;
      }
    }

    // Full-month targets for every month the range touches (shown under the prorated target).
    const monthT = blank(), monthG = Object.fromEntries(GROUPS.map(g => [g, { spendT: 0, leadsT: 0 }]));
    const monthKeys = []; let monthOh = 0;
    for (let mk = from.slice(0, 7); mk <= to.slice(0, 7); mk = addDays(mk + '-28', 7).slice(0, 7)) {
      const f = ds.months[mk] && ds.months[mk].forecast;
      if (!f) continue;
      monthKeys.push(mk);
      for (const fc of f.cities) {
        monthT.spendT += fc.overhead || 0; monthOh += fc.overhead || 0; monthT.pickupsT += fc.pickups; monthT.weightT += fc.weight;
        const bud = GROUPS.reduce((a, g) => a + fc[g].budget, 0);
        for (const g of GROUPS) {
          monthT.spendT += fc[g].budget; monthT.leadsT += fc[g].leads;
          monthG[g].leadsT += fc[g].leads; monthG[g].spendT += fc[g].budget + (bud ? (fc.overhead || 0) * fc[g].budget / bud : 0);
        }
      }
    }
    const mt = { spend: monthT.spendT, leads: monthT.leadsT, pickups: monthT.pickupsT, weight: monthT.weightT };
    mt.cpl = div(mt.spend, mt.leads); mt.cac = div(mt.spend, mt.pickups); mt.cpk = div(mt.spend, mt.weight);
    mt.pickupRate = div(mt.pickups, mt.leads); mt.kgPerPickup = div(mt.weight, mt.pickups);
    mt.overhead = monthOh; mt.months = monthKeys; mt.groups = monthG;

    let estimated = false;
    for (const c of Object.values(cities)) {
      const kgS = oKg[c.city], wonS = oWon[c.city];
      const kgT = kgS ? GROUPS.reduce((a, g) => a + kgS[g], 0) : 0;
      const wonT = wonS ? GROUPS.reduce((a, g) => a + wonS[g], 0) : 0;
      for (const g of GROUPS) {
        const f = kgT ? kgS[g] / kgT : (c.leads ? c.g[g].leads / c.leads : 0);
        const fp = wonT ? wonS[g] / wonT : f;
        if (!kgT && c.weight) estimated = true;
        groups[g].weight += c.weight * f; groups[g].pickups += c.pickups * fp;
      }
    }
    if (estimated) notes.push('Some kg-by-source splits were estimated from lead share (no Odoo attribution for that city).');

    // Actual marketing overhead: the MTD tab's figure once entered at month end; until then the other costs entered in
    // Settings (tools, UGC/IGC, production, services; ds._ohSettings, per month) up to yesterday. Prorated per day, added
    // to total spend and shared across cities and groups by their direct spend, and kept visible as its own figure.
    let overheadA = 0;
    const yday = new Date(Date.now() + 3 * 3600e3 - 864e5).toISOString().slice(0, 10);
    const directC = Object.values(cities).reduce((a, x) => a + x.spend, 0);
    const directG = GROUPS.reduce((a, g) => a + groups[g].spend, 0);
    for (const d of eachDay(from, to)) {
      const mk = d.slice(0, 7), m = ds.months[mk];
      const fromMtd = m && m.overheadActual, fromSet = !fromMtd && ds._ohSettings && ds._ohSettings[mk];
      if (!fromMtd && !(fromSet > 0)) continue;
      if (!fromMtd && d > yday) continue;
      const oh = (fromMtd || fromSet) / dim(mk);
      overheadA += oh; day(d).spend += oh;
    }
    if (overheadA && directC > 0) {
      for (const c of Object.values(cities)) { const sh = overheadA * c.spend / directC; c.overhead = sh; c.spend += sh; }
      if (directG > 0) for (const g of GROUPS) groups[g].spend += overheadA * groups[g].spend / directG;
    }
    for (const c of Object.values(cities)) for (const k of Object.keys(blank())) total[k] += c[k];
    total.overhead = overheadA;
    // Open orders, as the team's Odoo filter "Open Orders by Month": scheduled pickup date in the period and status not
    // Received or Cancelled. When the period reaches today, pickups already scheduled for the rest of that month count too.
    if (ds.odoo.open) {
      const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
      const oTo = to >= today ? to.slice(0, 7) + '-' + String(dim(to.slice(0, 7))).padStart(2, '0') : to;
      for (const k of Object.keys(oOpen)) delete oOpen[k];
      for (const [d, city, n] of ds.odoo.open) if (d >= from && d <= oTo) (oOpen[city] || (oOpen[city] = [0, 0]))[0] += n;
    }
    total.open = Object.values(oOpen).reduce((x, v) => x + Math.max(0, v[0] - v[1]), 0);
    const cityList = Object.values(cities)
      .filter(c => c.spend || c.spendT || c.leads || c.weight)
      .map(c => { const o = finish({ ...c }); o.label = LABELS[c.city] || { en: c.city, ar: c.city }; o.open = oOpen[c.city] ? Math.max(0, oOpen[c.city][0] - oOpen[c.city][1]) : null; delete o.g; return o; })
      .sort((a, b) => b.spend - a.spend);

    let adsTotal = 0;
    const branding = [];
    const platforms = PLATS.map(p => {
      let spend = 0, br = 0, platformLeads = 0;
      for (const [d, lg, b, pl] of (ds.ads.platforms[p] || [])) if (d >= from && d <= to) { spend += lg; br += b; platformLeads += pl; }
      adsTotal += spend;
      if (br > 0) branding.push({ platform: p, spend: br });
      const x = plat[p];
      return { platform: p, spend, platformLeads, crmLeads: x.crmLeads, pickups: x.pickups, weight: x.weight,
        cpl: div(spend, x.crmLeads), cac: div(spend, x.pickups), cpk: div(spend, x.weight) };
    });

    // New vs returning donors by phone: new = first-ever received donation falls in the period;
    // returning = donated in the period and had donated before it. Unique people, not orders.
    const donors = { newN: 0, retN: 0 };
    if (ds.donors && ds.donors.rows && ds.donors.base) {
      const b0 = Date.parse(ds.donors.base + 'T00:00:00Z');
      const f = Math.round((Date.parse(from + 'T00:00:00Z') - b0) / 864e5), t = Math.round((Date.parse(to + 'T00:00:00Z') - b0) / 864e5);
      const seen = new Map();
      donors.newPk = donors.newKg = donors.retPk = donors.retKg = 0;
      donors.pkKnown = !ds.donors.rows.length || ds.donors.rows[0].length > 3;   // older saved data has no weight per order
      // Odoo weights run below the real (Daily tab) weights, so per calendar month the Odoo kg and pickups of each
      // group are scaled by (Daily tab total / Odoo total) for that month. New + returning then add up to the Weight
      // and Pickups cards, and the new/returning proportions come from Odoo.
      const mo = {};
      const mkOf = d => new Date(b0 + d * 864e5).toISOString().slice(0, 7);
      for (const [d, pid, fd, kg] of ds.donors.rows) if (d >= f && d <= t) {
        if (!seen.has(pid)) seen.set(pid, fd);
        const x = mo[mkOf(d)] || (mo[mkOf(d)] = { nk: 0, np: 0, rk: 0, rp: 0, sk: 0, sp: 0 });
        if (fd >= f) { x.np++; x.nk += kg || 0; } else { x.rp++; x.rk += kg || 0; }
      }
      for (const s2 of Object.values(series)) { const x = mo[s2.date.slice(0, 7)]; if (x) { x.sk += s2.weight; x.sp += s2.pickups; } }
      donors.rawNewKg = donors.rawRetKg = 0;
      for (const x of Object.values(mo)) {
        const fk = (x.nk + x.rk) > 0 && x.sk > 0 ? x.sk / (x.nk + x.rk) : 1, fp = (x.np + x.rp) > 0 && x.sp > 0 ? x.sp / (x.np + x.rp) : 1;
        donors.rawNewKg += x.nk; donors.rawRetKg += x.rk;
        donors.newKg += x.nk * fk; donors.retKg += x.rk * fk; donors.newPk += x.np * fp; donors.retPk += x.rp * fp;
      }
      donors.kgFactor = div(donors.newKg + donors.retKg, donors.rawNewKg + donors.rawRetKg);
      for (const fd of seen.values()) { if (fd >= f) donors.newN++; else donors.retN++; }
    }

    finish(total); GROUPS.forEach(g => finish(groups[g]));
    donors.nCAC = div(groups.paid.spend + groups.organic.spend, donors.newN);
    donors.rCAC = div(groups.wa.spend, donors.retN);      // WhatsApp messages spend (WA "Spent" in the Daily tab)
    donors.newShare = div(donors.newN, donors.newN + donors.retN);
    donors.newKgShare = div(donors.newKg, donors.newKg + donors.retKg);
    for (const [d, byCity] of Object.entries(dayCityKg)) {
      const s = series[d]; if (!s) continue;
      for (const [city, kg] of Object.entries(byCity)) {
        const kgS = oKg[city]; const kgT = kgS ? GROUPS.reduce((a, g) => a + kgS[g], 0) : 0;
        for (const g of GROUPS) s['kg_' + g] = (s['kg_' + g] || 0) + (kgT ? kg * kgS[g] / kgT : 0);
      }
    }
    const seriesList = Object.values(series).sort((a, b) => a.date.localeCompare(b.date));
    const tabs = {};
    for (const [k, m] of Object.entries(ds.months)) if (k >= from.slice(0, 7) && k <= to.slice(0, 7)) tabs[k] = { daily: m.dailyTab, forecast: m.forecastTab };

    return {
      range: { from, to, lastReported, targetEnd, firstAvailable: first },
      sources: { sheets: { ...ds.sources.sheets, tabs }, odoo: ds.sources.odoo, ads: ds.sources.ads },
      totals: total, monthTargets: mt, groups, cities: cityList, platforms, branding, brandingMoved, donors, overheadT, overheadA, unfilled: [...unfilled].sort(),
      reconciliation: { sheetPaidSpend: groups.paid.spend, adPlatformsSpend: adsTotal },
      series: seriesList, notes, generatedAt: ds.generatedAt,
    };
  }
  // Comparison window for a selected range [from, end] (end = last complete/reported day).
  // 'prev' = the same number of days just before; 'month' = the same calendar days one month earlier
  // (a whole month compares with the whole previous month). Returns null when off or before the data starts.
  function shiftMonth(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    t.setUTCDate(Math.min(d, dim(t.toISOString().slice(0, 7))));
    return t.toISOString().slice(0, 10);
  }
  function cmpRange(mode, from, end, first) {
    if (!mode || mode === 'off' || !from || !end || end < from) return null;
    let a, b;
    const fromMonthStart = from.slice(8) === '01' && from.slice(0, 7) === end.slice(0, 7);
    if (mode === 'prev' && fromMonthStart) {      // a month (or its first days) compares with the same days of the month before
      a = shiftMonth(from, -1); b = shiftMonth(end, -1);
      if (+end.slice(8) === dim(end.slice(0, 7))) b = b.slice(0, 8) + String(dim(b.slice(0, 7))).padStart(2, '0');
    } else if (mode === 'month') {
      a = shiftMonth(from, -1); b = shiftMonth(end, -1);
      if (+end.slice(8) === dim(end.slice(0, 7))) b = b.slice(0, 8) + String(dim(b.slice(0, 7))).padStart(2, '0');   // month end maps to month end
    } else {
      const n = eachDay(from, end).length;
      a = addDays(from, -n); b = addDays(from, -1);
    }
    if (first && b < first) return null;
    if (first && a < first) a = first;
    return { from: a, to: b };
  }
  return { compute, cmpRange };
});

/* Day labels with the weekday, shared by every tab. lang: 'en' | 'ar'. iso: YYYY-MM-DD (a KSA day).
   AwonDays.day('2026-12-14','en')  -> "Mon 14 Dec"     (text: ranges, headings, tables)
   AwonDays.chart('2026-12-14','en') -> "Mon 14/12"      (chart axes and tooltips)
   AwonDays.range(a, b, lang)       -> "Mon 1 – Sun 14 Dec" */
(function (root) {
  if (typeof window === 'undefined') return;
  const loc = l => l === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB';
  const D = iso => new Date(iso + 'T00:00:00Z');
  const wd = (iso, l) => new Intl.DateTimeFormat(loc(l), { weekday: 'short', timeZone: 'UTC' }).format(D(iso));
  const dm = (iso, l) => new Intl.DateTimeFormat(loc(l), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(D(iso)).replace('Sept', 'Sep');
  const day = (iso, l) => iso ? `${wd(iso, l)} ${dm(iso, l)}` : '';
  const chart = (iso, l) => iso ? `${wd(iso, l)} ${+iso.slice(8)}/${+iso.slice(5, 7)}` : '';
  const range = (a, b, l) => a === b ? day(a, l) : a.slice(0, 7) === b.slice(0, 7) ? `${wd(a, l)} ${+a.slice(8)} – ${day(b, l)}` : `${day(a, l)} – ${day(b, l)}`;
  root.AwonDays = { wd, day, chart, range };
})(typeof self !== 'undefined' ? self : this);
