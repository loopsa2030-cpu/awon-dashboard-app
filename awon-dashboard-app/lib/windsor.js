// Ad platform + GA4 data via the Windsor.ai API (env WINDSOR_API_KEY). Returns the same shape as ads.load(),
// so the rest of the dashboard does not care which provider is used.
// Docs: https://windsor.ai/api-documentation/  (GET https://connectors.windsor.ai/<connector>?api_key=...&fields=...)
const { cityFromText } = require('./cities');
const ads = require('./ads');

const ACC = {
  google:   { connector: 'google_ads', account: process.env.WINDSOR_GOOGLE_ACCOUNT || '505-956-3249', objective: 'advertising_channel_type', leads: 'conversions', clicks: 'clicks' },
  snapchat: { connector: 'snapchat', account: process.env.WINDSOR_SNAP_ACCOUNT || 'd73ea452-c58a-44e5-aa37-29e3205fcebe', objective: 'objective', leads: 'conversion_sign_ups', clicks: 'swipes' },
  meta:     { connector: 'facebook', account: process.env.WINDSOR_META_ACCOUNT || '1219983855612087', objective: 'campaign_objective', leads: 'actions_offsite_conversion_fb_pixel_lead', alt: 'actions_onsite_conversion_messaging_conversation_started_7d', clicks: 'inline_link_clicks' },   // website leads; click-to-WhatsApp campaigns (no pixel leads) count conversations
  tiktok:   { connector: 'tiktok', account: process.env.WINDSOR_TIKTOK_ACCOUNT || '7282306257200005121', objective: 'objective_type', leads: 'conversions', clicks: 'clicks' },
  x:        { connector: 'twitter', account: process.env.WINDSOR_X_ACCOUNT || '18ce55r65qw', objective: 'objective', leads: 'conversion_sign_ups', clicks: 'clicks' },   // X counts every click on the post here, not only link clicks
  openai:   { connector: 'openai_ads', account: process.env.WINDSOR_OPENAI_ACCOUNT || '1317', objective: null, leads: 'conversions', clicks: 'clicks' },   // ChatGPT ads; Windsor reports no objective
};
const PLATFORM_KEYS = Object.keys(ACC);
// Lead-gen vs branding, decided per AD ACCOUNT at campaign level (the platform is the account the row came from, never the
// campaign name). Branding is kept out of paid spend and CPL and shown separately.
//   Meta: OUTCOME_LEADS (and sales/conversions) plus click-to-WhatsApp campaigns named "WA Msgs"/"WA Leads" are lead-gen;
//         OUTCOME_TRAFFIC / OUTCOME_ENGAGEMENT / awareness (profile visits, video views) are branding.
//   Snapchat: AWARENESS_AND_ENGAGEMENT (and traffic / web view / video) is branding; lead, sales and web-conversion objectives are lead-gen.
//   TikTok: ENGAGEMENT / VIDEO_VIEWS / TRAFFIC / REACH is branding; everything else is lead-gen.
//   Google: everything is lead-gen. OpenAI (ChatGPT ads): everything is lead-gen.
//   X: awareness / reach / engagement / video / follower objectives are branding; website clicks and conversions are lead-gen
//      (the "Sign Ups" campaign to /landingx runs under WEBSITE_CLICKS).
function isLeadgen(name, objective, campaign) {
  const o = String(objective || '').toUpperCase().replace(/\s+/g, '_'), c = String(campaign || '');
  if (name === 'google') return true;
  if (name === 'meta') return /WA.?(MSGS|LEADS)/i.test(c) || /LEADS|LEAD_GENERATION|SALES|CONVERSIONS/.test(o);
  if (name === 'snapchat') return !/AWARENESS|ENGAGEMENT|TRAFFIC|WEB_VIEW|VIDEO|REACH/.test(o);
  if (name === 'tiktok') return !/ENGAGEMENT|VIDEO_VIEWS|TRAFFIC|REACH|AWARENESS/.test(o);
  if (name === 'x') return !/AWARENESS|REACH|ENGAGEMENT|VIDEO|FOLLOWER/.test(o);
  return true;
}
const GA4_ACCOUNT = process.env.WINDSOR_GA4_ACCOUNT || '359961543';
const FX = Number(process.env.ADS_FX_TO_USD || 1);
const r2 = v => Math.round(v * 100) / 100;

