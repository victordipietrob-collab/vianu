import {
  all,
  first,
  query,
  run,
  changes,
  stamp,
  uid,
  str,
  need,
  statusError,
  random,
  digest,
} from './catalog.js';
const maxAge = 60 * 60 * 24 * 14;
const emailAddress = (v) => {
  const s = str(v, 254).toLowerCase();
  need(/^[^\s@]+@[^\s@.]+(?:\.[^\s@]+)+$/.test(s), 'Confira o e-mail.');
  return s;
};
export async function throttle(env, key, limit, window) {
  const now = Math.floor(Date.now() / 1000),
    hash = await digest(key);
  const row = await first(
    env,
    `INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN start<=? THEN 1 ELSE count+1 END,start=CASE WHEN start<=? THEN excluded.start ELSE start END RETURNING count`,
    hash,
    now,
    now - window,
    now - window,
  );
  if (row.count > limit) statusError(429, 'Muitas tentativas. Tente novamente mais tarde.');
}
export async function current(req, env) {
  if (!env.LOCAL) {
    const id = req.headers.get('oai-authenticated-user-id'),
      email = req.headers.get('oai-authenticated-user-email');
    if (!id || !email) return null;
    let name = req.headers.get('oai-authenticated-user-full-name') || email.split('@')[0];
    if (req.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
      try {
        name = decodeURIComponent(name);
      } catch {}
    }
    await run(
      env,
      'INSERT INTO users(id,email,name,created,seen,email_verified) VALUES(?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen,email_verified=1',
      id,
      email.toLowerCase(),
      name,
      stamp(),
      stamp(),
    );
    return first(env, 'SELECT * FROM users WHERE id=? AND suspended=0', id);
  }
  const token = (req.headers.get('cookie') || '').match(
    /(?:^|;\s*)vianu_session=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  if (!token) return null;
  return first(
    env,
    'SELECT users.* FROM sessions JOIN users ON users.id=sessions.uid WHERE token=? AND expires>? AND suspended=0',
    await digest(token),
    Date.now(),
  );
}
export function adminRole(env, user) {
  if (!user) return '';
  // Operators provision stable account IDs outside the product.
  try {
    return JSON.parse(env.ADMIN_ROLES || '{}')[user.id] || '';
  } catch {
    return '';
  }
}
export const safeUser = (user, env) =>
  user && {
    id: user.id,
    name: user.name,
    email: user.email,
    admin: adminRole(env, user),
    plus_until: user.plus_until,
  };
function sessionCookie(req, token, age) {
  return (
    'vianu_session=' +
    token +
    '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
    age +
    (new URL(req.url).protocol === 'https:' ? '; Secure' : '')
  );
}
async function login(req, env, id) {
  const token = random();
  await env.DB.batch([
    query(
      env,
      'INSERT INTO sessions VALUES(?,?,?)',
      await digest(token),
      id,
      Date.now() + maxAge * 1000,
    ),
    query(env, 'UPDATE users SET seen=? WHERE id=?', stamp(), id),
  ]);
  return Response.json(
    { ok: true },
    { headers: { 'set-cookie': sessionCookie(req, token, maxAge) } },
  );
}
export async function sendMail(env, to, subject, text, key) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM)
    statusError(503, 'O envio de e-mail ainda precisa ser configurado.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) statusError(503, 'O serviço de e-mail está indisponível.');
}
export async function auth(req, env, op, b) {
  if (!env.LOCAL) statusError(400, 'Nesta hospedagem, use a entrada pelo ChatGPT.');
  if (op === 'logout') {
    const t = (req.headers.get('cookie') || '').match(/vianu_session=([a-f0-9]{64})/)?.[1];
    if (t) await run(env, 'DELETE FROM sessions WHERE token=?', await digest(t));
    return Response.json({ ok: true }, { headers: { 'set-cookie': sessionCookie(req, '', 0) } });
  }
  await throttle(env, 'auth:' + env.peer, 45, 900);
  if (op === 'redeem') {
    const token = await digest(str(b.token));
    const row = await first(
      env,
      'SELECT * FROM auth_tokens WHERE token=? AND expires>?',
      token,
      Date.now(),
    );
    if (!row) statusError(400, 'O link expirou ou já foi utilizado.');
    const u = await first(env, 'SELECT * FROM users WHERE email=? AND suspended=0', row.email);
    if (!u) statusError(400, 'Link inválido.');
    if (row.purpose === 'reset') {
      const hash = await password(env, b.password);
      const res = await env.DB.batch([
        query(
          env,
          'UPDATE users SET password=? WHERE id=? AND EXISTS(SELECT 1 FROM auth_tokens WHERE token=? AND expires>?)',
          hash,
          u.id,
          token,
          Date.now(),
        ),
        query(
          env,
          'DELETE FROM sessions WHERE uid=? AND EXISTS(SELECT 1 FROM auth_tokens WHERE token=?)',
          u.id,
          token,
        ),
        query(env, 'DELETE FROM auth_tokens WHERE token=?', token),
      ]);
      if (!changes(res[0])) statusError(409, 'Link já utilizado.');
    } else if (
      !changes(
        await run(env, 'DELETE FROM auth_tokens WHERE token=? AND expires>?', token, Date.now()),
      )
    )
      statusError(409, 'Link já utilizado.');
    await run(env, 'UPDATE users SET email_verified=1 WHERE id=?', u.id);
    return login(req, env, u.id);
  }
  const email = emailAddress(b.email);
  await throttle(env, 'email:' + email, 12, 900);
  let u = await first(env, 'SELECT * FROM users WHERE email=?', email);
  if (op === 'signup') {
    const hash = await password(env, b.password);
    need(str(b.name, 80), 'Informe seu nome.');
    const id = uid();
    if (
      !changes(
        await run(
          env,
          'INSERT OR IGNORE INTO users(id,email,name,password,created,seen,source) VALUES(?,?,?,?,?,?,?)',
          id,
          email,
          str(b.name, 80),
          hash,
          stamp(),
          stamp(),
          str(b.ref, 80),
        ),
      )
    )
      statusError(409, 'Este e-mail já tem uma conta.');
    return login(req, env, id);
  }
  if (op === 'login') {
    const ok = await env.checkPassword(String(b.password || '').slice(0, 256), u?.password);
    if (!ok || !u || u.suspended) statusError(401, 'E-mail ou senha incorretos.');
    return login(req, env, u.id);
  }
  if (['magic', 'reset'].includes(op)) {
    if (!env.MAIL_FROM || !env.RESEND_API_KEY || !env.PUBLIC_ORIGIN)
      statusError(503, 'O envio de links por e-mail ainda precisa ser configurado.');
    if (u && !u.suspended) {
      const token = random(),
        hash = await digest(token);
      await run(
        env,
        'INSERT INTO auth_tokens VALUES(?,?,?,?)',
        hash,
        email,
        op,
        Date.now() + 900000,
      );
      await sendMail(
        env,
        email,
        op === 'reset' ? 'Recupere sua senha Vianu' : 'Entre na Vianu',
        'Abra o link em até 15 minutos: ' + env.PUBLIC_ORIGIN + '/acesso?modo=' + op + '#' + token,
        hash,
      );
    }
    return Response.json({ message: 'Se o endereço estiver cadastrado, você receberá um link.' });
  }
  statusError(404, 'Operação desconhecida.');
}
async function password(env, p) {
  need(
    typeof p === 'string' && p.length >= 12 && p.length <= 256,
    'Use uma senha entre 12 e 256 caracteres.',
  );
  return env.hashPassword(p);
}
