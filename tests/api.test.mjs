import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
process.env.KIR_STORE = 'memory';
process.env.ADMIN_PASSWORD = 'correct horse';
const { handle } = await import('../lib/api.mjs');
const { clearLimits } = await import('../lib/auth.mjs');

const base = 'https://x.test';
let cookie = '';
const call = async (method, path, body, opts = {}) => {
  const headers = { 'Content-Type': 'application/json', 'x-nf-client-connection-ip': opts.ip || '1.1.1.1' };
  if (cookie && !opts.noCookie) headers.cookie = cookie;
  if (method !== 'GET' && !opts.noCsrf) headers['x-requested-with'] = 'kir';
  const r = await handle(new Request(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }));
  const ct = r.headers.get('content-type') || '';
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
};
const seed = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url)));
// 1x1 png
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('admin routes need a login', async () => {
  assert.equal((await call('GET', '/api/admin/products', null, { noCookie: true })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { password: 'nope' })).status, 401);
  const ok = await call('POST', '/api/admin/login', { password: 'correct horse' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
  assert.match(ok.headers.get('set-cookie'), /SameSite=Strict/);
  assert.equal((await call('GET', '/api/admin/me')).body.authed, true);
});

test('tampered cookie and missing CSRF header are rejected', async () => {
  const good = cookie;
  cookie = good.slice(0, -2) + 'xx';
  assert.equal((await call('GET', '/api/admin/products')).status, 401);
  cookie = good;
  assert.equal((await call('POST', '/api/admin/publish', {}, { noCsrf: true })).status, 403);
});

test('login is rate limited', async () => {
  clearLimits();
  let last;
  for (let i = 0; i < 8; i++) last = await call('POST', '/api/admin/login', { password: 'bad' }, { ip: '9.9.9.9' });
  assert.equal(last.status, 429);
  clearLimits();
});

test('first-time import, then catalogue is public', async () => {
  const r = await call('POST', '/api/admin/import', { products: seed.products, categories: seed.categories });
  assert.equal(r.status, 201);
  assert.equal((await call('POST', '/api/admin/import', { products: seed.products, categories: seed.categories })).status, 409);
  const cat = await call('GET', '/api/catalog', null, { noCookie: true });
  assert.equal(cat.body.products.length, seed.products.length);
  assert.equal(cat.body.categories.length, seed.categories.length);
});

test('update items can be merged in once, without touching existing products', async () => {
  const before = (await call('GET', '/api/admin/products')).body.products.length;
  const extra = { id: 'x1', slug: 'test-new-door', name: 'Test new door', category: 'fancy-doors', status: 'published', batch: 'doors-9', images: [] };
  const r = await call('POST', '/api/admin/import', { merge: true, products: [extra, seed.products[0]], categories: seed.categories });
  assert.equal(r.body.added, 1, 'only the batch-tagged new item is added');
  const again = await call('POST', '/api/admin/import', { merge: true, products: [extra], categories: seed.categories });
  assert.equal(again.body.added, 0, 'a batch is applied only once');
  assert.equal((await call('GET', '/api/admin/products')).body.products.length, before + 1);
  assert.deepEqual((await call('GET', '/api/admin/dashboard')).body.seedBatches.includes('doors-9'), true);
  const p = (await call('GET', '/api/admin/products')).body.products.find((x) => x.slug === 'test-new-door');
  await call('DELETE', '/api/admin/products/' + p.id);
});

test('product code is kept when saved', async () => {
  const c = await call('POST', '/api/admin/products', { name: 'Coded Oven', category: 'ovens', sku: 'kir-ov-0001' });
  assert.equal(c.body.product.sku, 'KIR-OV-0001');
  await call('DELETE', '/api/admin/products/' + c.body.product.id);
});

test('product create, edit, draft hidden, duplicate, delete', async () => {
  const c = await call('POST', '/api/admin/products', { name: 'Test Spiral Mixer 25kg', category: 'mixers', description: 'Heavy dough', status: 'published', specs: [['Capacity', '25 kg']] });
  assert.equal(c.status, 201);
  const id = c.body.product.id;
  assert.equal(c.body.product.slug, 'test-spiral-mixer-25kg');
  assert.equal((await call('POST', '/api/admin/products', { name: 'x', category: 'nope' })).status, 400);
  const u = await call('PUT', '/api/admin/products/' + id, { name: 'Test Spiral Mixer 30kg', status: 'draft' });
  assert.equal(u.body.product.slug, 'test-spiral-mixer-25kg', 'slug stays stable');
  let pub = await call('GET', '/api/catalog', null, { noCookie: true });
  assert.ok(!pub.body.products.some((p) => p.id === id), 'drafts are not public');
  const dup = await call('POST', `/api/admin/products/${id}/duplicate`);
  assert.equal(dup.body.product.status, 'draft');
  assert.notEqual(dup.body.product.slug, 'test-spiral-mixer-25kg');
  await call('PUT', '/api/admin/products/' + id, { status: 'published' });
  pub = await call('GET', '/api/catalog', null, { noCookie: true });
  assert.ok(pub.body.products.some((p) => p.id === id));
  assert.equal((await call('DELETE', '/api/admin/products/' + id)).status, 200);
});

test('image upload validates content and serves it', async () => {
  assert.equal((await call('POST', '/api/admin/upload', { full: 'data:image/png;base64,' + Buffer.from('not an image at all').toString('base64') })).status, 400);
  const up = await call('POST', '/api/admin/upload', { full: PNG, sm: PNG, kind: 'studio' });
  assert.equal(up.status, 201);
  assert.equal(up.body.image.kind, 'studio');
  const r = await handle(new Request(base + up.body.image.src));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal((await handle(new Request(base + '/api/media/zzzzzzzz/full'))).status, 404);
});

test('categories: create, block delete when in use', async () => {
  const c = await call('POST', '/api/admin/categories', { name: 'Fancy doors', division: 'doors-and-decor' });
  assert.ok([201].includes(c.status));
  assert.equal((await call('DELETE', '/api/admin/categories/ovens')).status, 409);
  const n = await call('POST', '/api/admin/categories', { name: 'Temporary', division: 'industrial' });
  assert.equal((await call('DELETE', '/api/admin/categories/' + n.body.category.slug)).status, 200);
});

test('leads: honeypot, validation, capture, dedupe, CRM updates, csv', async () => {
  clearLimits();
  const L = (b, ip) => call('POST', '/api/lead', b, { noCookie: true, ip });
  assert.equal((await L({ name: 'Bot', phone: '08000000000', website: 'spam.com' }, '2.2.2.2')).body.ok, true);
  assert.equal((await L({ name: '', phone: '0803' }, '2.2.2.3')).status, 400);
  assert.equal((await L({ name: 'Ada', phone: '12' }, '2.2.2.3')).status, 400);
  const first = await L({ name: 'Ada Obi', phone: '0803 123 4567', source: 'whatsapp', items: [{ slug: 'x', name: 'Oven', qty: 2 }] }, '3.3.3.3');
  assert.equal(first.status, 200);
  const second = await L({ name: 'Ada Obi', phone: '08031234567', source: 'enquiry', location: 'Abuja', country: 'Nigeria', notes: '=cmd()' }, '3.3.3.3');
  assert.match(second.body.ref, /^KIR-[0-9A-Z]{6}$/);
  assert.equal(first.body.ref, second.body.ref);
  assert.equal(second.body.id, first.body.id, 'same person within 30 min is one lead');
  const list = await call('GET', '/api/admin/leads');
  assert.equal(list.body.leads.length, 1, 'honeypot lead was not stored');
  const lead = list.body.leads[0];
  assert.equal(lead.source, 'enquiry');
  assert.equal(lead.country, 'Nigeria');
  assert.equal(lead.items.length, 1);
  const p = await call('PATCH', '/api/admin/leads/' + lead.id, { status: 'quoted', followUpAt: '2020-01-01', value: '1500000' });
  assert.equal(p.body.lead.status, 'quoted');
  assert.equal(p.body.lead.log[0].type, 'status');
  const n = await call('POST', `/api/admin/leads/${lead.id}/notes`, { text: 'Sent quotation' });
  assert.equal(n.body.lead.log.length, 2);
  const dash = await call('GET', '/api/admin/dashboard');
  assert.equal(dash.body.followUps.length, 1);
  assert.equal(dash.body.pipeline.quoted, 1);
  assert.equal(dash.body.unpublished, true);
  const csv = await call('GET', '/api/admin/leads/export.csv');
  assert.match(csv.body, /Ada Obi/);
  assert.match(csv.body, /"'=cmd\(\)"/, 'formula injection is neutralised');
  assert.equal((await call('DELETE', '/api/admin/leads/' + lead.id)).status, 200);
});

test('settings are whitelisted; publish needs a build hook', async () => {
  const s = await call('PUT', '/api/admin/settings', { phone: '0809 608 6659', hacked: 'x', showPrices: true, social: { facebook: 'javascript:alert(1)', tiktok: 'https://tiktok.com/@kelly' } });
  assert.equal(s.body.settings.phone, '08096086659');
  assert.equal(s.body.settings.hacked, undefined);
  assert.equal(s.body.settings.social.facebook, undefined);
  assert.equal(s.body.settings.social.tiktok, 'https://tiktok.com/@kelly');
  const ap = await call('PUT', '/api/admin/settings', { aboutPhotos: { 'showroom-front': { src: '/api/media/abc123def456/full' }, 'testing': { src: 'https://evil.test/x.png' }, 'bogus': { src: '/api/media/abc123def456/full' } } });
  assert.deepEqual(Object.keys(ap.body.settings.aboutPhotos), ['showroom-front'], 'only known slots with our own media URLs are kept');
  assert.equal((await call('POST', '/api/admin/publish', {})).status, 501);
  const health = await call('GET', '/api/admin/health');
  assert.equal(health.body.passwordChanged, true);
  assert.equal(health.body.publish, false);
});

test('starting password forces a change, then works as a normal login', async () => {
  const { resetMemoryStore } = await import('../lib/store.mjs');
  resetMemoryStore(); clearLimits(); cookie = '';
  const saved = process.env.ADMIN_PASSWORD; delete process.env.ADMIN_PASSWORD;
  try {
    assert.equal((await call('POST', '/api/admin/login', { password: 'nope' })).status, 401);
    const l = await call('POST', '/api/admin/login', { password: 'kelly-change-me' });
    assert.equal(l.body.mustChange, true);
    assert.equal((await call('GET', '/api/admin/me')).body.mustChange, true);
    assert.equal((await call('GET', '/api/admin/products')).status, 403, 'locked until password changed');
    assert.equal((await call('POST', '/api/admin/password', { current: 'kelly-change-me', next: 'short' })).status, 400);
    assert.equal((await call('POST', '/api/admin/password', { current: 'kelly-change-me', next: 'kelly-change-me' })).status, 400);
    assert.equal((await call('POST', '/api/admin/password', { current: 'wrong', next: 'My own long password 1' })).status, 401);
    const old = cookie;
    assert.equal((await call('POST', '/api/admin/password', { current: 'kelly-change-me', next: 'My own long password 1' })).status, 200);
    assert.equal((await call('GET', '/api/admin/products')).status, 200);
    cookie = old; assert.equal((await call('GET', '/api/admin/products')).status, 401, 'old session is dead');
    cookie = '';
    assert.equal((await call('POST', '/api/admin/login', { password: 'kelly-change-me' })).status, 401, 'starting password no longer works');
    const ok = await call('POST', '/api/admin/login', { password: 'My own long password 1' });
    assert.equal(ok.body.mustChange, false);
    assert.equal((await call('GET', '/api/admin/health')).body.passwordChanged, true);
  } finally { process.env.ADMIN_PASSWORD = saved; resetMemoryStore(); }
});
