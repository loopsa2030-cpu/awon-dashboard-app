// Minimal Odoo JSON-RPC client (env: ODOO_URL, ODOO_DB, ODOO_LOGIN, ODOO_API_KEY).
const URL_ = (process.env.ODOO_URL || 'https://loopksa-odoo.odoo.com').replace(/\/$/, '');
let DB = process.env.ODOO_DB || null;
let uid = null;
async function db() {
  if (DB) return DB;
  try { const list = await rpc('db', 'list', []); if (Array.isArray(list) && list.length) DB = list[0]; } catch (e) { /* listing disabled */ }
  if (!DB) throw new Error('Odoo database name unknown - set ODOO_DB in Vercel (open ' + URL_ + '/web/session/get_session_info while logged in and copy the "db" value).');
  return DB;
}

function configured() { return !!(process.env.ODOO_LOGIN && process.env.ODOO_API_KEY); }

async function rpc(service, method, args) {
  const res = await fetch(`${URL_}/jsonrpc`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: Date.now() }),
  });
  const j = await res.json();
  if (j.error) throw new Error(`Odoo: ${j.error.data?.message || j.error.message}`);
  return j.result;
}
async function login() {
  if (uid) return uid;
  uid = await rpc('common', 'login', [await db(), process.env.ODOO_LOGIN, process.env.ODOO_API_KEY]);
  if (!uid) throw new Error('Odoo login failed - check ODOO_DB / ODOO_LOGIN / ODOO_API_KEY');
  return uid;
}
async function call(model, method, args, kwargs = {}) {
  const u = await login();
  return rpc('object', 'execute_kw', [await db(), u, process.env.ODOO_API_KEY, model, method, args,
    { ...kwargs, context: { tz: 'Asia/Riyadh', lang: 'en_US', ...(kwargs.context || {}) } }]);
}
async function readGroup(model, domain, fields, groupby, extra = {}) {
  return call(model, 'read_group', [domain, fields, groupby], { lazy: false, ...extra });
}

// Scope: Awon only. Cash4Clothes (C4C) is a separate project whose leads share Awon's sources (snapchat, ig, fb,
// tiktok...), so it is excluded by its tag (the `tags` field and the CRM tag "Cash4Clothes", id 3) and by source name.
const C4C_TAG_ID = 3;
const SCOPE = [
  ['tags', 'not in', ['Sutra', 'Cash4Clothes']],
  ['tag_ids', 'not in', [C4C_TAG_ID]],
  ['hubspot_source_name', 'not ilike', 'sutra'],
  ['hubspot_source_name', 'not ilike', 'cash4'],
];
// Odoo stores datetimes in UTC; KSA is UTC+3 with no DST.
function ksaRange(field, from, to) {
  const start = new Date(`${from}T00:00:00+03:00`).toISOString().replace('T', ' ').slice(0, 19);
  const endD = new Date(`${to}T00:00:00+03:00`); endD.setUTCDate(endD.getUTCDate() + 1);
  const end = endD.toISOString().replace('T', ' ').slice(0, 19);
  return [[field, '>=', start], [field, '<', end]];
}

// Source-name -> group / platform classification
// CRM paid leads by Odoo source ID (authoritative; names are only a fallback for sources not listed here).
const PAID_SOURCES = {
  google: [440, 679, 550],
  snapchat: [459, 801, 622],
  tiktok: [443, 800, 624],
  meta: [458, 802, 799, 625, 623, 4],
  x: [549, 5],            // landingx, Twitter
  openai: [768, 823],     // landingchatgpt, landingchatgpt2 (ChatGPT ads)
  other: [704, 591, 737, 717, 707, 745, 752, 756, 535, 718, 683, 798, 791, 792],   // paid, no platform
};
// Never paid: plain WhatsApp, paid-whatsapp, c4c and these campaign sources
const NOT_PAID_SOURCES = [427, 770, 769, 806, 807, 808, 809, 810, 793, 797, 803, 749, 750, 758, 767];
const PAID_BY_ID = {};
for (const [p, ids] of Object.entries(PAID_SOURCES)) for (const id of ids) PAID_BY_ID[id] = p;
function classify(src) {
  const s = String(src || '').toLowerCase();
  let platform = null;
  if (/whatsapp.?paid|paid.?whatsapp/.test(s)) return { group: 'paid', platform: 'meta' };   // Meta click-to-WhatsApp (source live from 22 Sep 2026)
  if (/tiktok.*whatsapp|whatsapp.*tiktok/.test(s)) return { group: 'paid', platform: 'tiktok' };
  if (/^(fb|ig|th|an)$/.test(s.trim())) platform = 'meta';   // Meta ads tagged by placement (utm_source fb/ig/th/an), live since 8 Nov 2026
  else if (/landinggoogle|google/.test(s)) platform = 'google';
  else if (/landingsnap|snapchat/.test(s)) platform = 'snapchat';
  else if (/landingchatgpt/.test(s)) platform = 'openai';
  else if (/landingx(?![a-z])|^twitter$/.test(s)) platform = 'x';
  else if (/landingmeta|facebook|instagram/.test(s) && !/organic/.test(s)) platform = 'meta';
  else if (/landingtiktok/.test(s) || (/tiktok/.test(s) && !/organic/.test(s) && !/whatsapp/.test(s))) platform = 'tiktok';
  let group = 'organic';
  if (/whatsapp|^wa[-_ ]|_wa$|old-customers|new-customers|new customers|loyal|reminder|retention|retarget|camp|discount.?code|^oct_old|goodshare/.test(s)) group = 'wa';   // WA broadcasts & CRM re-activation
  else if (platform || /paid|^landing/.test(s)) group = 'paid';
  return { group, platform };
}

// Organic sub-platform from the Odoo source name (keys are prefixed so they never mix with paid platforms)
function organicPlatform(src) {
  const s = String(src || '').toLowerCase();
  if (/tiktok/.test(s)) return 'o_tiktok';
  if (/snap/.test(s)) return 'o_snap';
  if (/meta|facebook|instagram|\big\b/.test(s)) return 'o_meta';
  if (/website|web-|form|^home$|newsletter|chatgpt|google|seo|blog|article/.test(s)) return 'o_web';
  return 'o_other';
}

module.exports = { PAID_SOURCES, NOT_PAID_SOURCES, PAID_BY_ID, configured, readGroup, call, SCOPE, ksaRange, classify, organicPlatform };
