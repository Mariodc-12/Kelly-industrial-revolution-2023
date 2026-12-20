// All backend logic: public catalogue and lead capture, plus the admin API.
import crypto from 'node:crypto';
import { getStoreInstance } from './store.mjs';
import * as auth from './auth.mjs';
import { slugify, uniqueSlug, normalizeProduct, normalizeCategory, cleanText, LEAD_STATUSES } from './shared.mjs';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const fail = (status, error) => json({ error }, status);

export const refOf = (l) => 'KIR-' + String(l.id).slice(-6).toUpperCase();
const newId = () => Date.now().toString(36).padStart(9, '0') + crypto.randomBytes(3).toString('hex');
const todayISO = () => new Date().toISOString().slice(0, 10);

export const ABOUT_SLOTS = ['showroom-front', 'showroom-inside', 'testing', 'dispatch', 'delivery', 'customer-project'];
const SETTING_KEYS = ['phone', 'phoneDisplay', 'whatsapp', 'whatsappDisplay', 'hours', 'announcement', 'showPrices', 'googleAnalyticsId', 'metaPixelId'];

function cleanSettings(s = {}) {
  const out = {};
  for (const k of SETTING_KEYS) {
    if (!(k in s)) continue;
    out[k] = k === 'showPrices' ? !!s[k] : cleanText(s[k], k === 'announcement' ? 160 : 120);
  }
  if (out.phone) out.phone = out.phone.replace(/\D/g, '');
  if (out.whatsapp) out.whatsapp = out.whatsapp.replace(/\D/g, '');
  if (s.address && typeof s.address === 'object') {
    out.address = {};
    for (const k of ['line', 'area', 'city']) if (s.address[k]) out.address[k] = cleanText(s.address[k], 120);
  }
  if (s.aboutPhotos && typeof s.aboutPhotos === 'object') {
    out.aboutPhotos = {};
    for (const k of ABOUT_SLOTS) {
      const ph = s.aboutPhotos[k];
      if (ph && /^\/api\/media\/[a-z0-9]+\/(full|sm)$/.test(ph.src || '')) out.aboutPhotos[k] = { src: ph.src, sm: /^\/api\/media\/[a-z0-9]+\/sm$/.test(ph.sm || '') ? ph.sm : ph.src };
    }
  }
  if (s.social && typeof s.social === 'object') {
    out.social = {};
    for (const k of ['instagram', 'facebook', 'tiktok']) {
      const v = cleanText(s.social[k], 200);
      if (/^https?:\/\//i.test(v)) out.social[k] = v;
    }
  }
  return out;
}

// ------------------------------------------------------------------ data access
async function db() {
  const st = await getStoreInstance();
  return {
    st,
    products: async () => (await st.getJSON('products')) || [],
    saveProducts: async (v) => { await st.setJSON('products', v); await touch(st); },
    categories: async () => (await st.getJSON('categories')) || [],
    saveCategories: async (v) => { await st.setJSON('categories', v); await touch(st); },
    settings: async () => (await st.getJSON('settings')) || {},
    saveSettings: async (v) => { await st.setJSON('settings', v); await touch(st); },
    meta: async () => (await st.getJSON('meta')) || {},
  };
}
async function touch(st) {
  const m = (await st.getJSON('meta')) || {};
  m.changedAt = new Date().toISOString();
  await st.setJSON('meta', m);
}

async function allLeads(st) {
  const keys = await st.list('lead:');
  const rows = await Promise.all(keys.map((k) => st.getJSON(k)));
  return rows.filter(Boolean).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

// ------------------------------------------------------------------ images
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.length > 12 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
const decode = (s) => Buffer.from(String(s || '').replace(/^data:[^,]*,/, ''), 'base64');

// ------------------------------------------------------------------ notifications
async function notify(lead) {
  const jobs = [];
  const summary = `New ${lead.source} lead: ${lead.name} (${lead.phone})` +
    (lead.items && lead.items.length ? `\n${lead.items.map((i) => `- ${i.name} x${i.qty}`).join('\n')}` : '') +
    (lead.location ? `\nLocation: ${lead.location}${lead.country ? ', ' + lead.country : ''}` : '') + (lead.notes ? `\nNotes: ${lead.notes}` : '');
  if (process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL) {
    jobs.push(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM || 'Kelly Leads <onboarding@resend.dev>',
        to: process.env.NOTIFY_EMAIL.split(',').map((s) => s.trim()),
        subject: `New lead: ${lead.name}`,
        text: summary,
      }),
      signal: AbortSignal.timeout(6000),
    }).catch(() => {}));
  }
  // confirmation to the customer: needs a verified sending address (NOTIFY_FROM), not Resend's test sender
  if (lead.email && process.env.RESEND_API_KEY && process.env.NOTIFY_FROM) {
    jobs.push(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM, to: [lead.email], subject: `We received your enquiry (${refOf(lead)})`,
        text: `Hello ${lead.name},\n\nThank you for contacting Kelly Industrial Revolution. We have your enquiry (reference ${refOf(lead)}) and will reply with your quotation, usually on WhatsApp.\n\nKelly Industrial Revolution\nAlaba International Market, Lagos`,
      }),
      signal: AbortSignal.timeout(6000),
    }).catch(() => {}));
  }
  if (process.env.LEAD_WEBHOOK_URL) {
    jobs.push(fetch(process.env.LEAD_WEBHOOK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: summary, lead }), signal: AbortSignal.timeout(6000),
    }).catch(() => {}));
  }
  await Promise.all(jobs);
}

