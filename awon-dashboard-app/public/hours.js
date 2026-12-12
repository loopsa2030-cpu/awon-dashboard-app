// Marketing > Cohorts: leads by time of day (Riyadh), one row per day, for the total and per source group.
// Data: ds.odoo.hours = [[date, hour 0-23, group, leads]] for the last 21 days (built in lib/dataset.js).
(function () {
const T = {
  en: {
    title: 'Leads by time of day', sub: n => `Riyadh time, last ${n} days. Darker = more of that day's leads came in that hour.`,
    total: 'Total', paid: 'Paid', organic: 'Organic', wa: 'WhatsApp', leads: 'Leads', share: '% of day',
    day: 'Day', sum: 'Total', avg: 'Average / day', cum: 'Cumulative %', today: 'so far',
    peak: (h, p) => `Busiest hour: <b>${h}</b> (${p} of the day)`, half: h => `Half of the day's leads are in by <b>${h}</b>`,
    night: p => `Midnight to 6 am: <b>${p}</b>`, eve: p => `6 pm to midnight: <b>${p}</b>`,
    noData: 'Hourly lead data from Odoo appears after the next data refresh.',
  },
  ar: {
    title: 'الليدز حسب ساعة اليوم', sub: n => `بتوقيت الرياض، آخر ${n} يوماً. الأغمق = نسبة أكبر من ليدز ذلك اليوم وصلت في تلك الساعة.`,
    total: 'الإجمالي', paid: 'مدفوع', organic: 'عضوي', wa: 'واتساب', leads: 'الليدز', share: '% من اليوم',
    day: 'اليوم', sum: 'الإجمالي', avg: 'المتوسط / يوم', cum: 'النسبة التراكمية', today: 'حتى الآن',
    peak: (h, p) => `أكثر ساعة: <b>${h}</b> (${p} من اليوم)`, half: h => `نصف ليدز اليوم تصل قبل <b>${h}</b>`,
    night: p => `من منتصف الليل حتى 6 صباحاً: <b>${p}</b>`, eve: p => `من 6 مساءً حتى منتصف الليل: <b>${p}</b>`,
    noData: 'بيانات الليدز بالساعة من أودو تظهر بعد التحديث القادم للبيانات.',
  },
};
let lang = 'en';
const st = { g: 'total', m: 'leads' };
const t = k => T[lang][k];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (v == null || !isFinite(v) ? '–' : new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v));
const pc = v => (v == null || !isFinite(v) ? '–' : nf(v * 100, 0) + '%');
const num = s => `<span class="num">${s}</span>`;
const hh = h => String(h).padStart(2, '0') + ':00';
const fD = iso => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
const nowRiyadh = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

function render({ ds, to, lang: l, el }) {
  lang = l === 'ar' ? 'ar' : 'en';
  const root = document.getElementById(el); if (!root) return;
  const rows = ds && ds.odoo && ds.odoo.hours;
  if (!rows || !rows.length) { root.innerHTML = `<div class="panel lh-empty">${esc(t('noData'))}</div>`; return; }
  const H = {};   // date -> [24]
  for (const [d, h, g, n] of rows) {
    if (d > to || (st.g !== 'total' && g !== st.g)) continue;
    (H[d] = H[d] || Array(24).fill(0))[h] += n;
  }
  const days = Object.keys(H).sort().reverse();
  const today = nowRiyadh();
  const full = days.filter(d => d !== today);
  // average day over full days only (today is still running)
  const avg = Array(24).fill(0); full.forEach(d => H[d].forEach((v, h) => { avg[h] += v / full.length; }));
  const avgTot = avg.reduce((a, b) => a + b, 0);
  let run = 0; const cum = avg.map(v => (run += v) / (avgTot || 1));
  const peakH = avg.indexOf(Math.max(...avg)), halfH = cum.findIndex(v => v >= 0.5);
  const part = (a, b) => avg.slice(a, b).reduce((x, y) => x + y, 0) / (avgTot || 1);
  const val = (arr, h) => { const s = arr.reduce((a, b) => a + b, 0); return st.m === 'share' ? (s ? arr[h] / s : 0) : arr[h]; };
  let max = 0; days.forEach(d => { const s = H[d].reduce((a, b) => a + b, 0); H[d].forEach(v => { const x = s ? v / s : 0; if (x > max) max = x; }); });
  const cell = (arr, h) => {
    const s = arr.reduce((a, b) => a + b, 0), share = s ? arr[h] / s : 0, a = max ? Math.min(share / max, 1) : 0;
    const v = val(arr, h), txt = st.m === 'share' ? (v ? nf(v * 100, 0) : '') : (v ? nf(v) : '');
    return `<td class="lh-c" style="background:rgba(12,163,157,${(a * 0.85).toFixed(2)});${a > 0.55 ? 'color:#fff' : ''}" title="${esc(hh(h))}: ${nf(arr[h])} (${pc(share)})">${num(txt)}</td>`;
  };
  const chip = (k, v, lab) => `<button class="chip" data-lh-${k}="${v}" aria-pressed="${st[k] === v}">${esc(lab)}</button>`;
  root.innerHTML = `<div class="panel lh">
    <div class="tbl-head"><div><h3 class="ch">${esc(t('title'))}</h3><p class="muted lh-sub">${esc(t('sub')(days.length))}</p></div>
      <div class="lh-chips">${['total', 'paid', 'organic', 'wa'].map(g => chip('g', g, t(g))).join('')}<span class="lh-sep"></span>${chip('m', 'leads', t('leads'))}${chip('m', 'share', t('share'))}</div></div>
    <div class="lh-sum"><span>${t('peak')(hh(peakH), pc(avg[peakH] / (avgTot || 1)))}</span><span>${t('half')(hh(halfH + 1))}</span><span>${t('night')(pc(part(0, 6)))}</span><span>${t('eve')(pc(part(18, 24)))}</span></div>
    <div class="tbl-wrap tall"><table class="lh-t"><thead><tr><th>${esc(t('day'))}</th>${Array.from({ length: 24 }, (_, h) => `<th>${num(String(h).padStart(2, '0'))}</th>`).join('')}<th>${esc(t('sum'))}</th></tr></thead>
    <tbody>${days.map(d => `<tr><td class="lh-d">${esc(fD(d))}${d === today ? ` <small class="muted">${esc(t('today'))}</small>` : ''}</td>${H[d].map((_, h) => cell(H[d], h)).join('')}<td class="lh-tot">${num(nf(H[d].reduce((a, b) => a + b, 0)))}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${esc(t('avg'))}</td>${avg.map(v => `<td>${num(st.m === 'share' ? nf(v / (avgTot || 1) * 100, 0) : nf(v))}</td>`).join('')}<td>${num(nf(avgTot))}</td></tr>
      <tr><td>${esc(t('cum'))}</td>${cum.map(v => `<td>${num(nf(v * 100, 0))}</td>`).join('')}<td></td></tr></tfoot></table></div>
  </div>`;
  root.querySelectorAll('[data-lh-g]').forEach(b => b.addEventListener('click', () => { st.g = b.dataset.lhG; render({ ds, to, lang, el }); }));
  root.querySelectorAll('[data-lh-m]').forEach(b => b.addEventListener('click', () => { st.m = b.dataset.lhM; render({ ds, to, lang, el }); }));
}
window.AwonHours = { render };
})();
