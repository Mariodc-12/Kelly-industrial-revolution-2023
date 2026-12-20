import crypto from 'node:crypto';

export const DEFAULT_PASSWORD = 'kelly-change-me';
const DAY = 24 * 3600 * 1000;
const b64 = (b) => Buffer.from(b).toString('base64url');

// auth document in the store: { secret, salt, hash } (hash only once the owner has chosen a password)
export async function getAuthDoc(st) {
  let doc = await st.getJSON('auth');
  if (!doc || !doc.secret) {
    doc = { ...(doc || {}), secret: process.env.ADMIN_SECRET || crypto.randomBytes(32).toString('hex') };
    await st.setJSON('auth', doc);
  }
  return doc;
}
const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

// returns 'ok' (owner's own password), 'temp' (still the starting password) or false
export async function checkLogin(st, input) {
  const doc = await getAuthDoc(st);
  if (doc.hash) return eq(scrypt(input, doc.salt), doc.hash) ? 'ok' : false;
  if (process.env.ADMIN_PASSWORD) return eq(sha(input), sha(process.env.ADMIN_PASSWORD)) ? 'ok' : false;
  return eq(sha(input), sha(DEFAULT_PASSWORD)) ? 'temp' : false;
}
export async function setPassword(st, pw) {
  const doc = await getAuthDoc(st);
  doc.salt = crypto.randomBytes(16).toString('hex');
  doc.hash = scrypt(pw, doc.salt);
  await st.setJSON('auth', doc);
}
export async function passwordIsDefault(st) {
  const doc = await getAuthDoc(st);
  return !doc.hash && !process.env.ADMIN_PASSWORD;
}

const sign = (doc, data) => crypto.createHmac('sha256', doc.secret).update(data).digest('base64url');
export async function makeToken(st, tmp, days = 14) {
  const doc = await getAuthDoc(st);
  const body = b64(JSON.stringify({ exp: Date.now() + days * DAY, tmp: !!tmp, pv: (doc.hash || '').slice(0, 8) }));
  return body + '.' + sign(doc, body);
}
// returns { tmp } when valid, otherwise null
export async function verifyToken(st, token) {
  if (!token) return null;
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return null;
  const doc = await getAuthDoc(st);
  if (!eq(sig, sign(doc, body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp <= Date.now() || (p.pv || '') !== (doc.hash || '').slice(0, 8)) return null;
    return { tmp: !!p.tmp };
  } catch { return null; }
}

export function cookieFrom(req) {
  const m = /(?:^|;\s*)kir_admin=([^;]+)/.exec(req.headers.get('cookie') || '');
  return m ? m[1] : '';
}
export const sessionCookie = (token, secure) =>
  `kir_admin=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${14 * 86400}${secure ? '; Secure' : ''}`;
export const clearCookie = (secure) => `kir_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;

// best-effort, per function instance
const buckets = new Map();
export function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { buckets.set(key, arr); return true; }
  arr.push(now); buckets.set(key, arr);
  if (buckets.size > 5000) buckets.clear();
  return false;
}
export function clearLimits() { buckets.clear(); }
