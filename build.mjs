// Generates the storefront into /public.
//   node build.mjs
// Reads the catalogue from the admin database (GET /api/catalog on the live site)
// and falls back to data/seed.json. Netlify runs this on every deploy.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { site as siteBase } from './data/site.mjs';
import { divisions, solutions } from './data/taxonomy.mjs';
import { deriveSpecs, slugify } from './lib/shared.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'public');
const videoSet = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/videos.json'), 'utf8')));
const TODAY = new Date().toISOString().slice(0, 10);
const YEAR = new Date().getFullYear();

// ------------------------------------------------------------------ catalogue
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/seed.json'), 'utf8'));
const apiBase = (process.env.CATALOG_SOURCE || process.env.URL || '').replace(/\/$/, '');

async function loadCatalog() {
  if (apiBase && !process.env.KIR_OFFLINE) {
    try {
      const r = await fetch(apiBase + '/api/catalog', { signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.products) && j.products.length && Array.isArray(j.categories)) return { ...j, from: 'database' };
      }
    } catch (e) { console.log('Catalogue API not reachable, using seed data:', e.message); }
  }
  return { categories: seed.categories, products: seed.products, settings: {}, from: 'seed' };
}
const cat0 = await loadCatalog();
console.log('Catalogue source:', cat0.from);

// uploaded photos live in the database: copy them into the site so pages do not depend on the API
async function pullMedia(u) {
  if (!u || !u.startsWith('/api/media/')) return u;
  try {
    const r = await fetch(apiBase + u, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return u;
    const type = r.headers.get('content-type') || '';
    const ext = /png/.test(type) ? 'png' : /jpe?g/.test(type) ? 'jpg' : 'webp';
    const name = u.replace('/api/media/', '').replace(/[^a-z0-9]+/gi, '-') + '.' + ext;
    fs.mkdirSync(path.join(OUT, 'img/u'), { recursive: true });
    fs.writeFileSync(path.join(OUT, 'img/u', name), Buffer.from(await r.arrayBuffer()));
    return '/img/u/' + name;
  } catch { return u; }
}
async function localizeImages(products) {
  for (const p of products) for (const im of p.images) for (const k of ['src', 'sm']) im[k] = await pullMedia(im[k]);
}

// settings saved in the admin override data/site.mjs
const merge = (a, b) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (v === '' || v == null) continue;
    o[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a[k] || {}, v) : v;
  }
  return o;
};
const site = merge(siteBase, cat0.settings);
const ABOUT_SLOTS = [
  ['showroom-front', 'Showroom front', 'The Kelly Industrial Revolution showroom at Alaba International Market'],
  ['showroom-inside', 'Inside the showroom', 'Equipment on display inside the showroom'],
  ['testing', 'Testing a machine', 'A machine being tested before dispatch'],
  ['dispatch', 'Packed for dispatch', 'Equipment packed and ready for dispatch'],
  ['delivery', 'Delivery and installation', 'Equipment being delivered to a customer'],
  ['customer-project', 'Customer project', 'A customer kitchen or bakery equipped by Kelly Industrial Revolution'],
];
if (cat0.from === 'database') for (const [key] of ABOUT_SLOTS) { const ph = site.aboutPhotos && site.aboutPhotos[key]; if (ph) { ph.src = await pullMedia(ph.src); ph.sm = await pullMedia(ph.sm); } }

const categories = cat0.categories;
const catBy = Object.fromEntries(categories.map((c) => [c.slug, c]));
const products = cat0.products
  .filter((p) => (p.status === 'published' || p.status === 'soldout') && catBy[p.category])
  .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999) || a.name.localeCompare(b.name));
if (cat0.from === 'database') await localizeImages(products);
const inCat = (slug) => products.filter((p) => p.category === slug);
const divOf = (c) => divisions.find((d) => d.slug === c.division) || divisions[0];
const catsIn = (d) => categories.filter((c) => c.division === d.slug);
const prodBy = Object.fromEntries(products.map((p) => [p.slug, p]));
const kinds = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/photo-kinds.json'), 'utf8')); } catch { return {}; } })();

// ------------------------------------------------------------------ helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const naira = (n) => '\u20A6' + Number(n).toLocaleString('en-NG');
const abs = (p) => site.url + p;
const trim = (s, n = 158) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '\u2026');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const wa = (text) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
const fullAddress = `${site.address.line}, ${site.address.city}`;
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address.line + ' ' + site.address.city + ' Nigeria')}`;
const cUrl = (c) => `/category/${c.slug}/`;
const dUrl = (d) => `/equipment/${d.slug}/`;
const pUrl = (p) => `/product/${p.slug}/`;
const sUrl = (s) => `/solutions/${s.slug}/`;
const mainImg = (p) => p.images[0] || null;
const imgKind = (p, i = 0) => (p.images[i]?.kind === 'studio' ? 'studio' : 'scene');
const hash = (f) => crypto.createHash('md5').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 8);
const skuSeen = new Set();
const skuPrefix = (slug) => { const w = slug.split('-').filter((x) => x !== 'and'); return (w.length > 1 ? w.map((x) => x[0]).join('') : w[0].slice(0, 3)).toUpperCase().slice(0, 3); };
for (const p of products) {
  if (!p.sku) {
    const h = crypto.createHash('md5').update(String(p.id || p.slug)).digest('hex');
    for (let n = 4; ; n++) { const code = `KIR-${skuPrefix(p.category)}-${h.slice(0, n).toUpperCase()}`; if (!skuSeen.has(code)) { p.sku = code; break; } }
  }
  skuSeen.add(p.sku);
}
const unitOf = (d, n) => (d && d.slug === 'doors-and-decor' ? (n === 1 ? 'design' : 'designs') : (n === 1 ? 'machine' : 'machines'));
const cutExists = (slug) => fs.existsSync(path.join(OUT, 'img/cut', slug + '.webp'));

function write(rel, html) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
for (const d of ['product', 'category', 'equipment', 'solutions', 'shop', 'inventory', 'enquiry', 'list', 'about', 'contact']) {
  fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
}

// ------------------------------------------------------------------ catalog.js (enquiry list needs names and photos)
const catalog = {};
for (const p of products) catalog[p.slug] = { n: p.name, i: mainImg(p)?.sm || '/img/brand/logo-mark.png', c: catBy[p.category].name, u: pUrl(p) };
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'js/catalog.js'),
  `window.KIR_CFG=${JSON.stringify({ wa: site.whatsapp, site: site.url, listUrl: '/enquiry/' })};window.KIR_CATALOG=${JSON.stringify(catalog)};`);
fs.mkdirSync(path.join(OUT, 'admin'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'data/seed.json'), path.join(OUT, 'admin/seed.json'));
const V = { css: hash('css/style.css'), app: hash('js/app.js'), cat: hash('js/catalog.js') };

// ------------------------------------------------------------------ icons
const I = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  chev: '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>',
  burger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  arrow: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  camera: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15h8l3-5h14l3 5h8v22H6z"/><circle cx="24" cy="25" r="7"/></svg>',
  door: '<svg viewBox="0 0 160 220" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="20" y="10" width="120" height="200" rx="2"/><rect x="36" y="26" width="88" height="72" rx="44" ry="44"/><rect x="36" y="114" width="40" height="80"/><rect x="84" y="114" width="40" height="80"/><circle cx="118" cy="106" r="3.5"/><path d="M50 62h60M80 26v72"/></svg>',
};
const wImg = '<img src="/img/brand/whatsapp.svg" alt="" width="22" height="22">';

// ------------------------------------------------------------------ shared chrome
const storeLd = () => ({
  '@context': 'https://schema.org', '@type': 'Store', '@id': abs('/#store'), name: site.name, url: abs('/'),
  logo: abs('/img/brand/logo-mark.png'), image: abs('/img/brand/og-default.jpg'),
  description: `${site.tagline}. Commercial kitchen, bakery and industrial equipment, plus doors and home d\u00e9cor.`,
  telephone: '+' + site.phone,
  address: { '@type': 'PostalAddress', streetAddress: site.address.line, addressLocality: site.address.area, addressRegion: site.address.city, addressCountry: site.address.country },
  openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '06:00', closes: '23:00' }],
  areaServed: 'Nigeria',
  contactPoint: [{ '@type': 'ContactPoint', telephone: '+' + site.whatsapp, contactType: 'sales', availableLanguage: 'English' }],
  sameAs: Object.values(site.social).filter(Boolean),
});
const crumbLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(u) })) });
const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items.map(([n, u], i) => (i < items.length - 1 ? `<li><a href="${u}">${esc(n)}</a></li>` : `<li aria-current="page">${esc(n)}</li>`)).join('')}</ol></nav>`;