function configured() { return !!process.env.WINDSOR_API_KEY; }

async function query(connector, account, fields, from, to, filter) {
  const u = new URL('https://connectors.windsor.ai/' + connector);
  u.searchParams.set('api_key', process.env.WINDSOR_API_KEY);
  u.searchParams.set('fields', fields.join(','));
  u.searchParams.set('date_from', from);
  u.searchParams.set('date_to', to);
  u.searchParams.set('select_accounts', account);
  u.searchParams.set('refresh_since', '3d');
  u.searchParams.set('refresh_interval', '1h');
  if (filter) u.searchParams.set('filter', JSON.stringify(filter));
  const res = await fetch(u);
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`Windsor ${connector}: ${(j.error && (j.error.message || j.error.code)) || res.status}`);
  return j.data || [];
}

// Campaign rows: [date, city|'', leadgen(1/0), spend, nativeLeads, clicks, impressions]; plus a campaign-id -> name map (Snapchat ids appear in GA4)
async function platform(name, from, to) {
  const a = ACC[name];
  const raw = await query(a.connector, a.account, ['date', 'campaign', 'campaign_id', ...(a.objective ? [a.objective] : []), 'spend', a.leads, ...(a.alt ? [a.alt] : []), a.clicks, 'impressions'], from, to);
  const ids = {}, agg = new Map(), byName = new Map(), tot = new Map();
  for (const r of raw) {
    const date = String(r.date).slice(0, 10), cname = String(r.campaign || '').trim();
    if (r.campaign_id) ids[String(r.campaign_id)] = cname;
    const sp = Number(r.spend) || 0, ld = Number(r[a.leads]) || (a.alt ? Number(r[a.alt]) || 0 : 0), ck = Number(r[a.clicks]) || 0, im = Number(r.impressions) || 0;
    tot.set(date, (tot.get(date) || 0) + sp * FX);   // the account's whole spend that day, whatever the objective
    if (!sp && !ld && !ck && !im) continue;
    const city = cityFromText(cname) || '', lg = isLeadgen(name, r[a.objective], cname) ? 1 : 0;
    const nk = date + '|' + cname, y = byName.get(nk) || [date, cname, 0, 0, lg];
    y[2] += sp * FX; y[3] += ld; byName.set(nk, y);
    const k = date + '|' + city + '|' + lg;
    const x = agg.get(k) || [date, city, lg, 0, 0, 0, 0];
    x[3] += sp * FX; x[4] += ld; x[5] += ck; x[6] += im; agg.set(k, x);
  }
  return { rows: [...agg.values()].map(x => [x[0], x[1], x[2], r2(x[3]), Math.round(x[4] * 100) / 100, x[5], x[6]]), ids, cdet: [...byName.values()].map(y => [y[0], y[1], r2(y[2]), Math.round(y[3] * 100) / 100, y[4]]), tot: [...tot.entries()].map(([d, v]) => [d, r2(v)]) };
}

// Ad-level rows for matching partner names at campaign, ad set or ad level: [date, campaign, adSet, ad, spend, leads]
// (Meta uses Website leads here). Rows with no spend and no leads are dropped.
const AD_LEVEL = {
  google:   { adset: 'ad_group_name', ad: null, leads: 'conversions' },
  snapchat: { adset: 'ad_squad_name', ad: 'ad_name', leads: 'conversion_sign_ups' },
  meta:     { adset: 'adset_name', ad: 'ad_name', leads: 'actions_offsite_conversion_fb_pixel_lead' },
  tiktok:   { adset: 'ad_group_name', ad: 'ad_name', leads: 'conversions' },
  x:        { adset: 'adgroup', ad: 'ad_name', leads: 'conversion_sign_ups' },
  openai:   { adset: 'ad_group', ad: 'ad', leads: 'conversions' },
};
async function adLevel(name, from, to) {
  const a = ACC[name], l = AD_LEVEL[name];
  const raw = await query(a.connector, a.account, ['date', 'campaign', l.adset, ...(l.ad ? [l.ad] : []), 'spend', l.leads], from, to);
  const out = [];
  for (const r of raw) {
    const sp = Number(r.spend) || 0, ld = Number(r[l.leads]) || 0;
    if (!sp && !ld) continue;
    const s = v => String(v == null ? '' : v).trim();
    out.push([String(r.date).slice(0, 10), s(r.campaign), s(r[l.adset]), l.ad ? s(r[l.ad]) : '', r2(sp * FX), Math.round(ld * 100) / 100]);
  }
  return out;
}

