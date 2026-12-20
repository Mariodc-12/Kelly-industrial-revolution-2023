// Storage abstraction. Production uses Netlify Blobs; tests and local runs use memory.
const mem = new Map();

function memoryStore() {
  return {
    async getJSON(k) { const v = mem.get(k); return v && v.json !== undefined ? structuredClone(v.json) : null; },
    async setJSON(k, v) { mem.set(k, { json: structuredClone(v) }); },
    async getBin(k) { const v = mem.get(k); return v && v.bin ? { data: v.bin, type: v.type } : null; },
    async setBin(k, data, type) { mem.set(k, { bin: Buffer.from(data), type }); },
    async del(k) { mem.delete(k); },
    async list(prefix) { return [...mem.keys()].filter((k) => k.startsWith(prefix)).sort(); },
  };
}

async function blobStore() {
  const { getStore } = await import('@netlify/blobs');
  const s = getStore({ name: 'kir', consistency: 'strong' });
  return {
    async getJSON(k) { return (await s.get(k, { type: 'json' })) ?? null; },
    async setJSON(k, v) { await s.setJSON(k, v); },
    async getBin(k) {
      const r = await s.getWithMetadata(k, { type: 'arrayBuffer' });
      return r && r.data ? { data: Buffer.from(r.data), type: (r.metadata && r.metadata.type) || 'application/octet-stream' } : null;
    },
    async setBin(k, data, type) { await s.set(k, data, { metadata: { type } }); },
    async del(k) { await s.delete(k); },
    async list(prefix) {
      const keys = [];
      for await (const page of s.list({ prefix, paginate: true })) for (const b of page.blobs) keys.push(b.key);
      return keys.sort();
    },
  };
}

let cached;
export async function getStoreInstance() {
  if (!cached) cached = process.env.KIR_STORE === 'memory' ? memoryStore() : await blobStore();
  return cached;
}
export function resetMemoryStore() { mem.clear(); }