function analytics() {
  let s = '';
  if (site.googleAnalyticsId) s += `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(site.googleAnalyticsId)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(site.googleAnalyticsId)}');</script>`;
  if (site.metaPixelId) s += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${esc(site.metaPixelId)}');fbq('track','PageView');</script>`;
  return s;
}

function header(current = '') {
  const cols = divisions.map((d) => {
    const cs = catsIn(d);
    return `<div class="mega-col"><a class="mega-h" href="${dUrl(d)}">${esc(d.name)}</a><ul>${cs.map((c) => `<li><a href="${cUrl(c)}">${esc(c.name)}</a></li>`).join('')}</ul></div>`;
  }).join('');
  const feat = prodBy[site.featured?.[0]] || products[0];
  const featImg = feat && cutExists(feat.slug) ? `<img src="/img/cut/${feat.slug}.webp" alt="" width="200" height="200" loading="lazy">` : '';
  const megaEq = `<div class="mega" id="mega-eq" hidden><div class="wrap mega-grid">${cols}<div class="mega-feat">${featImg}<p>Can\u2019t find what you need? We source equipment on request.</p><a class="mega-link" href="/inventory/">Browse the full inventory ${I.arrow}</a></div></div></div>`;
  const megaSol = `<div class="mega mega-sm" id="mega-sol" hidden><div class="wrap"><ul class="mega-sol">${solutions.map((s) => `<li><a href="${sUrl(s)}"><strong>${esc(s.name)}</strong><span>${esc(trim(s.intro, 90))}</span></a></li>`).join('')}</ul></div></div>`;
  const cur = (k) => (current === k ? ' aria-current="page"' : '');
  return `<a class="skip" href="#main">Skip to content</a>
<div class="util"><div class="wrap"><span>${esc(site.announcement || site.hours)}</span><span class="util-r"><a href="tel:+${site.phone}">Call ${esc(site.phoneDisplay)}</a><a href="${wa('Hello Kelly Industrial Revolution, I have a question.')}" data-wa-track target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappDisplay)}</a></span></div></div>
<header class="hdr" id="hdr"><div class="wrap hdr-row">
  <a class="brand" href="/" aria-label="${esc(site.name)} home"><img src="/img/brand/logo.png" alt="${esc(site.name)}" width="146" height="46"></a>
  <nav id="nav" class="nav" aria-label="Main">
    <form class="nav-search" action="/shop/" role="search"><label class="sr-only" for="q-nav">Search equipment</label><input id="q-nav" type="search" name="q" placeholder="Search equipment"><button type="submit" aria-label="Search">${I.search}</button></form>
    <div class="nav-i"><button type="button" class="nav-b" aria-expanded="false" aria-controls="mega-eq">Equipment ${I.chev}</button>${megaEq}</div>
    <div class="nav-i"><button type="button" class="nav-b" aria-expanded="false" aria-controls="mega-sol">Solutions ${I.chev}</button>${megaSol}</div>
    <a class="nav-a" href="${dUrl(divisions[5])}"${cur('doors-and-decor')}>Doors and d\u00e9cor</a>
    <a class="nav-a" href="/inventory/"${cur('inventory')}>Inventory</a>
    <a class="nav-a" href="/about/"${cur('about')}>About</a>
    <a class="nav-a" href="/contact/"${cur('contact')}>Contact</a>
  </nav>
  <div class="hdr-r">
    <a class="icon-btn" href="/shop/?focus=1" aria-label="Search all equipment">${I.search}</a>
    <a class="enq" href="/enquiry/" aria-label="Enquiry list">${I.list}<span class="enq-t">Enquiry</span><span class="count" data-count data-zero="true">0</span></a>
    <a class="btn btn-light hdr-cta" href="/enquiry/">Request a quote</a>
    <button type="button" class="burger" aria-expanded="false" aria-controls="nav" aria-label="Menu">${I.burger}</button>
  </div>
</div></header>`;
}

function footer() {
  const soc = [['instagram', 'Instagram', site.social.instagram], ['facebook', 'Facebook', site.social.facebook]].filter((s) => s[2])
    .map(([f, n, u]) => `<a href="${esc(u)}" rel="noopener" target="_blank" aria-label="${n}"><img src="/img/brand/${f}.svg" alt="" width="26" height="26"></a>`).join('');
  const tiktok = site.social.tiktok ? `<a class="ft-text" href="${esc(site.social.tiktok)}" rel="noopener" target="_blank">TikTok</a>` : '';
  return `<footer class="ft"><div class="wrap ft-grid">
  <div class="ft-brand"><img src="/img/brand/logo.png" alt="${esc(site.name)}" width="146" height="46"><p>${esc(site.tagline)}. Equipment sourced from international manufacturers, with consultation, delivery and after-sales support.</p><div class="ft-soc">${soc}${tiktok}</div></div>
  <div><h4>Equipment</h4><ul>${divisions.map((d) => `<li><a href="${dUrl(d)}">${esc(d.name)}</a></li>`).join('')}<li><a href="/inventory/">Full inventory</a></li></ul></div>
  <div><h4>Solutions</h4><ul>${solutions.map((s) => `<li><a href="${sUrl(s)}">${esc(s.name)}</a></li>`).join('')}</ul></div>
  <div><h4>Visit and contact</h4><p>${esc(site.address.line)}<br>${esc(site.address.area)}, ${esc(site.address.city)}</p><p>${esc(site.hours)}</p><p><a href="tel:+${site.phone}">${esc(site.phoneDisplay)}</a><br><a href="${wa('Hello Kelly Industrial Revolution')}" data-wa-track target="_blank" rel="noopener">WhatsApp ${esc(site.whatsappDisplay)}</a></p><ul><li><a href="/about/">About us</a></li><li><a href="/contact/">Contact</a></li><li><a href="${mapsUrl}" target="_blank" rel="noopener">Directions</a></li></ul></div>
</div><div class="wrap ft-legal"><span>&copy; ${YEAR} ${esc(site.name)}. All rights reserved.</span></div></footer>
<a class="fab-wa" href="${wa('Hello Kelly Industrial Revolution, I need help choosing equipment.')}" data-wa-track target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp"><img src="/img/brand/whatsapp.svg" alt="" width="30" height="30"></a>
<a class="fab-list" href="/enquiry/" data-show="false">${I.list}<span>Enquiry list</span><span class="count" data-count data-zero="true">0</span></a>`;
}

