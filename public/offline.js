const bucket = 'vianu-wallet-v1',
  keyUrl = (id) => location.origin + '/__device_vault/' + id,
  enc = new TextEncoder();
const hex = (a) => Array.from(a, (v) => v.toString(16).padStart(2, '0')).join('');
const buf = (s) => Uint8Array.from(s.match(/../g), (b) => parseInt(b, 16));
async function key(pass, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
    k,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function keepOffline(f, pass) {
  if (pass.length < 10) throw Error('Use uma senha local com pelo menos 10 caracteres.');
  if (!('caches' in window) || !navigator.serviceWorker)
    throw Error('Este navegador não oferece a carteira offline.');
  await navigator.serviceWorker.ready;
  const staticCache = await caches.open('vianu-shell-v1');
  if (!(await staticCache.match('/offline.html')))
    throw Error('A tela offline ainda não foi instalada. Tente novamente.');
  const response = await fetch('/api/files/' + f.id + '?offline=1');
  if (!response.ok) throw Error('O original está indisponível.');
  const data = new Uint8Array(await response.arrayBuffer()),
    meta = enc.encode(JSON.stringify({ name: f.name, type: f.mime })),
    payload = new Uint8Array(4 + meta.length + data.length);
  new DataView(payload.buffer).setUint32(0, meta.length);
  payload.set(meta, 4);
  payload.set(data, 4 + meta.length);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), payload);
  await (
    await caches.open(bucket)
  ).put(
    keyUrl(f.id),
    new Response(bytes, {
      headers: { 'x-version': String(f.version), 'x-salt': hex(salt), 'x-iv': hex(iv) },
    }),
  );
}
export async function hasOffline(id, version) {
  if (!('caches' in window)) return false;
  const cache = await caches.open(bucket),
    r = await cache.match(keyUrl(id));
  if (!r) return false;
  if (Number(r.headers.get('x-version') || 1) === version) return true;
  await cache.delete(keyUrl(id));
  return false;
}
export async function removeOffline(id) {
  if ('caches' in window) await (await caches.open(bucket)).delete(keyUrl(id));
}
export async function clearOffline() {
  if ('caches' in window) await caches.delete(bucket);
}
export async function unlock(pass) {
  const c = await caches.open(bucket),
    files = [];
  for (const req of await c.keys()) {
    const r = await c.match(req);
    try {
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: buf(r.headers.get('x-iv')) },
        await key(pass, buf(r.headers.get('x-salt'))),
        await r.arrayBuffer(),
      );
      const n = new DataView(plain).getUint32(0);
      const m = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + n)));
      files.push({
        ...m,
        url: URL.createObjectURL(new Blob([plain.slice(4 + n)], { type: m.type })),
      });
    } catch {}
  }
  return files;
}
