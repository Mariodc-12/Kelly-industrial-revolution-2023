// Helpers shared by the site builder (build.mjs) and the admin API (netlify/functions).

export const slugify = (s) =>
  String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export function uniqueSlug(base, taken) {
  let s = slugify(base) || 'item', n = 2;
  const set = new Set(taken);
  while (set.has(s)) s = `${slugify(base)}-${n++}`;
  return s;
}

// Pull obvious facts (capacity, power, decks...) out of a product name.
export function deriveSpecs(name) {
  const rows = [];
  let m;
  if ((m = name.match(/(\d+(?:\.\d+)?)\s?(kg|l|litres?|liters?)\b(\s+each)?/i))) {
    rows.push(['Capacity', `${m[1]} ${/^k/i.test(m[2]) ? 'kg' : 'litres'}${m[3] ? ' per tank' : ''}`]);
  }
  if ((m = name.match(/(\d{3,5})\s?w\b/i))) rows.push(['Power', `${m[1]} W`]);
  if ((m = name.match(/(\d+)\s*deck/i))) rows.push(['Decks', m[1]]);
  if ((m = name.match(/(\d+)\s*tray/i))) rows.push(['Trays', m[1]]);
  if ((m = name.match(/(\d+)\s*burner/i))) rows.push(['Burners', m[1]]);
  if ((m = name.match(/(\d+)\s*plate/i))) rows.push(['Plates', m[1]]);
  if ((m = name.match(/(\d+)\s*nozzle/i))) rows.push(['Nozzles', m[1]]);
  if ((m = name.match(/(\d+)\s*flavours?/i))) rows.push(['Flavours', m[1]]);
  if (/\bgas\b/i.test(name)) rows.push(['Fuel', 'Gas']);
  else if (/\belectric\b/i.test(name)) rows.push(['Power source', 'Electric']);
  return rows;
}

export const STATUSES = ['published', 'draft', 'soldout'];
export const LEAD_STATUSES = ['new', 'contacted', 'quoted', 'negotiating', 'won', 'lost'];

export function cleanText(v, max = 2000) {
  return String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

// Coerce anything coming from the admin form into a safe, complete product record.
export function normalizeProduct(p, prev = {}) {
  const images = (Array.isArray(p.images) ? p.images : prev.images || [])
    .filter((i) => i && typeof i.src === 'string')
    .slice(0, 12)
    .map((i) => ({ src: cleanText(i.src, 300), sm: cleanText(i.sm || i.src, 300), kind: i.kind === 'studio' ? 'studio' : 'scene' }));
  const specs = (Array.isArray(p.specs) ? p.specs : prev.specs || [])
    .filter((r) => Array.isArray(r) && cleanText(r[0]) && cleanText(r[1]))
    .slice(0, 30)
    .map((r) => [cleanText(r[0], 80), cleanText(r[1], 200)]);
  const price = p.price === '' || p.price == null ? null : Number(p.price);
  return {
    id: prev.id || p.id,
    slug: slugify(p.slug || prev.slug || p.name),
    name: cleanText(p.name ?? prev.name, 140),
    category: cleanText(p.category ?? prev.category, 80),
    status: STATUSES.includes(p.status) ? p.status : prev.status || 'draft',
    featured: !!(p.featured ?? prev.featured),
    description: cleanText(p.description ?? prev.description, 4000),
    condition: ['', 'New', 'UK-used', 'Refurbished'].includes(p.condition) ? p.condition : prev.condition || '',
    price: Number.isFinite(price) && price > 0 ? price : null,
    specs, images,
    tags: (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).map((t) => cleanText(t, 40)).filter(Boolean).slice(0, 12),
    sku: cleanText(p.sku ?? prev.sku, 24).toUpperCase(),
    seoTitle: cleanText(p.seoTitle ?? prev.seoTitle, 90),
    seoDescription: cleanText(p.seoDescription ?? prev.seoDescription, 200),
    createdAt: prev.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeCategory(c, prev = {}) {
  return {
    slug: slugify(c.slug || prev.slug || c.name),
    name: cleanText(c.name ?? prev.name, 80),
    division: cleanText(c.division ?? prev.division, 60),
    intro: cleanText(c.intro ?? prev.intro, 300),
    blurb: cleanText(c.blurb ?? prev.blurb ?? c.intro, 300),
    about: cleanText(c.about ?? prev.about, 1200),
    uses: (Array.isArray(c.uses) ? c.uses : String(c.uses || '').split(',')).map((t) => cleanText(t, 60)).filter(Boolean).slice(0, 8),
    complements: Array.isArray(c.complements) ? c.complements.map((x) => slugify(x)).filter(Boolean) : prev.complements || [],
    cover: prev.cover ?? c.cover ?? null,
  };
}
