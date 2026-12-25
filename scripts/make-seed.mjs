// Builds data/seed.json from data/products.mjs + data/taxonomy.mjs.
// The admin panel's "Import current catalogue" button loads this file into the database,
// and the site builder falls back to it when the database is empty or unreachable.
//   node scripts/make-seed.mjs
import fs from 'node:fs';
import { products } from '../data/products.mjs';
import { stock } from '../data/stock.mjs';
import { slugify } from '../lib/shared.mjs';
import { categories } from '../data/taxonomy.mjs';
import { site } from '../data/site.mjs';
import { deriveSpecs } from '../lib/shared.mjs';

const kinds = JSON.parse(fs.readFileSync(new URL('../data/photo-kinds.json', import.meta.url), 'utf8'));
const catBy = Object.fromEntries(categories.map((c) => [c.slug, c]));
const now = new Date().toISOString();

const seed = {
  categories,
  products: products.map((p, order) => ({
    id: p.slug, slug: p.slug, name: p.name, category: p.category, status: 'published',
    featured: site.featured.includes(p.slug),
    description: p.note || (catBy[p.category].blurb + (p.condition === 'UK-used' ? ' This unit is UK-used.' : '')),
    batch: p.category === 'fancy-doors' ? 'doors-1' : undefined,   // lets the admin offer new catalogue items after an update
    condition: p.condition || '',
    price: p.price ?? null,          // old-site prices; only shown when "Show prices" is switched on in Settings
    specs: p.specs || deriveSpecs(p.name),
    images: p.photos.map((_, i) => ({ src: `/img/p/${p.slug}-${i + 1}.webp`, sm: `/img/p/${p.slug}-${i + 1}-sm.webp`, kind: kinds[`${p.slug}-${i + 1}`] || 'scene' })),
    tags: [], seoTitle: '', seoDescription: '', order, createdAt: now, updatedAt: now,
  })),
};
const base = seed.products.length;
seed.products.push(...stock.map((s, i) => ({
  id: slugify(s.name), slug: slugify(s.name), name: s.name, category: s.category, status: 'published', featured: false,
  description: s.note, batch: 'stock-1', condition: '', price: null, specs: deriveSpecs(s.name),
  images: [{ src: '/img/coming-soon.webp', sm: '/img/coming-soon-sm.webp', kind: 'studio' }],
  tags: [], seoTitle: '', seoDescription: '', order: base + i, createdAt: now, updatedAt: now,
})));
fs.writeFileSync(new URL('../data/seed.json', import.meta.url), JSON.stringify(seed, null, 1));
console.log('seed:', seed.products.length, 'products,', seed.categories.length, 'categories');