// ------------------------------------------------------------------ public routes
async function publicCatalog() {
  const d = await db();
  const [products, categories, settings] = await Promise.all([d.products(), d.categories(), d.settings()]);
  return json({
    products: products.filter((p) => p.status === 'published' || p.status === 'soldout'),
    categories, settings,
  }, 200, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
}

async function submitLead(req, ip) {
  if (auth.limited('lead:' + ip, 8, 10 * 60 * 1000)) return fail(429, 'Too many requests. Please try again shortly.');
  let b;
  try { b = await req.json(); } catch { return fail(400, 'Invalid request'); }
  if (b.website) return json({ ok: true }); // honeypot: pretend success
  const name = cleanText(b.name, 100), phone = cleanText(b.phone, 40);
  if (!name) return fail(400, 'Name is required');
  if (phone.replace(/\D/g, '').length < 7) return fail(400, 'A valid phone number is required');
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map((i) => ({
    slug: cleanText(i.slug, 100), name: cleanText(i.name, 140), qty: Math.max(1, Math.min(99, parseInt(i.qty, 10) || 1)),
  })).filter((i) => i.name);
  const source = ['enquiry', 'contact', 'whatsapp'].includes(b.source) ? b.source : 'enquiry';
  const now = new Date().toISOString();
  const d = await db();

  // a WhatsApp click followed by the form (same phone, last 30 min) is one lead, not two
  const digits = phone.replace(/\D/g, '').slice(-9);
  const keys = (await d.st.list('lead:')).slice(-15);
  for (const k of keys.reverse()) {
    const l = await d.st.getJSON(k);
    if (l && l.phone.replace(/\D/g, '').slice(-9) === digits && Date.now() - Date.parse(l.createdAt) < 30 * 60 * 1000) {
      l.items = items.length ? items : l.items;
      for (const f of ['company', 'email', 'location', 'country', 'businessType', 'timeframe']) l[f] = cleanText(b[f], 120) || l[f];
      if (cleanText(b.notes, 2000)) l.notes = cleanText(b.notes, 2000);
      if (source !== 'whatsapp') l.source = source;
      l.updatedAt = now;
      await d.st.setJSON(k, l);
      return json({ ok: true, id: l.id, ref: refOf(l) });
    }
  }
  const lead = {
    id: newId(), createdAt: now, updatedAt: now, source, status: 'new',
    name, phone,
    company: cleanText(b.company, 120), email: cleanText(b.email, 120), location: cleanText(b.location, 160), country: cleanText(b.country, 60),
    businessType: cleanText(b.businessType, 80), timeframe: cleanText(b.timeframe, 80),
    notes: cleanText(b.notes, 2000), items, page: cleanText(b.page, 200),
    followUpAt: '', value: null, log: [],
  };
  await d.st.setJSON('lead:' + lead.id, lead);
  await notify(lead);
  return json({ ok: true, id: lead.id, ref: refOf(lead) });
}

async function media(id, size) {
  if (!/^[a-z0-9]{6,40}$/.test(id) || !['full', 'sm'].includes(size)) return fail(404, 'Not found');
  const d = await db();
  const f = await d.st.getBin(`img:${id}:${size}`);
  if (!f) return fail(404, 'Not found');
  return new Response(f.data, { headers: { 'Content-Type': f.type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}

// ------------------------------------------------------------------ admin routes
async function adminRoute(req, method, parts, url) {
  const d = await db();
  const [a, b, c] = parts;
  const body = async () => { try { return await req.json(); } catch { return {}; } };

  // dashboard
  if (a === 'dashboard' && method === 'GET') {
    const [leads, products, meta] = await Promise.all([allLeads(d.st), d.products(), d.meta()]);
    const pipeline = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
    leads.forEach((l) => { pipeline[l.status] = (pipeline[l.status] || 0) + 1; });
    const open = (l) => l.status !== 'won' && l.status !== 'lost';
    const week = Date.now() - 7 * 86400000;
    return json({
      counts: {
        products: products.length,
        published: products.filter((p) => p.status === 'published').length,
        drafts: products.filter((p) => p.status === 'draft').length,
        leads: leads.length,
        newLeads: pipeline.new,
        leadsThisWeek: leads.filter((l) => Date.parse(l.createdAt) > week).length,
        wonValue: leads.filter((l) => l.status === 'won').reduce((n, l) => n + (Number(l.value) || 0), 0),
      },
      pipeline,
      newLeads: leads.filter((l) => l.status === 'new').slice(0, 6),
      followUps: leads.filter((l) => open(l) && l.followUpAt && l.followUpAt <= todayISO()).sort((x, y) => (x.followUpAt < y.followUpAt ? -1 : 1)).slice(0, 10),
      unpublished: !!meta.changedAt && (!meta.publishedAt || meta.changedAt > meta.publishedAt),
      lastPublished: meta.publishedAt || null,
      seedBatches: meta.seedBatches || [],
      empty: products.length === 0,
    });
  }

  // products
  if (a === 'products') {
    if (!b && method === 'GET') return json({ products: await d.products() });
    if (!b && method === 'POST') {
      const [list, cats] = await Promise.all([d.products(), d.categories()]);
      const inp = await body();
      const p = normalizeProduct(inp);
      if (!p.name) return fail(400, 'Product name is required');
      if (!cats.some((x) => x.slug === p.category)) return fail(400, 'Choose a category');
      p.id = newId();
      p.slug = uniqueSlug(p.slug || slugify(p.name), new Set(list.map((x) => x.slug)));
      p.order = Math.min(0, ...list.map((x) => x.order ?? 0)) - 1; // newest first
      list.push(p);
      await d.saveProducts(list);
      return json({ product: p }, 201);
    }
    if (b && c === 'duplicate' && method === 'POST') {
      const list = await d.products();
      const src = list.find((x) => x.id === b);
      if (!src) return fail(404, 'Not found');
      const copy = { ...structuredClone(src), id: newId(), name: src.name + ' (copy)', status: 'draft', featured: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      copy.slug = uniqueSlug(slugify(copy.name), new Set(list.map((x) => x.slug)));
      list.push(copy);
      await d.saveProducts(list);
      return json({ product: copy }, 201);
    }
    if (b && !c && method === 'PUT') {
      const [list, cats] = await Promise.all([d.products(), d.categories()]);
      const i = list.findIndex((x) => x.id === b);
      if (i < 0) return fail(404, 'Not found');
      const inp = await body();
      const p = normalizeProduct(inp, list[i]);
      if (!p.name) return fail(400, 'Product name is required');
      if (!cats.some((x) => x.slug === p.category)) return fail(400, 'Choose a category');
      p.slug = list[i].slug; // keep URLs stable once published
      p.order = list[i].order;
      list[i] = p;
      await d.saveProducts(list);
      return json({ product: p });
    }
    if (b && !c && method === 'DELETE') {
      const list = await d.products();
      const p = list.find((x) => x.id === b);
      if (!p) return fail(404, 'Not found');
      for (const im of p.images || []) {
        const m = /^\/api\/media\/([a-z0-9]+)\//.exec(im.src || '');
        if (m) { await d.st.del(`img:${m[1]}:full`); await d.st.del(`img:${m[1]}:sm`); }
      }
      await d.saveProducts(list.filter((x) => x.id !== b));
      return json({ ok: true });
    }
  }

  // categories
  if (a === 'categories') {
    if (!b && method === 'GET') return json({ categories: await d.categories() });
    if (!b && method === 'POST') {
      const list = await d.categories();
      const c0 = normalizeCategory(await body());
      if (!c0.name) return fail(400, 'Category name is required');
      c0.slug = uniqueSlug(c0.slug || slugify(c0.name), new Set(list.map((x) => x.slug)));
      list.push(c0);
      await d.saveCategories(list);
      return json({ category: c0 }, 201);
    }
    if (b && method === 'PUT') {
      const list = await d.categories();
      const i = list.findIndex((x) => x.slug === b);
      if (i < 0) return fail(404, 'Not found');
      const c1 = normalizeCategory(await body(), list[i]);
      if (!c1.name) return fail(400, 'Category name is required');
      c1.slug = list[i].slug;
      list[i] = c1;
      await d.saveCategories(list);
      return json({ category: c1 });
    }
    if (b && method === 'DELETE') {
      const products = await d.products();
      const n = products.filter((p) => p.category === b).length;
      if (n) return fail(409, `Move or delete the ${n} product${n === 1 ? '' : 's'} in this category first.`);
      await d.saveCategories((await d.categories()).filter((x) => x.slug !== b));
      return json({ ok: true });
    }
  }

  // uploads
  if (a === 'upload' && method === 'POST') {
    const inp = await body();
    const full = decode(inp.full), sm = decode(inp.sm || inp.full);
    const type = sniff(full), smType = sniff(sm);
    if (!type || !smType) return fail(400, 'Please upload a JPG, PNG or WebP image.');
    if (full.length > 2.5 * 1024 * 1024 || sm.length > 1024 * 1024) return fail(413, 'That image is too large. Try a smaller photo.');
    const id = crypto.randomBytes(8).toString('hex');
    await d.st.setBin(`img:${id}:full`, full, type);
    await d.st.setBin(`img:${id}:sm`, sm, smType);
    return json({ image: { src: `/api/media/${id}/full`, sm: `/api/media/${id}/sm`, kind: inp.kind === 'studio' ? 'studio' : 'scene' } }, 201);
  }

  // leads
  if (a === 'leads') {
    if (!b && method === 'GET') {
      let leads = await allLeads(d.st);
      const st = url.searchParams.get('status'), q = (url.searchParams.get('q') || '').toLowerCase();
      if (st) leads = leads.filter((l) => l.status === st);
      if (q) leads = leads.filter((l) => JSON.stringify([l.name, l.phone, l.company, l.location, l.notes, l.items]).toLowerCase().includes(q));
      return json({ leads });
    }
    if (b === 'export.csv' && method === 'GET') {
      const leads = await allLeads(d.st);
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
      const head = ['Date', 'Status', 'Source', 'Name', 'Phone', 'Company', 'Email', 'Location', 'Country', 'Business type', 'Needed', 'Items', 'Notes', 'Follow up', 'Value'];
      const rows = leads.map((l) => [l.createdAt.slice(0, 10), l.status, l.source, l.name, l.phone, l.company, l.email, l.location, l.country, l.businessType, l.timeframe,
        (l.items || []).map((i) => `${i.name} x${i.qty}`).join('; '), l.notes, l.followUpAt, l.value ?? ''].map(q).join(','));
      return new Response('\ufeff' + [head.map(q).join(','), ...rows].join('\r\n'), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="kelly-leads-${todayISO()}.csv"`, 'Cache-Control': 'no-store' },
      });
    }
    if (b && !c && method === 'PATCH') {
      const l = await d.st.getJSON('lead:' + b);
      if (!l) return fail(404, 'Not found');
      const inp = await body();
      if (inp.status && LEAD_STATUSES.includes(inp.status) && inp.status !== l.status) {
        l.log.push({ at: new Date().toISOString(), type: 'status', text: `Status changed from ${l.status} to ${inp.status}` });
        l.status = inp.status;
      }
      if ('followUpAt' in inp) l.followUpAt = /^\d{4}-\d{2}-\d{2}$/.test(inp.followUpAt) ? inp.followUpAt : '';
      if ('value' in inp) { const v = Number(inp.value); l.value = Number.isFinite(v) && v > 0 ? v : null; }
      l.updatedAt = new Date().toISOString();
      await d.st.setJSON('lead:' + b, l);
      return json({ lead: l });
    }
    if (b && c === 'notes' && method === 'POST') {
      const l = await d.st.getJSON('lead:' + b);
      if (!l) return fail(404, 'Not found');
      const text = cleanText((await body()).text, 1000);
      if (!text) return fail(400, 'Write a note first');
      l.log.push({ at: new Date().toISOString(), type: 'note', text });
      l.updatedAt = new Date().toISOString();
      await d.st.setJSON('lead:' + b, l);
      return json({ lead: l });
    }
    if (b && !c && method === 'DELETE') {
      await d.st.del('lead:' + b);
      return json({ ok: true });
    }
  }

  // settings
  if (a === 'settings') {
    if (method === 'GET') return json({ settings: await d.settings() });
    if (method === 'PUT') {
      const next = cleanSettings(await body());
      await d.saveSettings(next);
      return json({ settings: next });
    }
  }

  // publish: asks Netlify to rebuild the site from the current catalogue
  if (a === 'publish' && method === 'POST') {
    const hook = process.env.BUILD_HOOK_URL;
    if (!hook) return fail(501, 'Publishing is not set up yet. Add BUILD_HOOK_URL in Netlify (see SETUP.md).');
    try {
      const r = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(10000) });
      if (!r.ok) return fail(502, 'Netlify did not accept the publish request.');
    } catch { return fail(502, 'Could not reach Netlify to publish.'); }
    const m = await d.meta();
    m.publishedAt = new Date().toISOString();
    await d.st.setJSON('meta', m);
    return json({ ok: true });
  }

  // import the starting catalogue (first time), or add new items from an update (merge)
  if (a === 'import' && method === 'POST') {
    const inp = await body();
    if (!Array.isArray(inp.products) || !Array.isArray(inp.categories)) return fail(400, 'Invalid import file');
    const batches = [...new Set(inp.products.map((p) => p.batch).filter(Boolean))];
    const meta = await d.meta();
    const existing = await d.products();
    if (inp.merge) {
      const cats = await d.categories();
      const have = new Set(existing.map((p) => p.slug));
      const catHave = new Set(cats.map((c) => c.slug));
      const newCats = inp.categories.filter((c) => !catHave.has(c.slug)).map((c) => ({ ...normalizeCategory(c), cover: c.cover ?? null }));
      const done = new Set(meta.seedBatches || []);
      const add = inp.products.filter((p) => p.batch && !done.has(p.batch) && !have.has(slugify(p.slug)));
      let order = Math.min(0, ...existing.map((x) => x.order ?? 0));
      const fresh = add.map((p) => ({ ...normalizeProduct(p), id: p.id || newId(), slug: uniqueSlug(slugify(p.slug), have), order: --order, batch: p.batch }));
      if (newCats.length) await d.saveCategories([...cats, ...newCats]);
      await d.saveProducts([...existing, ...fresh]);
      const m2 = await d.meta(); m2.seedBatches = [...new Set([...(m2.seedBatches || []), ...batches])];
      await d.st.setJSON('meta', m2);
      return json({ ok: true, added: fresh.length }, 201);
    }
    if (existing.length) return fail(409, 'The catalogue already has products.');
    await d.st.setJSON('categories', inp.categories.map((c) => ({ ...normalizeCategory(c), cover: c.cover ?? null })));
    await d.saveProducts(inp.products.map((p) => ({ ...normalizeProduct(p), id: p.id || newId(), slug: slugify(p.slug), order: p.order })));
    const m2 = await d.meta(); m2.seedBatches = batches;
    await d.st.setJSON('meta', m2);
    return json({ ok: true, products: inp.products.length, categories: inp.categories.length }, 201);
  }

  if (a === 'export' && method === 'GET') {
    const [products, categories, settings, leads] = await Promise.all([d.products(), d.categories(), d.settings(), allLeads(d.st)]);
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), products, categories, settings, leads }, null, 1), {
      headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="kelly-backup-${todayISO()}.json"`, 'Cache-Control': 'no-store' },
    });
  }

  return fail(404, 'Not found');
}

// ------------------------------------------------------------------ entry
export async function handle(req) {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const method = req.method.toUpperCase();
  const secure = url.protocol === 'https:';
  const ip = (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();

  try {
    if (parts[0] === 'ping' && method === 'GET') {
      // diagnostic: shows whether storage works, and the reason if not (no secrets are included)
      const out = { function: 'running', node: process.version, store: 'unknown' };
      try {
        const st = await getStoreInstance();
        await st.setJSON('ping', { at: Date.now() });
        out.store = (await st.getJSON('ping')) ? 'working' : 'not saving';
      } catch (e) { out.store = 'failed'; out.reason = String(e && e.message || e).slice(0, 300); }
      return json(out);
    }
    if (parts[0] === 'catalog' && method === 'GET') return await publicCatalog();
    if (parts[0] === 'lead' && method === 'POST') return await submitLead(req, ip);
    if (parts[0] === 'media' && parts[1] && parts[2] && method === 'GET') return await media(parts[1], parts[2]);

    if (parts[0] !== 'admin') return fail(404, 'Not found');
    const rest = parts.slice(1);

    const st = await getStoreInstance();
    if (rest[0] === 'login' && method === 'POST') {
      if (auth.limited('login:' + ip, 6, 15 * 60 * 1000)) return fail(429, 'Too many attempts. Wait 15 minutes and try again.');
      let b = {};
      try { b = await req.json(); } catch { /* empty */ }
      const result = await auth.checkLogin(st, b.password);
      if (!result) return fail(401, 'Wrong password');
      return json({ ok: true, mustChange: result === 'temp' }, 200, { 'Set-Cookie': auth.sessionCookie(await auth.makeToken(st, result === 'temp'), secure) });
    }
    if (rest[0] === 'logout' && method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': auth.clearCookie(secure) });

    const session = await auth.verifyToken(st, auth.cookieFrom(req));
    if (rest[0] === 'me') return json({ authed: !!session, mustChange: !!(session && session.tmp) });
    if (!session) return fail(401, 'Please sign in');
    if (method !== 'GET' && req.headers.get('x-requested-with') !== 'kir') return fail(403, 'Blocked');

    if (rest[0] === 'password' && method === 'POST') {
      if (auth.limited('pw:' + ip, 6, 15 * 60 * 1000)) return fail(429, 'Too many attempts. Try again later.');
      let b = {};
      try { b = await req.json(); } catch { /* empty */ }
      if (!(await auth.checkLogin(st, b.current))) return fail(401, 'Your current password is not right.');
      const pw = String(b.next || '');
      if (pw.length < 8) return fail(400, 'Use at least 8 characters.');
      if (pw === auth.DEFAULT_PASSWORD || pw === b.current) return fail(400, 'Choose a new password that is different.');
      await auth.setPassword(st, pw);
      return json({ ok: true }, 200, { 'Set-Cookie': auth.sessionCookie(await auth.makeToken(st, false), secure) });
    }
    if (session.tmp) return fail(403, 'Choose your own password first.');

    if (rest[0] === 'health') {
      const e = process.env;
      return json({
        passwordChanged: !(await auth.passwordIsDefault(st)), publish: !!e.BUILD_HOOK_URL,
        email: !!(e.RESEND_API_KEY && e.NOTIFY_EMAIL), webhook: !!e.LEAD_WEBHOOK_URL,
      });
    }
    return await adminRoute(req, method, rest, url);
  } catch (err) {
    console.error('api error', err);
    if (url.searchParams.get('debug') === '1') return json({ error: 'Server error', reason: String(err && err.message || err).slice(0, 300) }, 500);
    return fail(500, 'Something went wrong on the server. Please try again.');
  }
}
