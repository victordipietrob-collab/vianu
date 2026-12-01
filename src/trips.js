import { accounts } from './accounts.js';
import {
  all,
  first,
  run,
  query,
  changes,
  stamp,
  uid,
  str,
  need,
  statusError,
  random,
  digest,
  isoDay,
  validDay,
  phase,
  cents,
  currencyCodes,
  kinds,
} from './catalog.js';
import { cleanEntry, ledger } from './fields.js';
export const membership = `SELECT t.*,CASE WHEN t.owner=? THEN 'Proprietário' ELSE m.role END AS role FROM trips t LEFT JOIN members m ON m.trip=t.id AND m.uid=? WHERE (t.owner=? OR m.uid IS NOT NULL)`;
export async function tripFor(env, user, id, access = 'read') {
  const t = await first(env, membership + ' AND t.id=?', user.id, user.id, user.id, id);
  if (!t) statusError(404, 'Viagem não encontrada.');
  if (
    (access === 'owner' && t.owner !== user.id) ||
    (access === 'write' && t.role === 'Visualizador')
  )
    statusError(403, 'Seu perfil permite apenas as ações autorizadas pelo proprietário.');
  return t;
}
export async function limits(env, t) {
  const u = await first(env, 'SELECT plus_until FROM users WHERE id=?', t.owner);
  const code = u.plus_until >= stamp() ? 'plus' : t.premium_until >= isoDay(t.tz) ? 'pass' : 'free';
  return first(env, 'SELECT * FROM plans WHERE code=?', code);
}
export async function dashboard(env, u) {
  const trips = await all(
    env,
    membership + ' ORDER BY t.archived,t.start,t.title',
    u.id,
    u.id,
    u.id,
  );
  for (const t of trips) {
    t.phase = phase(t);
    t.count = (
      await first(env, "SELECT count(*) n FROM entries WHERE trip=? AND kind='reservas'", t.id)
    ).n;
  }
  return trips;
}
export async function tripDetails(env, u, id) {
  const t = await tripFor(env, u, id);
  const entries = (
    await all(env, 'SELECT * FROM entries WHERE trip=? ORDER BY day,time,created', id)
  ).map((e) => ({ ...e, data: JSON.parse(e.data) }));
  const files = await all(
    env,
    'SELECT id,owner,name,category,day,mime,bytes,private,entry,used,archived,version FROM files WHERE trip=? AND (private=0 OR owner=?) ORDER BY day,created',
    id,
    u.id,
  );
  const members = await all(
    env,
    "SELECT m.uid,u.name,m.role FROM members m JOIN users u ON u.id=m.uid WHERE m.trip=? UNION ALL SELECT id,name,'Proprietário' FROM users WHERE id=?",
    id,
    t.owner,
  );
  const invitations =
    t.owner === u.id
      ? await all(
          env,
          'SELECT substr(token,1,16) id,role,email,expires,claimed FROM invitations WHERE trip=? ORDER BY expires DESC',
          id,
        )
      : [];
  const inbox = await all(
    env,
    'SELECT id,source,payload FROM imports WHERE trip=? AND recipient=? AND expires>?',
    t.id,
    u.email,
    Date.now(),
  );
  const feedback = await all(
    env,
    'SELECT f.*,u.name FROM feedback f JOIN entries e ON e.id=f.entry JOIN users u ON u.id=f.uid WHERE e.trip=?',
    t.id,
  );
  return {
    trip: { ...t, phase: phase(t) },
    entries,
    files,
    members,
    invitations,
    feedback,
    accounts: await accounts(env, t),
    inbox: inbox.map((x) => ({ ...x, payload: JSON.parse(x.payload) })),
    finance: ledger(entries, t),
    plan: await limits(env, t),
  };
}
function tripInput(b) {
  const title = str(b.title, 120),
    destination = str(b.destination, 200),
    start = str(b.start),
    end = str(b.end),
    tz = str(b.tz) || 'America/Sao_Paulo';
  need(title && destination, 'Informe o nome e o destino da viagem.');
  need(
    (!start && !end) || (validDay(start) && validDay(end) && start <= end),
    'Informe um período válido ou deixe ambas as datas em branco.',
  );
  try {
    isoDay(tz);
  } catch {
    statusError(400, 'Fuso horário desconhecido.');
  }
  const currency = str(b.currency) || 'BRL';
  need(currencyCodes.includes(currency), 'Moeda inválida.');
  const people = Number(b.party || 1);
  need(Number.isInteger(people) && people >= 1 && people <= 999, 'Número de viajantes inválido.');
  return [
    title,
    destination,
    str(b.cities),
    start,
    end,
    tz,
    currency,
    str(b.profile) || 'Individual',
    str(b.origin),
    people,
    str(b.cover, 80),
    cents(b.budget || 0),
  ];
}
export async function createTrip(env, u, b, options = {}) {
  const id = options.id || uid(),
    v = tripInput(b),
    plan = u.plus_until >= stamp() ? 'plus' : 'free';
  const guide = b.guide
    ? await first(env, 'SELECT * FROM content WHERE slug=? AND published=1', str(b.guide))
    : null;
  const sql = `INSERT OR IGNORE INTO trips(id,owner,title,destination,cities,start,end,tz,currency,profile,origin,party,cover,budget) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (?<>'' AND ?<?) OR (SELECT COUNT(*) FROM trips WHERE owner=? AND archived=0 AND (end='' OR end>=?) AND premium_until<?)<(SELECT trips FROM plans WHERE code=?)`;
  const today = isoDay(v[5]),
    stmts = [query(env, sql, id, u.id, ...v, v[4], v[4], today, u.id, today, today, plan)];
  if (guide)
    for (const stop of JSON.parse(guide.stops))
      stmts.push(
        query(
          env,
          "INSERT INTO entries SELECT ?,?,?, 'roteiro',?,?,'',?,1,? WHERE EXISTS(SELECT 1 FROM trips WHERE id=?)",
          uid(),
          id,
          u.id,
          stop,
          v[3],
          JSON.stringify({
            category: 'Passeio',
            notes: 'Sugestão editorial. Confirme horários e disponibilidade.',
            address: stop + ', ' + guide.city,
          }),
          stamp(),
          id,
        ),
      );
  if (options.extra) stmts.push(...options.extra(id));
  const r = await env.DB.batch(stmts);
  if (
    !changes(r[0]) &&
    !(options.id && (await first(env, 'SELECT id FROM trips WHERE owner=? AND id=?', u.id, id)))
  )
    statusError(
      409,
      'Seu plano atingiu o limite de viagens ativas. Arquive uma viagem para abrir espaço.',
    );
  return { id };
}
export async function updateTrip(env, u, id, b) {
  const t = await tripFor(env, u, id, 'owner'),
    v = tripInput(b);
  if (
    v[6] !== t.currency &&
    (await first(
      env,
      "SELECT 1 AS n FROM entries WHERE trip=? AND kind IN ('reservas','financeiro','acertos','roteiro') LIMIT 1",
      id,
    ))
  )
    statusError(409, 'A moeda de uma viagem com lançamentos precisa ser preservada.');
  const activeLimit = await first(
    env,
    'SELECT trips FROM plans WHERE code=?',
    u.plus_until >= stamp() ? 'plus' : 'free',
  );
  const today = isoDay(t.tz),
    archive = b.archived ? 1 : 0;
  const r = await run(
    env,
    `UPDATE trips SET title=?,destination=?,cities=?,start=?,end=?,tz=?,currency=?,profile=?,origin=?,party=?,cover=?,budget=?,archived=?,revision=revision+1 WHERE id=? AND revision=? AND (?=1 OR (?<>'' AND ?<?) OR premium_until>=? OR (SELECT count(*) FROM trips WHERE owner=? AND id<>? AND archived=0 AND (end='' OR end>=?) AND premium_until<?)<?)`,
    ...v,
    archive,
    id,
    Number(b.revision) || 0,
    archive,
    v[4],
    v[4],
    today,
    today,
    u.id,
    id,
    today,
    today,
    activeLimit.trips,
  );
  if (!changes(r))
    statusError(
      409,
      'A edição conflitou com outra alteração ou excedeu o limite de viagens. Recarregue a viagem.',
    );
  return { id };
}
export async function saveEntry(env, u, t, kind, b, id) {
  need(kinds[kind], 'Módulo inválido.');
  const clean = cleanEntry(kind, b, t),
    previous = id
      ? await first(env, 'SELECT * FROM entries WHERE trip=? AND kind=? AND id=?', t.id, kind, id)
      : null;
  if (id && !previous) statusError(404, 'Registro não encontrado.');
  if (previous && JSON.parse(previous.data).locked && !b.confirmLocked)
    statusError(409, 'Confirme a alteração do compromisso fixo.');
  if (clean.data.account)
    need(
      await first(
        env,
        'SELECT id FROM accounts WHERE trip=? AND id=? AND currency=?',
        t.id,
        clean.data.account,
        clean.data.currency,
      ),
      'A conta deve pertencer à viagem e utilizar a moeda original da despesa.',
    );
  if (clean.data.reservation)
    need(
      await first(
        env,
        "SELECT id FROM entries WHERE id=? AND trip=? AND kind='reservas'",
        clean.data.reservation,
        t.id,
      ),
      'Reserva vinculada inválida.',
    );
  if (kind === 'reservas' && clean.data.reference && !b.allowDuplicate) {
    const dupe = await first(
      env,
      "SELECT id FROM entries WHERE trip=? AND kind=? AND lower(json_extract(data,'$.reference'))=lower(?) AND lower(json_extract(data,'$.provider'))=lower(?) AND id<>?",
      t.id,
      kind,
      clean.data.reference,
      clean.data.provider,
      id || '',
    );
    if (dupe) return { duplicate: dupe.id };
  }
  const values = [clean.title, clean.day, clean.time, JSON.stringify(clean.data)];
  if (id) {
    if (
      !changes(
        await run(
          env,
          'UPDATE entries SET title=?,day=?,time=?,data=?,revision=revision+1 WHERE id=? AND trip=? AND revision=?',
          ...values,
          id,
          t.id,
          Number(b.revision) || 0,
        ),
      )
    )
      statusError(409, 'Outra pessoa editou este registro. Recarregue antes de continuar.');
  } else {
    id = uid();
    await run(
      env,
      'INSERT INTO entries VALUES(?,?,?,?,?,?,?,?,1,?)',
      id,
      t.id,
      u.id,
      kind,
      ...values,
      stamp(),
    );
  }
  return { id };
}
export async function removeEntry(env, t, id, b) {
  const e = await first(env, 'SELECT * FROM entries WHERE id=? AND trip=?', id, t.id);
  if (!e) statusError(404, 'Registro não encontrado.');
  need(b.confirm === true, 'Confirme a exclusão.');
  if (JSON.parse(e.data).locked) need(b.confirmLocked, 'Confirme a exclusão do compromisso fixo.');
  if (
    !changes(
      await run(
        env,
        'DELETE FROM entries WHERE id=? AND trip=? AND revision=?',
        id,
        t.id,
        Number(b.revision) || 0,
      ),
    )
  )
    statusError(409, 'Registro alterado. Recarregue a página.');
  return { ok: true };
}
export async function invite(env, u, t, b) {
  const role = str(b.role),
    email = str(b.email, 254).toLowerCase();
  need(['Editor', 'Visualizador'].includes(role), 'Perfil inválido.');
  const max = (await limits(env, t)).people,
    token = random();
  if (
    !changes(
      await run(
        env,
        'INSERT INTO invitations SELECT ?,?,?,?,?,?,NULL WHERE (SELECT count(*) FROM members WHERE trip=?)+1<?',
        await digest(token),
        t.id,
        u.id,
        email,
        role,
        Date.now() + 7 * 86400000,
        t.id,
        max,
      ),
    )
  )
    statusError(409, 'Limite de participantes atingido.');
  return { token };
}
export async function claim(env, u, b) {
  const token = await digest(str(b.token)),
    now = Date.now();
  const inv = await first(
    env,
    'SELECT * FROM invitations WHERE token=? AND claimed IS NULL AND expires>?',
    token,
    now,
  );
  if (inv?.email && !u.email_verified)
    statusError(403, 'Entre com um link enviado por e-mail para comprovar o endereço do convite.');
  if (!inv || (inv.email && inv.email !== u.email))
    statusError(404, 'Convite inválido ou expirado para esta conta.');
  const t = await first(env, 'SELECT * FROM trips WHERE id=?', inv.trip);
  if (t.owner === u.id) statusError(409, 'Você já é proprietário desta viagem.');
  if (await first(env, 'SELECT uid FROM members WHERE trip=? AND uid=?', t.id, u.id))
    return { id: t.id };
  const max = (await limits(env, t)).people;
  const r = await env.DB.batch([
    query(
      env,
      `INSERT OR IGNORE INTO members SELECT trip,?,role FROM invitations WHERE token=? AND claimed IS NULL AND expires>? AND (SELECT count(*) FROM members WHERE trip=?)+1<?`,
      u.id,
      token,
      now,
      t.id,
      max,
    ),
    query(
      env,
      'UPDATE invitations SET claimed=? WHERE token=? AND claimed IS NULL AND EXISTS(SELECT 1 FROM members WHERE trip=? AND uid=?)',
      u.id,
      token,
      t.id,
      u.id,
    ),
  ]);
  if (!changes(r[0]))
    statusError(409, 'Convite utilizado, revogado ou limite de participantes atingido.');
  return { id: t.id };
}
