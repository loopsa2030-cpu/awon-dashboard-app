// Reads the two Drive workbooks with a service account (env GOOGLE_SERVICE_ACCOUNT_JSON).
// The MTD, Forecast and WhatsApp report files are native Google Sheets (exported to .xlsx). Both are parsed with SheetJS, only the tabs we need.
const { GoogleAuth } = require('google-auth-library');
const XLSX = require('xlsx');

// Since 20 Oct 2026 the MTD workbook is a native Google Sheet (the old .xlsx is no longer updated).
// MTD_SHEET_ID overrides it; the old MTD_FILE_ID variable is ignored on purpose so it can't point back at the .xlsx.
const MTD_FILE_ID = process.env.MTD_SHEET_ID || '1so4WswZoP5de2INhI2MXKAy-6ZXxh6FBV4AZ8xQdPt0';
const FORECAST_FILE_ID = process.env.FORECAST_FILE_ID || '1ixZTANNh4jxGUXckOJT0exK2oAkPfV22SNoB02FVAMk';
const WA_FILE_ID = process.env.WA_FILE_ID || '16KwEToBq_DQQruotaZI6mDN1YUWLHX8szULo1IddmLc';   // Awon WA - Performance Report (native Google Sheet)
const FILES = { mtd: [MTD_FILE_ID, true], forecast: [FORECAST_FILE_ID, true], wa: [WA_FILE_ID, true] };   // [id, export as xlsx]
const TTL = 10 * 60 * 1000;
const cache = new Map();

function configured() { return !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON; }

let authClient;
async function client() {
  if (authClient) return authClient;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON.trim();
  let creds;
  try { creds = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')); }
  catch (e) { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON - paste the whole key file, from { to }.'); }
  const auth = new GoogleAuth({ credentials: creds, scopes: ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/spreadsheets.readonly'] });
  authClient = await auth.getClient();
  return authClient;
}

async function fetchBytes(fileId, exportXlsx) {
  const c = await client();
  const url = exportXlsx
    ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=application%2Fvnd.openxmlformats-officedocument.spreadsheetml.sheet`
    : `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`;
  const res = await c.request({ url, responseType: 'arraybuffer' });
  return Buffer.from(res.data);
}
async function modifiedTime(fileId) {
  const c = await client();
  const res = await c.request({ url: `https://www.googleapis.com/drive/v3/files/${fileId}?fields=modifiedTime,name&supportsAllDrives=true` });
  return res.data;
}

// Returns { sheetNames, read(tabNames) -> {name: worksheet}, modified }
async function workbook(which) {
  if (which === 'mtd') return mtdBook();
  const [id, exportXlsx] = FILES[which];
  const hit = cache.get(which);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const meta = await modifiedTime(id);
  if (hit && hit.value.modified === meta.modifiedTime) { hit.at = Date.now(); return hit.value; }
  const buf = await fetchBytes(id, exportXlsx);
  const names = XLSX.read(buf, { type: 'buffer', bookSheets: true }).SheetNames;
  const tabCache = {};
  const value = {
    modified: meta.modifiedTime, fileName: meta.name, sheetNames: names,
    read(tabs) {
      const need = tabs.filter(t => t && !tabCache[t]);
      if (need.length) {
        const wb = XLSX.read(buf, { type: 'buffer', cellDates: true, sheets: need });
        need.forEach(t => { tabCache[t] = wb.Sheets[t]; });
      }
      return Object.fromEntries(tabs.filter(Boolean).map(t => [t, tabCache[t]]));
    },
  };
  cache.set(which, { at: Date.now(), value });
  return value;
}

// The MTD workbook is read tab by tab through the Sheets API: as one .xlsx it comes close to Google's 10 MB export limit.
// Same shape as workbook(), except that tabs have to be fetched with `await load(tabs)` before read(tabs).
async function mtdBook() {
  const hit = cache.get('mtd');
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const meta = await modifiedTime(MTD_FILE_ID);
  if (hit && hit.value.modified === meta.modifiedTime) { hit.at = Date.now(); return hit.value; }
  const names = await sheet.titles(MTD_FILE_ID), tabCache = {};
  const value = {
    modified: meta.modifiedTime, fileName: meta.name, sheetNames: names,
    async load(tabs) {
      const need = [...new Set(tabs)].filter(t => t && !tabCache[t]);
      for (let i = 0; i < need.length; i += 8) {
        const part = need.slice(i, i + 8);
        const d = await sheetsCall(MTD_FILE_ID, `/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&${part.map(t => 'ranges=' + rng(`'${t.replace(/'/g, "''")}'`)).join('&')}`);
        part.forEach((t, j) => { tabCache[t] = XLSX.utils.aoa_to_sheet((d.valueRanges[j].values || [[]]).map(r => r.map(v => (v === '' ? null : v)))); });
      }
    },
    read(tabs) { return Object.fromEntries(tabs.filter(Boolean).map(t => [t, tabCache[t]])); },
  };
  cache.set('mtd', { at: Date.now(), value });
  return value;
}

async function request(url) { const c = await client(); const res = await c.request({ url }); return res.data; }

// Sheets API (read only) - used by the operations sheet. Needs the Google Sheets API enabled on the service account's project.
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
async function sheetsCall(id, path, method = 'GET', data) {
  const c = await client();
  try { const res = await c.request({ url: SHEETS + id + path, method, data }); return res.data; }
  catch (e) { const m = e.response && e.response.data && e.response.data.error && e.response.data.error.message; throw new Error('Google Sheets: ' + (m || e.message)); }
}
const rng = r => encodeURIComponent(r);
const values = {
  get: (id, range) => sheetsCall(id, `/values/${rng(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`).then(d => d.values || []),
};

// Write access, used only by the nightly Daily-sheet fill (api/fill-daily). Separate client so everything else stays read-only.
// The service account needs Editor access on the MTD sheet.
let writeClient;
async function writer() {
  if (writeClient) return writeClient;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON.trim();
  const creds = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  writeClient = await new GoogleAuth({ credentials: creds, scopes: ['https://www.googleapis.com/auth/spreadsheets'] }).getClient();
  return writeClient;
}
async function sheetsWrite(id, path, method, data) {
  const c = await writer();
  try { const res = await c.request({ url: SHEETS + id + path, method, data }); return res.data; }
  catch (e) { const m = e.response && e.response.data && e.response.data.error && e.response.data.error.message; throw new Error('Google Sheets: ' + (m || e.message)); }
}
const sheet = {
  titles: id => sheetsCall(id, '?fields=sheets.properties.title').then(d => (d.sheets || []).map(s => s.properties.title)),
  // FORMATTED_VALUE keeps dates as the team typed them (d/m/yyyy); UNFORMATTED gives numbers
  get: (id, range, render = 'UNFORMATTED_VALUE') => sheetsCall(id, `/values/${rng(range)}?valueRenderOption=${render}`).then(d => d.values || []),
  // data: [{ range: "'Tab'!F13", values: [[123.45]] }, ...]
  raw: (id, path, method, data) => sheetsWrite(id, path, method, data),   // structure and formats (lib/unify.js)
  batchUpdate: (id, data) => sheetsWrite(id, '/values:batchUpdate', 'POST', { valueInputOption: 'RAW', data }),
};

module.exports = { workbook, configured, request, values, sheet, MTD_FILE_ID, FORECAST_FILE_ID, WA_FILE_ID };