async function gaRaw(from, to) {
  const raw = await query('googleanalytics4', GA4_ACCOUNT, ['date', 'session_default_channel_group', 'source', 'campaign', 'sessions'], from, to);
  return raw.map(r => [String(r.date).slice(0, 10), r.session_default_channel_group, r.source, r.campaign, Number(r.sessions) || 0]);
}

// Visits from X and ChatGPT ads. Their links carry no UTM tags, so GA4 files them under Direct (or t.co / chatgpt.com).
// Each has its own landing page, so untagged sessions that start there on a day the ads ran are counted as that channel's
// paid visits: [date, platform, sessions]. The dashboard takes the same number out of website organic.
const LP_PAGES = [['openai', /(^|\/)landingchatgpt\d*(\/|$)/], ['x', /(^|\/)landingx\d*(\/|$)/]];
const LP_SOURCES = /^(\(direct\)|\(not set\)|t\.co|x\.com|twitter(\.com)?|chatgpt(\.com)?|openai(\.com)?)$/i;
async function landingVisits(from, to) {
  const raw = await query('googleanalytics4', GA4_ACCOUNT, ['date', 'session_default_channel_group', 'source', 'landing_page', 'sessions'], from, to,
    [['landing_page', 'contains', 'landingchatgpt'], 'or', ['landing_page', 'contains', 'landingx']]);
  const agg = new Map();
  for (const r of raw) {
    if (/^(paid|cross-network|display)/i.test(String(r.session_default_channel_group || '')) || !LP_SOURCES.test(String(r.source || ''))) continue;
    const page = String(r.landing_page || '').toLowerCase().split('?')[0], hit = LP_PAGES.find(([, re]) => re.test(page));
    if (!hit) continue;
    const k = String(r.date).slice(0, 10) + '|' + hit[0]; agg.set(k, (agg.get(k) || 0) + (Number(r.sessions) || 0));
  }
  return [...agg.entries()].map(([k, n]) => [...k.split('|'), n]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

// opts.fromOf(platform): earlier start for a platform whose history is not saved yet; opts.lpFrom: same for landing-page visits
async function load(from, to, opts = {}) {
  const fromOf = opts.fromOf || (() => from);
  if (!configured()) return { source: 'windsor', camps: {}, platforms: {}, ga: [], errors: ['WINDSOR_API_KEY is not set.'] };
  const errors = [];
  const gaP = gaRaw(from, to).catch(e => { errors.push('GA4: ' + e.message); return []; });
  const lpP = landingVisits(opts.lpFrom || from, to).catch(e => { errors.push('Landing visits: ' + e.message); return null; });
  const entries = await Promise.all(Object.keys(ACC).map(async k => {
    try { return [k, await platform(k, fromOf(k), to)]; }
    catch (e) { errors.push(`${k}: ${e.message}`); return [k, { rows: [], ids: {} }]; }
  }));
  const adet = {};
  await Promise.all(Object.keys(ACC).map(async k => {
    try { adet[k] = await adLevel(k, fromOf(k), to); }
    catch (e) { adet[k] = null; errors.push(`${k} ad level: ${e.message}`); }
  }));
  const camps = {}, names = {}, cdet = {}, tot = {};
  for (const [k, r] of entries) { camps[k] = r.rows; cdet[k] = r.cdet || []; tot[k] = r.tot || []; Object.assign(names, r.ids); }
  const ga = ads.gaAggregate(await gaP, names);
  return { source: 'windsor', camps, cdet, adet, tot, platforms: {}, ga, lp: await lpP, errors };
}

module.exports = { load, configured, query, isLeadgen, landingVisits, PLATFORM_KEYS };