function page({ title, desc, path: p, current = '', body, og, ogType = 'website', jsonld = [], noindex = false, bodyClass = '' }) {
  const image = og && og.startsWith('http') ? og : abs(og || '/img/brand/og-default.jpg');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${abs(p)}">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<meta name="theme-color" content="#0b2417">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="en_NG">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${abs(p)}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${image}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/img/brand/favicon-32.png">
<link rel="apple-touch-icon" href="/img/brand/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/style.css?v=${V.css}">
${jsonld.map(ld).join('\n')}
${analytics()}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${header(current)}
${body}
${footer()}
<script src="/js/catalog.js?v=${V.cat}"></script>
<script src="/js/app.js?v=${V.app}" defer></script>
</body>
</html>
`;
}

// ------------------------------------------------------------------ product cards
const waText = (p) => `Hello Kelly Industrial Revolution, I am interested in "${p.name}". Please send me a quotation and availability.\nProduct code: ${p.sku}\n${abs(pUrl(p))}`;
function chips(p) {
  const rows = (p.specs && p.specs.length ? p.specs : deriveSpecs(p.name)).slice(0, 3);
  return rows.length ? `<ul class="spec-chips">${rows.map(([k, v]) => `<li>${esc(/^\d+$/.test(v) ? `${v} ${k.toLowerCase()}` : v)}</li>`).join('')}</ul>` : '';
}
function priceLine(p) {
  if (p.status === 'soldout') return '<p class="pc-price">Currently unavailable</p>';
  return site.showPrices && p.price ? `<p class="pc-price has">${naira(p.price)}</p>` : '<p class="pc-price">Price on request</p>';
}
function card(p, { shop = false, order = 0, extra = null } = {}) {
  const c = catBy[p.category], im = mainImg(p), d = divOf(c);
  const attrs = shop ? ` data-cat="${p.category}" data-div="${d.slug}" data-name="${esc(p.name.toLowerCase())}" data-hay="${esc((p.name + ' ' + c.name + ' ' + (p.tags || []).join(' ') + ' ' + p.sku).toLowerCase())}" data-order="${order}"${extra ? extra(p) : ''}` : '';
  const img = im ? `<img src="${im.sm}" alt="" width="480" height="480" loading="lazy" decoding="async">` : '';
  return `<li${attrs}><article class="pc">
<a class="pc-img ${imgKind(p)}" href="${pUrl(p)}" tabindex="-1" aria-hidden="true">${img}${p.condition && p.condition !== 'New' ? `<span class="tag">${esc(p.condition)}</span>` : ''}</a>
<div class="pc-body"><span class="pc-cat">${esc(c.name)}</span>
<h3><a href="${pUrl(p)}">${esc(p.name)}</a></h3>${chips(p)}${priceLine(p)}
<div class="pc-act"><button type="button" class="btn btn-sm btn-line" data-add="${p.slug}">Add to enquiry</button><a class="btn btn-sm btn-ask" href="${wa(waText(p))}" data-wa-track target="_blank" rel="noopener" aria-label="Ask about ${esc(p.name)} on WhatsApp">${wImg.replace('width="22" height="22"', 'width="20" height="20"')}</a></div>
</div></article></li>`;
}
const grid = (list, opts = {}) => `<ul class="pgrid"${opts.id ? ` id="${opts.id}"` : ''}>${list.map((p, i) => card(p, { ...opts, order: i })).join('')}</ul>`;
const ctaBand = (title = 'Tell us what you need. We will send a quotation.', text = 'Free consultation and quotation. Most enquiries get a reply on WhatsApp the same day.') => `<section class="cta"><div class="wrap cta-in"><div><h2>${esc(title)}</h2><p>${esc(text)}</p></div><div class="cta-act"><a class="btn btn-light" href="/enquiry/">Request a quote</a><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I would like a quotation.')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp us</a></div></div></section>`;
const pageHead = (title, intro, items) => `<div class="phead"><div class="wrap">${items ? crumbs(items) : ''}<h1>${esc(title)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}</div></div>`;

// ------------------------------------------------------------------ HOME
{
  const feat = products.filter((p) => p.featured).slice(0, 8);
  const featured = feat.length ? feat : products.slice(0, 8);
  const lineup = (site.heroLineup || []).filter(cutExists)
    .map((s, i) => `<img class="lu lu${i + 1}" src="/img/cut/${s}.webp" alt="${esc(prodBy[s]?.name || '')}" width="500" height="500" ${i < 3 ? '' : 'loading="lazy"'}>`).join('');
  const divPanels = divisions.map((d) => {
    const cs = catsIn(d), n = cs.reduce((a, c) => a + inCat(c.slug).length, 0);
    const art = d.image && cutExists(d.image) ? `<img src="/img/cut/${d.image}.webp" alt="" width="420" height="420" loading="lazy">` : `<img src="/img/c/fancy-doors.webp" alt="" width="640" height="420" loading="lazy">`;
    return `<li class="dv${d.image ? '' : ' dv-photo'}"><div class="dv-art">${art}</div><div class="dv-body"><h3><a href="${dUrl(d)}">${esc(d.name)}</a></h3><p>${esc(d.intro)}</p><ul class="dv-cats">${cs.map((c) => `<li><a href="${cUrl(c)}">${esc(c.name)}</a></li>`).join('')}</ul><span class="dv-n">${n ? `${n} ${unitOf(d, n)}` : 'Made to order'}</span></div></li>`;
  }).join('');
  const body = `<main id="main">
<section class="hero"><div class="wrap hero-in">
  <div class="hero-text">
    <h1>Equipment for kitchens, bakeries and factories</h1>
    <p class="hero-sub">From a single oven to a full production line. Commercial kitchen, bakery and industrial equipment sourced from international manufacturers, with consultation, delivery and after-sales support.</p>
    <div class="hero-act"><a class="btn btn-light" href="/enquiry/">Request a quote</a><a class="btn btn-ghost" href="/inventory/">Browse the inventory</a></div>
  </div>
  <div class="lineup" role="group" aria-label="Selected equipment">${lineup}<span class="floor" aria-hidden="true"></span></div>
</div>
<div class="hero-rib"><ul class="wrap rib">
  <li><strong>Showroom in Alaba</strong><span>Alaba International Market, Lagos</span></li>
  <li><strong>Free consultation</strong><span>Clear quotation before you commit</span></li>
  <li><strong>Warranty and support</strong><span>Maintenance help after the sale</span></li>
  <li><strong>Delivery arranged</strong><span>To your location, fast</span></li>
</ul></div></section>

<section class="sec"><div class="wrap">
  <div class="sec-h"><h2>Equipment divisions</h2><p>Six divisions, one supplier. Choose a division or go straight to a category.</p></div>
  <ul class="dvs">${divPanels}</ul>
</div></section>

<section class="sec sec-steel"><div class="wrap">
  <div class="sec-h"><h2>Featured equipment</h2><a class="btn btn-line" href="/shop/">See all ${products.length} machines</a></div>
  ${grid(featured)}
</div></section>

<section class="sec"><div class="wrap">
  <div class="sec-h"><h2>Solutions by industry</h2><p>Not sure what you need? Start from your business and see the typical equipment setup.</p></div>
  <ul class="sols">${solutions.map((s) => `<li><a class="sol" href="${sUrl(s)}"><h3>${esc(s.name)}</h3><p>${esc(s.intro)}</p><ul>${s.groups.map(([g]) => `<li>${esc(g)}</li>`).join('')}</ul><span class="sol-go">View the setup ${I.arrow}</span></a></li>`).join('')}</ul>
</div></section>

<section class="sec sec-forge"><div class="wrap src">
  <div class="src-text"><h2>Sourced internationally. Delivered to your site.</h2><p>We import from established manufacturers and handle the supply for you, so you deal with one team from enquiry to delivery. Tell us your city, state or country in the enquiry and we confirm delivery with your quotation.</p></div>
  <ol class="src-steps">
    <li><h3>Send an enquiry</h3><p>Build a list on the site or message us on WhatsApp.</p></li>
    <li><h3>Get your quotation</h3><p>Price, availability and delivery time, with specifications on request.</p></li>
    <li><h3>We arrange delivery</h3><p>Delivery to your location, with warranty and maintenance support after.</p></li>
  </ol>
</div></section>

<section class="sec"><div class="wrap why">
  <div class="sec-h"><h2>Why customers buy from Kelly Industrial Revolution</h2></div>
  <div class="why-grid">
    <div><h3>Free consultation and quotation</h3><p>Accurate pricing and product information up front, so you can plan your budget with no surprises.</p></div>
    <div><h3>Fast delivery</h3><p>A kitchen or bakery cannot wait. We move quickly so your equipment arrives when you need it.</p></div>
    <div><h3>Quality products</h3><p>We would rather give you the right machine for your business than sell you the wrong one.</p></div>
    <div><h3>One-stop supply</h3><p>Industrial, kitchen, restaurant and bakery equipment, plus doors and d\u00e9cor, under one roof.</p></div>
    <div><h3>Choices for every budget</h3><p>Options for a small start-up and for a large operation, without compromising on quality.</p></div>
    <div><h3>End-to-end support</h3><p>Warranties and maintenance support, so your equipment keeps serving your business.</p></div>
  </div>
</div></section>

<section class="sec sec-steel"><div class="wrap int">
  <div class="int-art" aria-hidden="true"><img src="/img/c/fancy-doors.webp" alt="" width="640" height="420" loading="lazy"></div>
  <div class="int-text"><h2>Fancy doors and home d\u00e9cor</h2><p>Beyond equipment, we supply decorative and security doors and d\u00e9cor for homes, hotels, restaurants and offices. Tell us the style, size and quantity, and send a photo if you have one. We reply with options and a quotation.</p><div class="hero-act"><a class="btn" href="${dUrl(divisions[5])}">See doors and d\u00e9cor</a><a class="btn btn-line" href="/contact/">Send us your idea</a></div></div>
</div></section>
${ctaBand()}
</main>`;
  write('index.html', page({
    title: `${site.name} | Commercial kitchen, bakery and industrial equipment, Lagos`,
    desc: 'Ovens, mixers, fryers, ice cream machines, packaging and industrial machines, plus doors and home d\u00e9cor. Showroom at Alaba International Market, Lagos. Request a quotation.',
    path: '/', current: 'home', body,
    jsonld: [storeLd(), { '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: abs('/'), potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs('/shop/?q={search_term_string}') }, 'query-input': 'required name=search_term_string' } }],
  }));
}

// ------------------------------------------------------------------ SHOP
{
  const items = [['Home', '/'], ['All equipment', '/shop/']];
  const filterGroups = divisions.map((d) => {
    const cs = catsIn(d).filter((c) => inCat(c.slug).length);
    if (!cs.length) return '';
    return `<details class="fg" open><summary>${esc(d.name)}</summary>${cs.map((c) => `<label class="fck"><input type="checkbox" data-cat="${c.slug}"><span>${esc(c.name)}</span><small>${inCat(c.slug).length}</small></label>`).join('')}</details>`;
  }).join('');
  const body = `${pageHead('All equipment', `${products.length} machines across kitchen, bakery, drinks and snacks, industrial and retail. Filter by category, then add what you need to your enquiry.`, items)}
<main id="main" class="main"><div class="wrap shop">
  <aside class="filters"><details class="fmob" open><summary class="fsum">Filter and sort</summary>
    <div class="fbody"><label class="fl" for="shop-q">Search</label><input id="shop-q" type="search" placeholder="e.g. dough mixer" autocomplete="off">
    <label class="fl" for="shop-sort">Sort</label><select id="shop-sort"><option value="default">Featured order</option><option value="az">Name A to Z</option></select>
    ${filterGroups}<button type="button" class="linkbtn" id="shop-reset">Clear all filters</button></div></details></aside>
  <div class="shop-main"><p class="shop-count"><span id="shop-count" aria-live="polite">${products.length} machines</span></p>
  ${grid(products, { id: 'shop-grid', shop: true })}
  <div class="empty" id="shop-empty" hidden><h2>No machines match that search</h2><p>Try a shorter word, or tell us what you need and we will find it.</p><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I am looking for equipment I could not find on your website.')}" data-wa-track target="_blank" rel="noopener">${wImg}Ask on WhatsApp</a></div></div>
</div></main>${ctaBand()}`;
  write('shop/index.html', page({
    title: `All equipment | ${site.name}`,
    desc: `Browse ${products.length} commercial kitchen, bakery and industrial machines at ${site.name}, Alaba International Market, Lagos. Request a quotation.`,
    path: '/shop/', current: 'shop', body, jsonld: [crumbLd(items)],
  }));
}

// ------------------------------------------------------------------ INVENTORY (printable list)
{
  const items = [['Home', '/'], ['Inventory', '/inventory/']];
  const sections = divisions.map((d) => {
    const cs = catsIn(d);
    const rows = cs.map((c) => {
      const list = inCat(c.slug);
      return `<h3 class="inv-c"><a href="${cUrl(c)}">${esc(c.name)}</a> <small>${list.length ? list.length : 'Made to order'}</small></h3>` + (list.length
        ? `<table class="inv-t"><thead><tr><th scope="col">Equipment</th><th scope="col">Key facts</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${list.map((p) => `<tr><td><a href="${pUrl(p)}">${esc(p.name)}</a>${p.status === 'soldout' ? ' <em>(unavailable)</em>' : ''}${p.condition && p.condition !== 'New' ? ` <em>(${esc(p.condition)})</em>` : ''}</td><td>${esc((p.specs?.length ? p.specs : deriveSpecs(p.name)).slice(0, 3).map((r) => r[1]).join(', ')) || '\u2014'}</td><td class="inv-a"><button type="button" class="btn btn-sm btn-line" data-add="${p.slug}">Add to enquiry</button></td></tr>`).join('')}</tbody></table>`
        : `<p class="inv-empty">${esc(c.intro)} Send us what you need on <a href="${wa('Hello Kelly Industrial Revolution, I am looking for ' + c.name.toLowerCase() + '.')}" target="_blank" rel="noopener">WhatsApp</a>.</p>`);
    }).join('');
    return `<section class="inv-d"><h2><a href="${dUrl(d)}">${esc(d.name)}</a></h2>${rows}</section>`;
  }).join('');
  const body = `${pageHead('Inventory', 'Every machine we list, by division and category. Add items to your enquiry or print this page as a price-request sheet.', items)}
<main id="main" class="main"><div class="wrap"><p class="no-print"><button type="button" class="btn btn-line" data-print>Print the inventory</button></p>${sections}</div></main>${ctaBand()}`;
  write('inventory/index.html', page({
    title: `Equipment inventory | ${site.name}`,
    desc: `The full ${site.name} inventory by division: kitchen, bakery, drinks and snacks, industrial, retail, doors and d\u00e9cor.`,
    path: '/inventory/', current: 'inventory', body, jsonld: [crumbLd(items)],
  }));
}

// ------------------------------------------------------------------ DIVISIONS
for (const d of divisions) {
  const cs = catsIn(d), list = cs.flatMap((c) => inCat(c.slug));
  const items = [['Home', '/'], ['Equipment', '/shop/'], [d.name, dUrl(d)]];
  const tiles = cs.filter((c) => inCat(c.slug).length || fs.existsSync(path.join(OUT, `img/c/${c.slug}.webp`))).map((c) => {
    const n = inCat(c.slug).length, first = inCat(c.slug).find((p) => cutExists(p.slug));
    const catImg = fs.existsSync(path.join(OUT, `img/c/${c.slug}.webp`));
    const art = first ? `<img src="/img/cut/${first.slug}.webp" alt="" width="300" height="300" loading="lazy">` : (catImg ? `<img class="ct-photo" src="/img/c/${c.slug}.webp" alt="" width="640" height="420" loading="lazy">` : '');
    return `<li class="ct"><a href="${cUrl(c)}"><span class="ct-art">${art}</span><span class="ct-t">${esc(c.name)}</span><span class="ct-n">${n ? `${n} ${unitOf(d, n)}` : 'Made to order'}</span></a></li>`;
  }).join('');
  const body = `${pageHead(d.name, d.intro, items)}
<main id="main" class="main"><div class="wrap"><ul class="cts">${tiles}</ul>
${list.length ? `<h2 class="sub-h">All ${esc(d.name.toLowerCase())}</h2>${grid(list)}` : `<div class="panel made"><h2>Tell us what you are looking for</h2><p>Send the style, size, material and quantity, with a photo if you have one. We reply with options and a quotation.</p><div class="hero-act"><a class="btn" href="/contact/">Send your idea</a><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I am looking for ' + d.name.toLowerCase() + '.')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp us</a></div></div>`}
</div></main>${ctaBand()}`;
  write(`equipment/${d.slug}/index.html`, page({
    title: `${d.name} | ${site.name}`, desc: trim(`${d.intro} Supplied by ${site.name}, Alaba International Market, Lagos.`),
    path: dUrl(d), current: d.slug, body, jsonld: [crumbLd(items)],
  }));
}

const specRowsOf = (p) => (p.specs && p.specs.length ? p.specs : deriveSpecs(p.name));
function facetsFor(list) {
  const rows = list.map((p) => Object.fromEntries(specRowsOf(p)));
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return keys.map((k) => ({ key: k, id: slugify(k), n: rows.filter((r) => r[k]).length, values: [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) }))
    .filter((f) => f.n >= 3 && f.values.length >= 2 && f.values.length <= 8);
}
function catHead(c, d, items, n) {
  const img = fs.existsSync(path.join(OUT, `img/c/${c.slug}.webp`)) ? `/img/c/${c.slug}.webp` : '';
  const art = img ? `<div class="ph-img"><img src="${img}" alt="" width="640" height="420"></div>` : '';
  return `<div class="phead phead-img"><div class="wrap">${crumbs(items)}<div class="ph-grid"><div><h1>${esc(c.name)}</h1><p>${esc(c.intro)}</p><p class="ph-meta">${n ? `${n} ${unitOf(d, n)} listed` : 'Made to order'}</p></div>${art}</div></div></div>`;
}

// ------------------------------------------------------------------ CATEGORIES
for (const c of categories) {
  const list = inCat(c.slug), d = divOf(c);
  const items = [['Home', '/'], [d.name, dUrl(d)], [c.name, cUrl(c)]];
  const also = (c.complements || []).map((s) => catBy[s]).filter(Boolean);
  const facets = list.length >= 3 ? facetsFor(list) : [];
  const rowOf = (p) => Object.fromEntries(specRowsOf(p));
  const bar = list.length >= 3 ? `<div class="catbar no-print"><p class="catbar-n" id="cat-count" data-one="${unitOf(d, 1)}" data-many="${unitOf(d, 2)}" aria-live="polite">${list.length} ${unitOf(d, list.length)}</p><div class="catbar-f">${facets.map((f) => `<label>${esc(f.key)}<select data-facet="${f.id}"><option value="">Any</option>${f.values.map((v) => `<option>${esc(v)}</option>`).join('')}</select></label>`).join('')}<label>Sort<select id="cat-sort"><option value="rel">Default</option><option value="az">Name A to Z</option></select></label><button type="button" class="linkbtn" id="cat-reset" hidden>Clear filters</button></div></div>` : '';
  const catGrid = grid(list, { id: 'cat-grid', shop: true, extra: (p) => facets.map((f) => rowOf(p)[f.key] ? ` data-f-${f.id}="${esc(rowOf(p)[f.key])}"` : '').join('') });
  const body = `${catHead(c, d, items, list.length)}
<main id="main" class="main"><div class="wrap">
  ${bar}
  ${list.length ? catGrid + '<p class="empty-note" id="cat-empty" hidden>No machines match those filters.</p>' : `<div class="panel made"><h2>Tell us what you are looking for</h2><p>${esc(c.about)}</p><div class="hero-act"><a class="btn" href="/contact/">Send your idea</a><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I am looking for ' + c.name.toLowerCase() + '.')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp us</a></div></div>`}
  ${list.length ? `<div class="about-cat"><div><h2>About ${esc(c.name.toLowerCase())}</h2><p>${esc(c.about)}</p></div>${c.uses?.length ? `<div><h3>Commonly used by</h3><ul class="tags">${c.uses.map((u) => `<li>${esc(u)}</li>`).join('')}</ul></div>` : ''}</div>` : ''}
  ${also.length ? `<h2 class="sub-h">Also consider</h2><ul class="alsos">${also.map((o) => `<li><a href="${cUrl(o)}"><strong>${esc(o.name)}</strong><span>${esc(trim(o.intro, 80))}</span></a></li>`).join('')}</ul>` : ''}
</div></main>${ctaBand()}`;
  const first = list[0], im = first && mainImg(first);
  write(`category/${c.slug}/index.html`, page({
    title: `${c.name} for sale in Lagos | ${site.name}`,
    desc: trim(`${c.intro} ${list.length ? `${list.length} ${list.length === 1 ? 'model' : 'models'} at` : 'Available from'} ${site.name}, Alaba International Market, Lagos.`),
    path: cUrl(c), current: c.division, body, og: im ? (first.slug && fs.existsSync(path.join(OUT, `img/p/${first.slug}-og.jpg`)) ? `/img/p/${first.slug}-og.jpg` : im.src) : null,
    jsonld: [crumbLd(items), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: c.name, url: abs(cUrl(c)), description: c.intro, mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(pUrl(p)), name: p.name })) } }],
  }));
}

// ------------------------------------------------------------------ SOLUTIONS
for (const s of solutions) {
  const items = [['Home', '/'], ['Solutions', sUrl(s)]];
  const blocks = s.groups.map(([g, slugs]) => {
    const inner = slugs.map((slug) => catBy[slug]).filter(Boolean).map((c) => {
      const list = inCat(c.slug).slice(0, 4);
      return list.length ? `<div class="sol-cat"><h3><a href="${cUrl(c)}">${esc(c.name)}</a></h3><p>${esc(c.blurb || c.intro)}</p>${grid(list)}</div>` : '';
    }).join('');
    return inner ? `<section class="sol-g"><h2>${esc(g)}</h2>${inner}</section>` : '';
  }).join('');
  const body = `${pageHead(`Equipment for ${s.name.toLowerCase()}`, s.intro, items)}
<main id="main" class="main"><div class="wrap">${blocks}
<div class="panel made"><h2>Need the whole setup quoted?</h2><p>Tell us your space, budget and daily volume. We put together a full equipment list and one quotation.</p><div class="hero-act"><a class="btn" href="/enquiry/?setup=${s.slug}">Request a full setup quote</a><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I would like a full equipment setup quote for ' + s.name.toLowerCase() + '.')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp us</a></div></div>
</div></main>`;
  write(`solutions/${s.slug}/index.html`, page({
    title: `Equipment for ${s.name.toLowerCase()} | ${site.name}`, desc: trim(`${s.intro} Supplied by ${site.name}, Lagos.`),
    path: sUrl(s), body, jsonld: [crumbLd(items)],
  }));
}

// ------------------------------------------------------------------ PRODUCTS
const delivery = [
  ['Free consultation and quotation', 'Tell us your business and volume. We recommend the right size and send a clear quotation.'],
  ['Delivery to your location', 'We arrange delivery and confirm the time with your quotation.'],
  ['Warranty and maintenance support', 'After-sales support to keep the machine working for your business.'],
];
for (const p of products) {
  const c = catBy[p.category], d = divOf(c), im = p.images;
  const items = [['Home', '/'], [d.name, dUrl(d)], [c.name, cUrl(c)], [p.name, pUrl(p)]];
  const same = inCat(p.category).filter((r) => r.slug !== p.slug).slice(0, 4);
  const usedIn = solutions.filter((s) => s.groups.some(([, slugs]) => slugs.includes(p.category)));
  const faq = [
    ['How do I get the price?', 'Add the machine to your enquiry or message us on WhatsApp. We reply with the price and availability.'],
    ['Can I see the machine before I buy?', `Yes. Visit the showroom at ${site.address.line}, ${site.address.area}. ${site.hours}. Message us first so we can confirm this model is on the floor.`],
    ['What voltage, size and weight does it have?', 'We send the exact voltage, dimensions and weight with your quotation. Tell us your power supply and available space so we match the right model.'],
    ['Do you deliver outside Lagos?', 'Tell us your delivery location in the enquiry. We confirm the delivery arrangements and cost in your quotation.'],
    ['Is there a warranty?', 'We offer warranty and maintenance support. The terms for this machine are confirmed in your quotation.'],
  ];
  const comp = [];
  for (const s of c.complements || []) { const f = inCat(s)[0]; if (f && comp.length < 4) comp.push(f); }
  const specRows = (p.specs && p.specs.length ? p.specs : deriveSpecs(p.name));
  const table = [['Product code', p.sku], ...specRows, ...(p.condition ? [['Condition', p.condition]] : []), ['Availability', p.status === 'soldout' ? 'Currently unavailable. Ask about alternatives.' : 'Confirm with your quotation'],
    ['Voltage, size and weight', 'Sent with your quotation'], ['After-sales', 'Warranty and maintenance support']];
  const thumbs = im.length > 1 ? `<ul class="thumbs">${im.map((x, i) => `<li><a href="${x.src}" data-thumb data-kind="${x.kind}" aria-current="${i === 0}"><img src="${x.sm}" alt="Photo ${i + 1} of ${esc(p.name)}" width="72" height="72"></a></li>`).join('')}</ul>` : '';
  const priceBlock = site.showPrices && p.price && p.status !== 'soldout'
    ? `<p class="pp-price">${naira(p.price)}<small>Confirm the current price on WhatsApp before you pay.</small></p>` : '';
  const body = `${pageHead('', '', items).replace('<h1></h1>', '')}
<main id="main" class="main"><div class="wrap">
<div class="pp">
  <div class="pp-gal"><div class="pp-main ${im[0]?.kind === 'studio' ? 'studio' : 'scene'}" id="main-wrap">${im[0] ? `<img id="main-photo" src="${im[0].src}" alt="${esc(p.name)}" width="900" height="900" fetchpriority="high">` : ''}</div>${thumbs}</div>
  <div class="pp-info">
    <p class="pp-tags"><a href="${dUrl(d)}">${esc(d.name)}</a><a href="${cUrl(c)}">${esc(c.name)}</a>${p.condition && p.condition !== 'New' ? `<span class="tag-in">${esc(p.condition)}</span>` : ''}</p>
    <h1>${esc(p.name)}</h1>
    <p class="pp-sku">Product code ${esc(p.sku)}</p>
    <p class="pp-desc">${esc(p.description || c.blurb)}</p>
    ${priceBlock}
    <div class="pp-box">
      ${p.status === 'soldout' ? '<p class="pp-out">This model is currently unavailable. Message us and we will suggest an alternative.</p>' : ''}
      <div class="pp-row"><div class="qty" role="group" aria-label="Quantity"><button type="button" data-step="-1" aria-label="Decrease quantity">&minus;</button><input id="qty" type="number" min="1" max="99" value="1" inputmode="numeric" aria-label="Quantity"><button type="button" data-step="1" aria-label="Increase quantity">+</button></div>
      <button type="button" class="btn pp-add" data-add="${p.slug}" data-use-qty>Add to enquiry</button></div>
      <a class="btn btn-wa btn-block" href="${wa(waText(p))}" data-wa-track target="_blank" rel="noopener">${wImg}Negotiate price on WhatsApp</a>
      <p class="pp-note">Free quotation. No payment is taken on this website.</p>
    </div>
    <ul class="pp-trust">${delivery.map(([t]) => `<li>${esc(t)}</li>`).join('')}</ul>
  </div>
</div>
<div class="pp-sections">
  ${videoSet.has(p.slug) && fs.existsSync(path.join(OUT, `vid/${p.slug}.mp4`)) ? `<section class="pp-video"><h2>See it working</h2><video controls playsinline preload="none" ${im[0] ? `poster="${im[0].src}"` : ''} aria-label="${esc(p.name)} video"><source src="/vid/${p.slug}.mp4" type="video/mp4"></video></section>` : ''}
  <section><h2>Specifications</h2><table class="spec-t"><tbody>${table.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></section>
  <section><h2>About this equipment</h2><p>${esc(c.about || c.blurb)}</p>${c.uses?.length ? `<h3>Commonly used by</h3><ul class="tags">${c.uses.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}<p>Need the exact dimensions, voltage or a different capacity? <a href="${wa(waText(p))}" target="_blank" rel="noopener">Ask us on WhatsApp</a> and we reply with details and a quotation.</p></section>
</div>
<div class="pp-more">
  ${usedIn.length ? `<section><h2>Used in</h2><ul class="tags">${usedIn.map((s) => `<li><a href="${sUrl(s)}">${esc(s.name)}</a></li>`).join('')}</ul></section>` : ''}
  <section><h2>Delivery and installation</h2><p>We arrange delivery to your location and confirm the cost and timing in your quotation. Ask about installation and a demonstration when you enquire, and we tell you what is available for this machine. Warranty and maintenance support continue after the sale.</p></section>
  <section class="pp-faq"><h2>Common questions</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
</div>
${comp.length ? `<h2 class="sub-h">Complete the setup</h2>${grid(comp)}` : ''}
${same.length ? `<h2 class="sub-h">More ${esc(c.name.toLowerCase())}</h2>${grid(same)}` : ''}
</div></main>${ctaBand()}`;
  const ogImg = fs.existsSync(path.join(OUT, `img/p/${p.slug}-og.jpg`)) ? `/img/p/${p.slug}-og.jpg` : (im[0]?.src || null);
  const offer = site.showPrices && p.price && p.status !== 'soldout'
    ? { offers: { '@type': 'Offer', priceCurrency: 'NGN', price: p.price, url: abs(pUrl(p)), itemCondition: p.condition === 'UK-used' ? 'https://schema.org/UsedCondition' : 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: site.name } } } : {};
  write(`product/${p.slug}/index.html`, page({
    title: p.seoTitle || `${p.name} | ${site.name}`,
    desc: trim(p.seoDescription || `${p.name} for sale in Lagos. ${(p.description || c.blurb)} Request a quotation from ${site.name}.`),
    path: pUrl(p), current: c.division, body, og: ogImg, ogType: 'product',
    jsonld: [crumbLd(items), { '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku, category: c.name, image: im.map((x) => abs(x.src)), description: p.description || c.blurb, brand: { '@type': 'Brand', name: site.name }, ...offer }],
  }));
}

// ------------------------------------------------------------------ ENQUIRY (cart + lead form)
write('enquiry/index.html', page({
  title: `Request a quote | ${site.name}`, desc: 'Send your equipment list and details for a free quotation.', path: '/enquiry/', noindex: true,
  body: `${pageHead('Request a quote', 'List the machines you want and tell us where to deliver. We reply with price, availability and delivery time.')}
<main id="main" class="main"><div class="wrap enq-wrap">
  <div><h2 class="sub-h first">Your enquiry list</h2><div id="enq-items" aria-live="polite"></div></div>
  <form class="panel" id="enq-form" novalidate>
    <h2>Your details</h2>
    <div class="fld"><label for="e-name">Name</label><input id="e-name" name="name" autocomplete="name" required></div>
    <div class="fld"><label for="e-phone">Phone or WhatsApp number</label><input id="e-phone" name="phone" type="tel" autocomplete="tel" required></div>
    <div class="fld"><label for="e-company">Business name <span class="hint">optional</span></label><input id="e-company" name="company" autocomplete="organization"></div>
    <div class="fld"><label for="e-email">Email <span class="hint">optional</span></label><input id="e-email" name="email" type="email" autocomplete="email"></div>
    <div class="fld-2"><div class="fld"><label for="e-loc">Delivery city and state</label><input id="e-loc" name="location" placeholder="e.g. Ibadan, Oyo" required></div>
    <div class="fld"><label for="e-country">Country</label><input id="e-country" name="country" value="Nigeria" autocomplete="country-name" required></div></div>
    <div class="fld-2"><div class="fld"><label for="e-type">Type of business</label><select id="e-type" name="businessType"><option value="">Choose</option><option>Restaurant or fast food</option><option>Bakery</option><option>Hotel or catering</option><option>Food or drink production</option><option>Supermarket or retail</option><option>Home or interiors</option><option>Other</option></select></div>
    <div class="fld"><label for="e-time">When do you need it?</label><select id="e-time" name="timeframe"><option value="">Choose</option><option>As soon as possible</option><option>Within a month</option><option>Within 3 months</option><option>Just planning</option></select></div></div>
    <div class="fld"><label for="e-notes">Notes <span class="hint">optional</span></label><textarea id="e-notes" name="notes" placeholder="Capacity, voltage, budget or anything else we should know"></textarea></div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="form-err" id="enq-err" role="alert" hidden></p>
    <button class="btn btn-block" type="submit">Send enquiry</button>
    <a class="btn btn-wa btn-block" id="enq-wa" data-wa-track target="_blank" rel="noopener">${wImg}Send on WhatsApp instead</a>
    <p class="pp-note">Free quotation. No payment is taken on this website.</p>
  </form>
  <div class="panel done" id="enq-done" hidden><h2>Enquiry received</h2><p class="ref">Your reference: <strong id="enq-ref"></strong></p><p>Thank you. We will contact you on the number you gave, usually on WhatsApp, with your quotation. Quote the reference if you message us.</p><div class="hero-act"><a class="btn" href="/shop/">Keep browsing</a><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution, I just sent an enquiry on your website.')}" data-wa-track target="_blank" rel="noopener">${wImg}Chat on WhatsApp</a></div></div>
</div></main>`,
}));

// ------------------------------------------------------------------ ABOUT
const aboutFig = ([key, label, alt], cls = '') => {
  const ph = site.aboutPhotos && site.aboutPhotos[key];
  return ph ? `<figure class="ab-fig ${cls}"><img src="${esc(ph.src)}" alt="${esc(alt)}" loading="lazy"><figcaption>${esc(label)}</figcaption></figure>`
    : `<figure class="ab-fig ${cls}"><div class="ab-ph" role="img" aria-label="${esc(label)}">${I.camera}<span>${esc(label)}</span></div><figcaption>${esc(label)}</figcaption></figure>`;
};
{
  const items = [['Home', '/'], ['About', '/about/']];
  write('about/index.html', page({
    title: `About ${site.name} | Equipment supplier, Alaba, Lagos`,
    desc: `${site.name} is a privately owned commercial and industrial equipment supplier at Alaba International Market, Lagos.`,
    path: '/about/', current: 'about', jsonld: [crumbLd(items), storeLd()],
    body: `${pageHead(`About ${site.name}`, 'A privately owned commercial and industrial equipment supplier in Alaba International Market, Lagos.', items)}
<main id="main" class="main"><div class="wrap about">
  <div class="prose">
    <h2>Who we are</h2><p>We are here because we listen to you. We supply commercial, kitchen, bakery and industrial equipment, and we aim to give you the best quality products and the best buying experience.</p>
    ${aboutFig(ABOUT_SLOTS[0], 'ab-lead')}
    <h2>What we do</h2><ul class="checks">${divisions.map((d) => `<li><a href="${dUrl(d)}">${esc(d.name)}</a>. ${esc(d.intro)}</li>`).join('')}</ul>
    <h2>How we work</h2>
    <ol class="how">${[['Tell us what you need', 'Add machines to your enquiry list or describe your business. We can also source equipment on request.'], ['Free consultation', 'We recommend the right size and capacity for your volume and space.'], ['Clear quotation', 'You receive the price, availability and delivery time before you decide.'], ['Delivery to your location', 'We arrange delivery and confirm the timing with you.'], ['Support after the sale', 'Warranty and maintenance support keep the machine working for your business.']].map(([t, d]) => `<li><strong>${t}</strong><span>${d}</span></li>`).join('')}</ol>
    <h2>Our commitment</h2><p>Our goal has always been to leave every customer happy and satisfied with their purchase. We treasure long-lasting relationships above everything else, and we would rather give you the information you need about a machine than push you to buy.</p>
    <ul class="checks"><li>Quality products at reasonable prices</li><li>A wide range to choose from, plus equipment sourced on request</li><li>Free consultation and quotation</li><li>Fast delivery to your location</li><li>Warranty and maintenance support after the sale</li></ul>
  </div>
  <aside class="panel"><h2>Visit the showroom</h2><p>${esc(site.address.line)}<br>${esc(site.address.area)}, ${esc(site.address.city)}</p><p>${esc(site.hours)}</p><p><a class="btn btn-block" href="/enquiry/">Request a quote</a></p><p><a class="btn btn-wa btn-block" href="${wa('Hello Kelly Industrial Revolution, I would like to visit your showroom.')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp us</a></p></aside>
</div>
<section class="ab-gallery"><div class="wrap"><h2>The showroom and our work</h2><div class="ab-grid">${ABOUT_SLOTS.slice(1).map((sl) => aboutFig(sl)).join('')}</div></div></section>
</main>${ctaBand()}`,
  }));
}

// ------------------------------------------------------------------ CONTACT
{
  const items = [['Home', '/'], ['Contact', '/contact/']];
  const social = [['Instagram', site.social.instagram], ['Facebook', site.social.facebook], ['TikTok', site.social.tiktok]].filter((s) => s[1]);
  write('contact/index.html', page({
    title: `Contact ${site.name} | Alaba International Market, Lagos`,
    desc: trim(`Call, WhatsApp or visit ${site.name} at ${fullAddress}. ${site.hours}.`),
    path: '/contact/', current: 'contact', jsonld: [crumbLd(items), storeLd()],
    body: `${pageHead('Contact us', 'For more information, or if you need assistance, reach out. We are happy to help.', items)}
<main id="main" class="main"><div class="wrap cols2">
<div><h2 class="sub-h first">Reach us</h2>
  <p class="hero-act"><a class="btn btn-wa" href="${wa('Hello Kelly Industrial Revolution')}" data-wa-track target="_blank" rel="noopener">${wImg}WhatsApp ${esc(site.whatsappDisplay)}</a><a class="btn btn-line" href="tel:+${site.phone}">Call ${esc(site.phoneDisplay)}</a></p>
  <h2 class="sub-h">Opening hours</h2><p>${esc(site.hours)}.</p>
  <h2 class="sub-h">Showroom</h2><p>${esc(site.address.line)}<br>${esc(site.address.area)}, ${esc(site.address.city)}</p><p><a href="${mapsUrl}" target="_blank" rel="noopener">Get directions in Google Maps</a></p>
  <div class="map"><iframe title="Map showing the showroom location" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(site.address.line + ' ' + site.address.city + ' Nigeria')}&output=embed"></iframe></div>
  ${social.length ? `<h2 class="sub-h">Follow us</h2><p>${social.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join(' &nbsp; ')}</p>` : ''}
</div>
<form class="panel" id="contact-form" novalidate>
  <h2>Send us a message</h2>
  <div class="fld"><label for="c-name">Name</label><input id="c-name" name="name" autocomplete="name" required></div>
  <div class="fld"><label for="c-phone">Phone or WhatsApp number</label><input id="c-phone" name="phone" type="tel" autocomplete="tel" required></div>
  <div class="fld"><label for="c-email">Email <span class="hint">optional</span></label><input id="c-email" name="email" type="email" autocomplete="email"></div>
  <div class="fld"><label for="c-msg">What are you looking for?</label><textarea id="c-msg" name="notes" required placeholder="Equipment, doors or d\u00e9cor, quantity and location"></textarea></div>
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  <p class="form-err" id="contact-err" role="alert" hidden></p>
  <button class="btn btn-block" type="submit">Send message</button>
  <p class="form-ok" id="contact-ok" role="status" hidden>Thank you. We have your message and will contact you shortly. Your reference: <strong id="contact-ref"></strong></p>
</form>
</div></main>`,
  }));
}

// ------------------------------------------------------------------ 404, sitemap, robots, manifest
write('404.html', page({
  title: `Page not found | ${site.name}`, desc: 'This page does not exist.', path: '/404.html', noindex: true,
  body: `<main id="main" class="main"><div class="wrap"><div class="empty"><h1>We could not find that page</h1><p>The link may be old. Try the inventory or search for the equipment you need.</p><a class="btn" href="/shop/">Browse all equipment</a></div></div></main>`,
}));
const urls = ['/', '/shop/', '/inventory/', '/about/', '/contact/', ...divisions.map(dUrl), ...categories.map(cUrl), ...solutions.map(sUrl), ...products.map(pUrl)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${abs(u)}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /enquiry/\n\nSitemap: ${abs('/sitemap.xml')}\n`);
write('site.webmanifest', JSON.stringify({ name: site.name, short_name: site.shortName, start_url: '/', display: 'standalone', background_color: '#0b2417', theme_color: '#0b2417', icons: [{ src: '/img/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/img/brand/logo-mark.png', sizes: '512x512', type: 'image/png' }] }, null, 2));

console.log(`Built ${products.length} products, ${categories.length} categories, ${urls.length} URLs.`);
