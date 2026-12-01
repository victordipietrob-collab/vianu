import { all, first, run, query, changes, stamp, uid, str, need, statusError } from './catalog.js';
import { adminRole } from './auth.js';
const access = {
  metrics: ['Operações', 'Financeiro', 'Técnico'],
  plans: ['Financeiro'],
  users: ['Suporte', 'Operações'],
  cms: ['Conteúdo', 'Marketing'],
  tickets: ['Suporte', 'Operações'],
  audit: ['Técnico'],
};
export const allowed = (role, area) =>
  role === 'Superadministrador' || access[area]?.includes(role);
export async function adminData(env, u) {
  const role = adminRole(env, u);
  if (!role) statusError(403, 'Acesso administrativo restrito.');
  const r = { role };
  if (allowed(role, 'metrics')) {
    r.metrics = await first(
      env,
      `SELECT (SELECT count(*) FROM users) contas,(SELECT count(*) FROM trips) viagens,(SELECT count(*) FROM users WHERE seen>=datetime('now','-30 days')) ativos,(SELECT count(*) FROM payments WHERE plan='pass') passes,(SELECT count(*) FROM users WHERE plus_until>strftime('%Y-%m-%dT%H:%M:%SZ','now')) assinantes,(SELECT coalesce(sum(amount),0) FROM payments) receita,(SELECT coalesce(sum(bytes),0) FROM files) bytes,(SELECT coalesce(sum(count),0) FROM usage) ia`,
    );
  }
  if (allowed(role, 'metrics')) {
    r.funnel = await all(env, 'SELECT event,count(*) sessions FROM journey_events GROUP BY event');
    r.journeyStats = await first(
      env,
      `SELECT count(*) saved,avg((e.created-s.created)/60000.0) minutes,avg((SELECT count(*) FROM json_each(j.payload,'$.draft.decisions') WHERE value='yes')) choices FROM journey_events e JOIN journey_events s ON s.session=e.session AND s.event='onboarding_started' JOIN journey_versions j ON j.origin=e.session WHERE e.event='guest_trip_migrated'`,
    );
    r.journeyPaid = await first(
      env,
      `SELECT count(DISTINCT j.author) converted FROM journey_versions j JOIN journey_events e ON e.session=j.origin AND e.event='guest_trip_migrated' JOIN payments p ON p.uid=j.author AND p.created>=j.created`,
    );
  }
  if (allowed(role, 'plans')) r.plans = await all(env, 'SELECT * FROM plans ORDER BY price');
  if (allowed(role, 'users'))
    r.users = await all(
      env,
      'SELECT id,name,email,created,seen,suspended,plus_until FROM users ORDER BY created DESC LIMIT 200',
    );
  if (allowed(role, 'cms')) {
    r.content = await all(env, 'SELECT * FROM content ORDER BY city');
    r.drafts = await all(env, 'SELECT * FROM drafts ORDER BY slug');
  }
  if (allowed(role, 'tickets'))
    r.tickets = await all(env, 'SELECT * FROM support ORDER BY created DESC LIMIT 100');
  if (allowed(role, 'audit'))
    r.audit = await all(env, 'SELECT * FROM audit ORDER BY created DESC LIMIT 100');
  return r;
}
export async function adminWrite(env, u, area, b) {
  if (!allowed(adminRole(env, u), area)) statusError(403, 'Permissão administrativa insuficiente.');
  const target = str(b.id, 120),
    stmts = [];
  let action = area;
  if (area === 'plans') {
    need(['free', 'pass', 'plus'].includes(target), 'Plano inválido.');
    const vals = ['price', 'trips', 'docs', 'people', 'ai', 'days', 'storage'].map((k) =>
      Number(b[k]),
    );
    need(
      vals.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000000) &&
        vals[1] > 0 &&
        vals[3] > 0 &&
        (target === 'free' ? vals[0] === 0 : vals[0] > 0),
      'Parâmetros inválidos.',
    );
    stmts.push(
      query(
        env,
        'UPDATE plans SET price=?,trips=?,docs=?,people=?,ai=?,days=?,storage=? WHERE code=?',
        ...vals,
        target,
      ),
    );
  } else if (area === 'users') {
    need(
      target !== u.id && (await first(env, 'SELECT id FROM users WHERE id=?', target)),
      'Conta inválida para a operação.',
    );
    need(['suspender', 'reativar', 'revogar'].includes(b.action), 'Ação inválida.');
    action = b.action;
    if (b.action !== 'revogar')
      stmts.push(
        query(
          env,
          'UPDATE users SET suspended=? WHERE id=?',
          b.action === 'suspender' ? 1 : 0,
          target,
        ),
      );
    if (b.action !== 'reativar') stmts.push(query(env, 'DELETE FROM sessions WHERE uid=?', target));
  } else if (area === 'tickets') {
    need(['Aberto', 'Em atendimento', 'Resolvido'].includes(b.status), 'Status inválido.');
    stmts.push(query(env, 'UPDATE support SET status=? WHERE id=?', b.status, target));
  } else if (area === 'cms') {
    need(/^[a-z0-9-]{1,80}$/.test(target), 'Slug inválido.');
    const v = {
      city: str(b.city, 100),
      country: str(b.country, 100),
      intro: str(b.intro, 600),
      stops: str(b.stops, 2000)
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
    need(v.city && v.country && v.stops.length, 'Preencha o destino e as paradas.');
    action = str(b.state);
    need(
      ['Rascunho', 'Em revisão', 'Publicado', 'Despublicado'].includes(action),
      'Estado inválido.',
    );
    stmts.push(
      query(
        env,
        'INSERT INTO drafts VALUES(?,?,?) ON CONFLICT(slug) DO UPDATE SET payload=excluded.payload,state=excluded.state',
        target,
        JSON.stringify(v),
        action,
      ),
    );
    if (action === 'Publicado')
      stmts.push(
        query(
          env,
          'INSERT INTO content VALUES(?,?,?,?,?,1,1) ON CONFLICT(slug) DO UPDATE SET city=excluded.city,country=excluded.country,intro=excluded.intro,stops=excluded.stops,published=1,revision=revision+1',
          target,
          v.city,
          v.country,
          v.intro,
          JSON.stringify(v.stops),
        ),
      );
    if (action === 'Despublicado')
      stmts.push(query(env, 'UPDATE content SET published=0 WHERE slug=?', target));
  } else statusError(400, 'Operação inválida.');
  stmts.push(
    query(env, 'INSERT INTO audit VALUES(?,?,?,?,?)', uid(), u.id, action, target, stamp()),
  );
  await env.DB.batch(stmts);
  return { ok: true };
}
