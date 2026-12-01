import {
  first,
  run,
  changes,
  digest,
  uid,
  stamp,
  str,
  need,
  statusError,
  validDay,
} from './catalog.js';
import { tripFor, limits } from './trips.js';
const allowed = {
  'application/pdf': '255044462d',
  'image/jpeg': 'ffd8ff',
  'image/png': '89504e470d0a1a0a',
  'image/webp': '52494646',
};
async function readOriginal(f) {
  const file = f.get('file');
  need(
    file && typeof file.arrayBuffer === 'function' && file.size > 0 && file.size <= 8 * 1024 * 1024,
    'Envie um arquivo de até 8 MB.',
  );
  const buf = await file.arrayBuffer(),
    bytes = new Uint8Array(buf),
    header = Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  const mime = Object.keys(allowed).find((m) => header.startsWith(allowed[m]));
  need(
    mime && (mime !== 'image/webp' || String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'),
    'Formato inválido. Use PDF, JPEG, PNG ou WEBP.',
  );
  return { file, buf, mime, hash: await digest(buf) };
}
export async function replaceOriginal(req, env, u, id) {
  const { f, t } = await fileAccess(env, u, id);
  if (t.role === 'Visualizador' || f.owner !== u.id)
    statusError(403, 'Somente o titular pode substituir o original.');
  const body = await req.formData(),
    { file, buf, mime, hash } = await readOriginal(body);
  const version = Number(body.get('version'));
  need(version === f.version, 'O arquivo mudou. Reabra as opções.');
  const key = uid(),
    p = await limits(env, t);
  await env.BUCKET.put(key, buf);
  try {
    const r = await run(
      env,
      'UPDATE files SET object_key=?,name=?,mime=?,bytes=?,hash=?,version=version+1 WHERE id=? AND version=? AND (SELECT coalesce(sum(bytes),0) FROM files WHERE trip=? AND id<>?)+?<=?',
      key,
      str(file.name, 180),
      mime,
      file.size,
      hash,
      id,
      version,
      t.id,
      id,
      file.size,
      p.storage * 1048576,
    );
    if (!changes(r)) statusError(409, 'Versão alterada ou espaço insuficiente.');
  } catch (e) {
    await env.BUCKET.delete(key);
    throw e;
  }
  await env.BUCKET.delete(f.object_key || f.id);
  return { id, version: version + 1 };
}
export async function upload(req, env, u, t) {
  const f = await req.formData(),
    { file, buf, mime, hash } = await readOriginal(f);
  const priv = f.get('private') === 'true' ? 1 : 0,
    entry = str(f.get('entry')),
    day = str(f.get('day'));
  need(!day || validDay(day), 'Data inválida.');
  if (entry)
    need(
      await first(env, 'SELECT id FROM entries WHERE trip=? AND id=?', t.id, entry),
      'Vínculo inválido.',
    );
  if (f.get('allowDuplicate') !== 'true') {
    const existing = await first(
      env,
      'SELECT id FROM files WHERE trip=? AND hash=? AND (owner=? OR private=0)',
      t.id,
      hash,
      u.id,
    );
    if (existing) return { duplicate: existing.id };
  }
  const p = await limits(env, t),
    id = uid();
  await env.BUCKET.put(id, buf);
  try {
    const res = await run(
      env,
      `INSERT INTO files(id,trip,owner,name,mime,bytes,hash,private,category,entry,day,created) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM files WHERE trip=?)<? AND (SELECT coalesce(sum(bytes),0) FROM files WHERE trip=?)+?<=?`,
      id,
      t.id,
      u.id,
      str(file.name, 180),
      mime,
      file.size,
      hash,
      priv,
      str(f.get('category') || 'Outros', 100),
      entry,
      day,
      stamp(),
      t.id,
      p.docs,
      t.id,
      file.size,
      p.storage * 1048576,
    );
    if (!changes(res)) statusError(409, 'Limite de documentos ou armazenamento atingido.');
  } catch (e) {
    await env.BUCKET.delete(id);
    throw e;
  }
  return { id };
}
export async function fileAccess(env, u, id) {
  const f = await first(env, 'SELECT * FROM files WHERE id=?', id);
  if (!f || (f.private && f.owner !== u.id)) statusError(404, 'Arquivo não encontrado.');
  const t = await tripFor(env, u, f.trip);
  return { f, t };
}
export async function original(env, u, id, download, offline = false) {
  const { f, t } = await fileAccess(env, u, id);
  if (offline && (await limits(env, t)).code === 'free')
    statusError(403, 'A carteira offline requer Trip Pass ou Plus.');
  const blob = await env.BUCKET.get(f.object_key || id);
  if (!blob) statusError(404, 'Original indisponível.');
  return new Response(blob.body, {
    headers: {
      'Content-Type': f.mime,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition':
        (download ? 'attachment' : 'inline') +
        "; filename*=UTF-8''" +
        encodeURIComponent(f.name).replaceAll("'", '%27'),
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "sandbox; default-src 'none'",
    },
  });
}
export async function fileUpdate(env, u, id, b) {
  const { f, t } = await fileAccess(env, u, id);
  if (t.role === 'Visualizador' || (f.owner !== u.id && t.owner !== u.id))
    statusError(403, 'Operação indisponível para seu perfil.');
  if (b.remove) {
    need(b.confirm === true, 'Confirme a exclusão.');
    await run(env, 'DELETE FROM files WHERE id=?', id);
    await env.BUCKET.delete(f.object_key || id);
  } else {
    if (b.entry)
      need(
        await first(env, 'SELECT id FROM entries WHERE trip=? AND id=?', t.id, b.entry),
        'Registro inválido.',
      );
    await run(
      env,
      'UPDATE files SET archived=?,used=?,entry=? WHERE id=?',
      b.archived === undefined ? f.archived : Number(!!b.archived),
      b.used === undefined ? f.used : Number(!!b.used),
      b.entry ?? f.entry,
      id,
    );
  }
  return { ok: true };
}
