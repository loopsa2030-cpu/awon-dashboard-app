// Month loader: finds each month's Daily + Forecast tab (auto-detects new monthly tabs),
// parses them and returns normalised rows.
const { findTab, parseDaily, parseForecast, parseMtdOverhead } = require('./parse');
const google = require('./google');

const FIRST_MONTH = process.env.FIRST_MONTH || '2026-02';   // "All time" floor

function monthsBetween(from, to) {
  const out = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [ty, tm] = to.slice(0, 7).split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push({ year: y, month: m }); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
const key = ({ year, month }) => `${year}-${String(month).padStart(2, '0')}`;

async function loadMonths(from, to) {
  if (!google.configured()) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not set.');
  const [mtd, fc] = await Promise.all([google.workbook('mtd'), google.workbook('forecast')]);
  const out = {};
  const notes = [];
  await mtd.load(monthsBetween(from, to).flatMap(spec => [findTab(mtd.sheetNames, { ...spec, kind: 'daily' }), key(spec) >= '2026-10' ? findTab(mtd.sheetNames, { ...spec, kind: 'mtd' }) : null]).filter(Boolean));
  for (const spec of monthsBetween(from, to)) {
    const k = key(spec);
    const dTab = findTab(mtd.sheetNames, { ...spec, kind: 'daily' });
    const fTab = findTab(fc.sheetNames, { ...spec, kind: 'forecast' });
    const mTab = findTab(mtd.sheetNames, { ...spec, kind: 'mtd' });
    const entry = { dailyTab: dTab, forecastTab: fTab, rows: [], forecast: null, overheadActual: null };
    try { if (dTab) entry.rows = parseDaily(mtd.read([dTab])[dTab]); else notes.push(`No Daily tab found for ${k}`); }
    catch (e) { notes.push(`${dTab}: ${e.message}`); }
    // Only the layout used since Oct 2026 carries the month-end overhead column; older tabs hold other numbers there.
    try { if (mTab && k >= '2026-10') entry.overheadActual = parseMtdOverhead(mtd.read([mTab])[mTab]); }
    catch (e) { notes.push(`${mTab}: ${e.message}`); }
    try { if (fTab) { entry.forecast = parseForecast(fc.read([fTab])[fTab]); if (entry.forecast.excluded && entry.forecast.excluded.length) notes.push(`${fTab}: ${entry.forecast.excluded.join(', ')} left out of the target because the tab's Total row does not count it.`); } else notes.push(`No Forecast tab found for ${k}`); }
    catch (e) { notes.push(`${fTab}: ${e.message}`); }
    out[k] = entry;
  }
  return { source: 'live', mtdModified: mtd.modified, forecastModified: fc.modified, months: out, notes };
}

module.exports = { loadMonths, monthsBetween, FIRST_MONTH };
