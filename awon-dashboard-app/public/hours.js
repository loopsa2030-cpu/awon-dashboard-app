// Marketing > Cohorts: leads by time of day (Riyadh), one row per day, for the total and per source group.
// Data: ds.odoo.hours = [[date, hour 0-23, group, leads]] for the last 21 days (built in lib/dataset.js).
(function () {
const T = {
  en: {
    title: 'Leads by time of day', sub: (n, a, b) => `Average week, Riyadh time, from the last ${n} weeks (${a} to ${b}). Hover a cell for the average leads in that hour.`, low: 'Quiet', high: 'Busy',
    wd: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'], perDay: 'Leads / day', perHour: 'leads on average', busyDay: d => `Busiest day: <b>${d}</b>`,
    total: 'Total', paid: 'Paid', organic: 'Organic', wa: 'WhatsApp', leads: 'Leads', share: '% of day',
    day: 'Day', sum: 'Total', avg: 'Average day', cum: 'Cumulative %', today: 'so far',
    peak: (h, p) => `Busiest hour: <b>${h}</b> (${p} of the day)`, half: h => `Half of the day's leads are in by <b>${h}</b>`,
    night: p => `Midnight to 6 am: <b>${p}</b>`, eve: p => `6 pm to midnight: <b>${p}</b>`,
    noData: 'Hourly lead data from Odoo appears after the next data refresh.',
  },
  ar: {
    title: 'الليدز حسب ساعة اليوم', sub: (n, a, b) => `أسبوع متوسط بتوقيت الرياض، من آخر ${n} أسابيع (${a} إلى ${b}). مرّر على الخانة لمتوسط الليدز في تلك الساعة.`, low: 'هادئ', high: 'مزدحم',
    wd: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'], perDay: 'الليدز / يوم', perHour: 'ليدز في المتوسط', busyDay: d => `أكثر يوم: <b>${d}</b>`,
    total: 'الإجمالي', paid: 'مدفوع', organic: 'عضوي', wa: 'واتساب', leads: 'الليدز', share: '% من اليوم',
    day: 'اليوم', sum: 'الإجمالي', avg: 'اليوم المتوسط', cum: 'النسبة التراكمية', today: 'حتى الآن',
    peak: (h, p) => `أكثر ساعة: <b>${h}</b> (${p} من اليوم)`, half: h => `نصف ليدز اليوم تصل قبل <b>${h}</b>`,
    night: p => `من منتصف الليل حتى 6 صباحاً: <b>${p}</b>`, eve: p => `من 6 مساءً حتى منتصف الليل: <b>${p}</b>`,
    noData: 'بيانات الليدز بالساعة من أودو تظهر بعد التحديث القادم للبيانات.',
  },
};
let lang = 'en';
const st = { g: 'total' };
const t = k => T[lang][k];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (v == null || !isFinite(v) ? '–' : new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v));
const pc = v => (v == null || !isFinite(v) ? '–' : nf(v * 100, 0) + '%');
const num = s => `<span class="num">${s}</span>`;
const hh = h => String(h).padStart(2, '0') + ':00';
const fD = iso => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
const addD = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fS = iso => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
const nowRiyadh = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

function render({ ds, to, lang: l, el }) {
  lang = l === 'ar' ? 'ar' : 'en';
  const root = document.getElementById(el); if (!root) return;
  const rows = ds && ds.odoo && ds.odoo.hours;
  if (!rows || !rows.length) { root.innerHTML = `<div class="panel lh-empty">${esc(t('noData'))}</div>`; return; }
  const today = nowRiyadh(), end = to < today ? to : addD(today, -1), start = addD(end, -27);   // last 4 full weeks, today left out (still running)
  const H = {};   // date -> [24]
  for (const [d, h, g, n] of rows) {
    if (d < start || d > end || (st.g !== 'total' && g !== st.g)) continue;
    (H[d] = H[d] || Array(24).fill(0))[h] += n;
  }
  // weekdays Sat..Fri: average leads per hour over every week in the window
  const W = Array.from({ length: 7 }, () => ({ s: Array(24).fill(0), n: 0 }));
  for (let d = start; d <= end; d = addD(d, 1)) { const w = W[(new Date(d + 'T00:00:00Z').getUTCDay() + 1) % 7]; w.n++; (H[d] || Array(24).fill(0)).forEach((v, h) => { w.s[h] += v; }); }
  const wk = W.map(w => w.s.map(v => (w.n ? v / w.n : 0)));
  const weeks = Math.round(W.reduce((a, w) => a + w.n, 0) / 7);
  const avg = Array(24).fill(0); wk.forEach(r => r.forEach((v, h) => { avg[h] += v / 7; }));
  const avgTot = avg.reduce((a, b) => a + b, 0);
  let run = 0; const cum = avg.map(v => (run += v) / (avgTot || 1));
  const peakH = avg.indexOf(Math.max(...avg)), halfH = cum.findIndex(v => v >= 0.5);
  const dayTot = wk.map(r => r.reduce((a, b) => a + b, 0)), busyD = dayTot.indexOf(Math.max(...dayTot));
  const max = Math.max(...wk.flat(), 0);
  // heat scale: pale yellow -> orange -> deep red, by average leads in that weekday-hour
  const STOPS = [[255, 247, 214], [254, 217, 118], [253, 141, 60], [227, 26, 28], [128, 0, 38]];
  const heat = a => { const x = Math.max(0, Math.min(1, a)) * (STOPS.length - 1), i = Math.min(Math.floor(x), STOPS.length - 2), f = x - i;
    return 'rgb(' + STOPS[i].map((c, j) => Math.round(c + (STOPS[i + 1][j] - c) * f)).join(',') + ')'; };
  const cell = (arr, h, lab) => `<td class="lh-c" style="background:${heat(max ? arr[h] / max : 0)}" title="${esc(lab + ' ' + hh(h))}: ${nf(arr[h], 1)} ${esc(t('perHour'))}"></td>`;
  const chip = (v, lab) => `<button class="chip" data-lh-g="${v}" aria-pressed="${st.g === v}">${esc(lab)}</button>`;
  const lbl = h => (h % 3 === 0 ? num(String(h).padStart(2, '0')) : '');
  root.innerHTML = `<div class="panel lh">
    <div class="tbl-head"><div><h3 class="ch">${esc(t('title'))}</h3><p class="muted lh-sub">${esc(t('sub')(weeks, fS(start), fS(end)))}</p></div>
      <div class="lh-chips">${['total', 'paid', 'organic', 'wa'].map(g => chip(g, t(g))).join('')}</div></div>
    <div class="lh-sum"><span>${t('peak')(hh(peakH), pc(avg[peakH] / (avgTot || 1)))}</span><span>${t('half')(hh(halfH + 1))}</span><span>${t('busyDay')(t('wd')[busyD])}</span>
      <span class="lh-leg">${esc(t('low'))}<i style="background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(heat).join(',')})"></i>${esc(t('high'))}</span></div>
    <div class="tbl-wrap"><table class="lh-t"><thead><tr><th></th>${Array.from({ length: 24 }, (_, h) => `<th>${lbl(h)}</th>`).join('')}<th>${esc(t('perDay'))}</th></tr></thead>
    <tbody>${wk.map((r, i) => `<tr><td class="lh-d">${esc(t('wd')[i])}</td>${r.map((_, h) => cell(r, h, t('wd')[i])).join('')}<td class="lh-tot">${num(nf(dayTot[i]))}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${esc(t('avg'))}</td>${avg.map((_, h) => cell(avg, h, t('avg'))).join('')}<td class="lh-tot">${num(nf(avgTot))}</td></tr></tfoot></table></div>
  </div>`;
  root.querySelectorAll('[data-lh-g]').forEach(b => b.addEventListener('click', () => { st.g = b.dataset.lhG; render({ ds, to, lang, el }); }));
}
window.AwonHours = { render };
})();
