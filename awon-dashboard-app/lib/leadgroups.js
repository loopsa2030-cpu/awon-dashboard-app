// Lead source groups (Paid / Organic / WA), shared by the dashboard dataset and the nightly Daily-sheet fill.
const odoo = require('./odoo');

// Source groups follow the Odoo favourites (ir.filters) so the team controls them in Odoo.
// Listed in priority order: the team's current favourites first, the older March ones only fill gaps.
const FAVOURITES = [
  [/^awon paid leads$/i, 'paid'],
  [/^awon retention leads$/i, 'wa'],
  [/^awon organic leads$/i, 'organic'],
  [/^awon (affil|onground)/i, 'organic'],
  [/^paid sources$/i, 'paid'],
  [/^awon retention\s+leads & sources$/i, 'wa'],
  [/^awon organic leads & sources$/i, 'organic'],
  [/affil|onground/i, 'organic'],
];
async function favouriteGroups() {
  const f = await odoo.call('ir.filters', 'search_read', [[['model_id', '=', 'crm.lead']]], { fields: ['name', 'domain'] });
  const map = {}, used = [];
  const rank = name => FAVOURITES.findIndex(([re]) => re.test(String(name).trim()));
  for (const { name, domain } of f.filter(x => rank(x.name) >= 0).sort((a, b) => rank(a.name) - rank(b.name))) {
    const hit = FAVOURITES[rank(name)];
    const m = String(domain).match(/source_id["']?\s*,\s*["']in["']\s*,\s*\[([\d,\s]*)\]/);
    if (!m) continue;
    used.push(name);
    for (const id of m[1].split(',').map(x => +x.trim()).filter(Boolean)) if (!(id in map)) map[id] = hit[1];
  }
  return { map, used };
}

// groupOf(source_id) -> { group, platform }. `unassigned` (optional Map) counts sources that fell through to the name rules.
function makeGroupOf(fav, unassigned) {
  return (src) => {
    const id = src ? src[0] : null, name = src ? src[1] : '';
    const c = odoo.classify(name);
    // 1) the paid source-ID list decides paid leads and their platform
    if (id && odoo.PAID_BY_ID[id]) return { group: 'paid', platform: odoo.PAID_BY_ID[id] === 'other' ? null : odoo.PAID_BY_ID[id] };
    // 2) sources that are never paid (plain WhatsApp, paid-whatsapp, c4c, campaign sources)
    if (id && odoo.NOT_PAID_SOURCES.includes(id)) { const g = fav.map[id] && fav.map[id] !== 'paid' ? fav.map[id] : (c.group !== 'paid' ? c.group : (/whatsapp|camp|old|loyal/i.test(name) ? 'wa' : 'organic')); return { group: g, platform: null }; }
    // 3) everything else: the team's Odoo favourite filters, then the name rules
    if (id && fav.map[id]) return { group: fav.map[id], platform: fav.map[id] === 'paid' ? c.platform : null };
    if (unassigned) unassigned.set(name || '(no source)', (unassigned.get(name || '(no source)') || 0) + 1);
    return c;
  };
}

module.exports = { favouriteGroups, makeGroupOf };
