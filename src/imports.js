import {
  all,
  first,
  query,
  run,
  stamp,
  uid,
  random,
  digest,
  str,
  need,
  statusError,
  hex,
  categories,
} from './catalog.js';
import { tripFor } from './trips.js';
import { cleanEntry } from './fields.js';
export const inboundReady = (env) => !!(env.MAIL_INBOUND_SECRET && env.MAIL_INBOUND_DOMAIN);
export async function inbox(env, t, u) {
  if (!inboundReady(env))
    statusError(503, 'O recebimento de e-mails precisa de um gateway configurado.');
  if (!u.email_verified) statusError(403, 'Verifique seu e-mail entrando com um link de acesso.');
  await run(
    env,
    'INSERT OR IGNORE INTO inboxes VALUES(?,?,?)',
    t.id,
    'viagem-' + random().slice(0, 24),
    u.id,
  );
  const x = await first(env, 'SELECT alias FROM inboxes WHERE trip=?', t.id);
  return { address: x.alias + '@' + env.MAIL_INBOUND_DOMAIN };
}
function partners(env) {
  try {
    return JSON.parse(env.PARTNER_KEYS || '{}');
  } catch {
    return {};
  }
}
async function authenticate(req, secret, raw) {
  if (!secret) statusError(503, 'Integração indisponível.');
  const sig = req.headers.get('vianu-signature') || '',
    ts = req.headers.get('vianu-timestamp') || '';
  if (
    !/^\d{10}$/.test(ts) ||
    Math.abs(Date.now() / 1000 - Number(ts)) > 300 ||
    !/^[a-f\d]{64}$/.test(sig)
  )
    statusError(403, 'Assinatura inválida.');
  const enc = new TextEncoder(),
    key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  if (
    !(await crypto.subtle.verify(
      'HMAC',
      key,
      Uint8Array.from(sig.match(/../g), (s) => parseInt(s, 16)),
      enc.encode(ts + '.' + raw),
    ))
  )
    statusError(403, 'Assinatura inválida.');
}
export async function receive(req, env, mode) {
  const raw = await req.text();
  need(raw.length <= 24000, 'Conteúdo muito longo.');
  const partner = str(req.headers.get('vianu-partner'), 80),
    mail = mode === 'email',
    secret = mail ? env.MAIL_INBOUND_SECRET : partners(env)[partner];
  if (!mail) need(typeof secret === 'string' && partner, 'Parceiro desconhecido.');
  await authenticate(req, secret, raw);
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    statusError(400, 'JSON inválido.');
  }
  const ext = str(b.externalId, 120),
    source = mail ? 'email' : 'partner:' + partner;
  need(ext, 'Informe externalId.');
  let trip = '',
    recipient = str(b.recipient, 254).toLowerCase(),
    draft;
  if (mail) {
    const address = str(b.to, 254).toLowerCase(),
      from = str(b.from, 254).toLowerCase();
    need(
      inboundReady(env) && address.endsWith('@' + env.MAIL_INBOUND_DOMAIN),
      'Destinatário inválido.',
    );
    const box = await first(
      env,
      'SELECT i.*,u.email,u.email_verified FROM inboxes i JOIN users u ON u.id=i.owner WHERE i.alias=?',
      address.split('@')[0],
    );
    if (!box || from !== box.email || !box.email_verified || b.senderAuthenticated !== true)
      statusError(403, 'Remetente não autorizado.');
    trip = box.trip;
    recipient = from;
    draft = {
      title: str(b.subject, 160),
      day: '',
      time: '',
      data: { category: 'Outros', notes: str(b.text, 12000) },
    };
    need(draft.title || draft.data.notes, 'Mensagem vazia.');
  } else {
    need(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient),
      'É necessário restringir a importação ao e-mail do viajante.',
    );
    const d = b.reservation || {};
    draft = {
      title: str(d.title, 160),
      day: str(d.day, 10),
      time: str(d.time, 5),
      data: {
        category: categories.includes(d.category) ? d.category : 'Outros',
        provider: str(d.provider),
        reference: str(d.reference),
        address: str(d.address),
        notes: str(d.notes, 3000),
      },
    };
    need(draft.title, 'Informe o serviço reservado.');
  }
  const id = uid(),
    token = mail ? null : await digest(secret + '\n' + ext + '\n' + recipient),
    hash = token ? await digest(token) : null;
  const existing = await first(
    env,
    'SELECT recipient,trip FROM imports WHERE source=? AND external_id=?',
    source,
    ext,
  );
  if (existing && (existing.recipient !== recipient || existing.trip !== trip))
    statusError(409, 'Identificador já utilizado.');
  await run(
    env,
    'INSERT OR IGNORE INTO imports VALUES(?,?,?,?,?,?,?,?,?)',
    id,
    source,
    ext,
    trip,
    recipient,
    hash,
    JSON.stringify(draft),
    Date.now() + 7 * 86400000,
    stamp(),
  );
  return mail
    ? { received: true }
    : { url: (env.PUBLIC_ORIGIN || new URL(req.url).origin) + '/adicionar#' + token };
}
export async function pending(env, u, token) {
  const r = await first(
    env,
    'SELECT id,source,payload FROM imports WHERE token=? AND recipient=? AND expires>?',
    await digest(str(token)),
    u.email,
    Date.now(),
  );
  if (!r || !u.email_verified)
    statusError(404, 'Importação indisponível. Entre com o e-mail verificado do destinatário.');
  return { ...r, payload: JSON.parse(r.payload) };
}
export async function acceptImport(env, u, t, b) {
  const r = await first(
    env,
    'SELECT * FROM imports WHERE id=? AND expires>?',
    str(b.importId),
    Date.now(),
  );
  if (!r || (r.trip && r.trip !== t.id) || r.recipient !== u.email || !u.email_verified)
    statusError(404, 'Importação indisponível.');
  const v = cleanEntry('reservas', b, t),
    id = r.id;
  const res = await env.DB.batch([
    query(
      env,
      "INSERT OR IGNORE INTO entries SELECT ?,?,?, 'reservas',?,?,?,?,1,? WHERE EXISTS(SELECT 1 FROM imports WHERE id=? AND expires>?)",
      id,
      t.id,
      u.id,
      v.title,
      v.day,
      v.time,
      JSON.stringify(v.data),
      stamp(),
      id,
      Date.now(),
    ),
    query(env, 'UPDATE imports SET expires=0 WHERE id=?', id),
  ]);
  if (!res[0].meta.changes) statusError(409, 'A importação já foi confirmada.');
  return { id };
}
