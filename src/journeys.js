import {
  first,
  query,
  run,
  all,
  uid,
  stamp,
  random,
  digest,
  str,
  need,
  statusError,
  validDay,
  currencyCodes,
} from './catalog.js';
import { createTrip } from './trips.js';
import { throttle } from './auth.js';
import { generateJourney, totalNights, interests } from '../public/journey-engine.js';
import { experiences } from '../public/experiences.js';
import { lookupCity } from './journey-cities.js';
const age = 7 * 86400000;
const events = [
  'onboarding_started',
  'destination_searched',
  'destination_selected',
  'additional_destination_added',
  'dates_selected',
  'traveler_profile_selected',
  'preferences_completed',
  'discover_started',
  'experience_accepted',
  'experience_rejected',
  'experience_saved',
  'experience_details_opened',
  'discover_completed',
  'itinerary_generation_started',
  'itinerary_generation_completed',
  'itinerary_generation_failed',
  'itinerary_preview_viewed',
  'signup_started',
  'guest_trip_migrated',
  'first_trip_saved',
  'return_visit',
];
const cookie = (req) =>
  (req.headers.get('cookie') || '').match(/(?:^|;\s*)vianu_journey=([a-f0-9]{64})(?:;|$)/)?.[1];
async function session(req, env) {
  const t = cookie(req);
  return t
    ? first(
        env,
        'SELECT * FROM guest_journeys WHERE token=? AND expires>?',
        await digest(t),
        Date.now(),
      )
    : null;
}
export async function guest(req, env, action, b) {
  let s = await session(req, env);
  if (action === 'begin') {
    if (s && s.draft === b.id) return Response.json({ id: s.draft, expires: s.expires });
    await throttle(
      env,
      'guest:' + (env.LOCAL ? env.peer : req.headers.get('cf-connecting-ip') || 'edge'),
      60,
      3600,
    );
    const token = random(),
      id = uid(),
      expires = Date.now() + age;
    await run(env, 'DELETE FROM guest_journeys WHERE expires<?', Date.now());
    await run(
      env,
      'INSERT INTO guest_journeys(token,draft,started,expires) VALUES(?,?,?,?)',
      await digest(token),
      id,
      Date.now(),
      expires,
    );
    return Response.json(
      { id, expires },
      {
        headers: {
          'Set-Cookie':
            'vianu_journey=' +
            token +
            '; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800' +
            (new URL(req.url).protocol === 'https:' ? '; Secure' : ''),
        },
      },
    );
  }
  if (!s || s.draft !== b.id)
    statusError(403, 'Esta sessão de planejamento expirou. Reabra o planejador.');
  if (action === 'event') {
    need(b.consent === true && events.includes(b.event), 'Evento inválido.');
    await run(
      env,
      'INSERT OR IGNORE INTO journey_events VALUES(?,?,?)',
      s.draft,
      b.event,
      Date.now(),
    );
    return Response.json({ ok: true });
  }
  statusError(404, 'Operação desconhecida.');
}
function checked(b) {
  need(
    Array.isArray(b.cities) && b.cities.length > 0 && b.cities.length <= 12,
    'Escolha entre 1 e 12 cidades.',
  );
  const cities = b.cities.map((x) => lookupCity(str(x.id)));
  need(
    cities.every(Boolean) && new Set(cities.map((c) => c.id)).size === cities.length,
    'Destino inválido ou repetido.',
  );
  const start = str(b.start, 10),
    end = str(b.end, 10);
  need((!start && !end) || (validDay(start) && validDay(end) && end >= start), 'Confira as datas.');
  const adults = Number(b.adults),
    kids = Number(b.kids);
  need(
    Number.isInteger(adults) &&
      adults >= 1 &&
      Number.isInteger(kids) &&
      kids >= 0 &&
      adults + kids <= 99,
    'Confira os viajantes.',
  );
  const valid = (c) => cities.some((p) => p.id === c),
    ids = new Set(experiences.filter((e) => valid(e.cityId)).map((e) => e.id));
  const decisions = Object.fromEntries(
      Object.entries(b.decisions || {}).filter(
        ([k, v]) => ids.has(k) && ['yes', 'no', 'maybe'].includes(v),
      ),
    ),
    must = Object.fromEntries(
      Object.keys(decisions)
        .filter((k) => b.must?.[k] && decisions[k] === 'yes')
        .map((k) => [k, true]),
    );
  const fixed = (Array.isArray(b.fixed) ? b.fixed : []).slice(0, 30).map((f) => {
    const d = {
      id: str(f.id, 64),
      title: str(f.title, 100),
      type: str(f.type, 40),
      cityId: str(f.cityId),
      day: Number(f.day),
      time: str(f.time),
      finish: str(f.finish),
    };
    need(
      d.id &&
        d.title &&
        valid(d.cityId) &&
        Number.isInteger(d.day) &&
        d.day >= 1 &&
        [d.time, d.finish].every((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) &&
        d.finish > d.time,
      'Confira as reservas.',
    );
    return d;
  });
  const stays = Object.fromEntries(cities.map((c) => [c.id, Number(b.stays?.[c.id])]));
  need(
    Object.values(stays).every((n) => Number.isInteger(n) && n >= 0 && n <= 365),
    'Distribuição de noites inválida.',
  );
  return {
    cities,
    adults,
    kids,
    start,
    end,
    approx: Number(b.approx) || 4,
    stays,
    modes: Object.fromEntries(cities.map((c) => [c.id, str(b.modes?.[c.id], 40)])),
    decisions,
    must,
    fixed,
    profile: str(b.profile, 60),
    pace: str(b.pace, 60),
    budget: str(b.budget, 16),
    tier: str(b.tier, 50),
    curiosity: str(b.curiosity, 60),
    transport: str(b.transport, 70),
    special: (b.special || []).slice(0, 9).map((s) => str(s, 60)),
    interests: (b.interests || []).filter((x) => interests.includes(x)),
    title: str(b.title, 120),
  };
}
export async function migrate(req, env, u, b) {
  const s = await session(req, env);
  if (!s || s.draft !== b.id || (s.owner && s.owner !== u.id))
    statusError(403, 'Este rascunho não está disponível para esta conta.');
  if (s.trip) return { id: s.trip };
  const d = checked(b),
    plan = generateJourney(d, experiences),
    firstCity = d.cities[0],
    id = (await digest('journey|' + s.draft)).slice(0, 32);
  const entryData = plan.days.flatMap((day) =>
    day.items.map((i) => ({
      kind: i.fixed ? 'reservas' : 'roteiro',
      title: i.title,
      day: day.day,
      time: i.time,
      data: {
        category: i.fixed
          ? {
              Chegada: 'Voo',
              Partida: 'Voo',
              Hospedagem: 'Hospedagem',
              Restaurante: 'Restaurante',
              'Aluguel de carro': 'Aluguel de carro',
            }[i.type] || 'Outros'
          : 'Passeio',
        city: day.city,
        finishTime: i.finish,
        lat: i.lat == null ? '' : String(i.lat),
        lon: i.lon == null ? '' : String(i.lon),
        address: i.lat == null ? '' : i.title + ', ' + day.city,
        locked: !!i.fixed,
        status: i.fixed ? 'Confirmada' : '',
        notes: i.fixed
          ? 'Reserva informada pelo viajante.'
          : 'Horário proposto. Confira abertura e deslocamento.',
        journeyItem: i.id,
        relativeDay: day.number,
      },
    })),
  );
  const options = {
    id,
    extra: (tripId) => {
      const authorized =
          ' EXISTS(SELECT 1 FROM trips WHERE id=? AND owner=?) AND EXISTS(SELECT 1 FROM guest_journeys WHERE draft=? AND trip IS NULL AND expires>?)',
        args = [tripId, u.id, s.draft, Date.now()];
      const statements = entryData.map((e) =>
        query(
          env,
          'INSERT INTO entries SELECT ?,?,?,?,?,?,?,?,1,? WHERE ' + authorized,
          uid(),
          tripId,
          u.id,
          e.kind,
          e.title,
          e.day,
          e.time,
          JSON.stringify(e.data),
          stamp(),
          ...args,
        ),
      );
      statements.push(
        query(
          env,
          'INSERT OR IGNORE INTO discover_choices SELECT ?,?,j.key,j.value FROM json_each(?) j WHERE ' +
            authorized,
          tripId,
          u.id,
          JSON.stringify(d.decisions),
          ...args,
        ),
      );
      if (b.analytics === true)
        statements.push(
          query(
            env,
            "INSERT OR IGNORE INTO journey_events SELECT ?,'guest_trip_migrated',? WHERE " +
              authorized,
            s.draft,
            Date.now(),
            ...args,
          ),
        );
      const snapshots = (Array.isArray(b.previous) ? b.previous : []).slice(-4).map((raw) => {
        const draft = checked(raw);
        return { draft, plan: generateJourney(draft, experiences) };
      });
      snapshots.push({ draft: d, plan });
      for (const [i, snapshot] of snapshots.entries())
        statements.push(
          query(
            env,
            'INSERT INTO journey_versions SELECT ?,?,?,?,?,?,? WHERE ' + authorized,
            uid(),
            tripId,
            u.id,
            i + 1,
            JSON.stringify(snapshot),
            stamp(),
            b.analytics === true && i === snapshots.length - 1 ? s.draft : null,
            ...args,
          ),
        );
      statements.push(
        query(
          env,
          'UPDATE guest_journeys SET owner=?,trip=? WHERE draft=? AND trip IS NULL AND EXISTS(SELECT 1 FROM trips WHERE id=? AND owner=?)',
          u.id,
          tripId,
          s.draft,
          tripId,
          u.id,
        ),
      );
      return statements;
    },
  };
  const r = await createTrip(
    env,
    u,
    {
      title: plan.title,
      destination: firstCity.name,
      cities: d.cities
        .slice(1)
        .map((c) => c.name)
        .join(' → '),
      start: d.start,
      end: d.end,
      tz: firstCity.tz,
      currency: currencyCodes.includes(firstCity.currency) ? firstCity.currency : 'BRL',
      profile: d.profile,
      party: d.adults + d.kids,
      budget: d.budget || 0,
      cover: firstCity.photo || '',
    },
    options,
  );
  const claimed = await first(env, 'SELECT owner,trip FROM guest_journeys WHERE draft=?', s.draft);
  if (claimed?.owner !== u.id || claimed.trip !== id)
    statusError(409, 'O rascunho já foi salvo em outra sessão.');
  return r;
}
export async function recordDiscovery(env, u, t, b) {
  const x = experiences.find((e) => e.id === b.id);
  need(x && ['yes', 'maybe', 'no', 'clear'].includes(b.choice), 'Escolha inválida.');
  if (b.choice === 'clear')
    await run(
      env,
      'DELETE FROM discover_choices WHERE trip=? AND uid=? AND experience=?',
      t.id,
      u.id,
      x.id,
    );
  else
    await run(
      env,
      'INSERT INTO discover_choices VALUES(?,?,?,?) ON CONFLICT(trip,uid,experience) DO UPDATE SET choice=excluded.choice',
      t.id,
      u.id,
      x.id,
      b.choice,
    );
  return { ok: true };
}
export async function journeyInfo(env, u, t) {
  const v = await first(
    env,
    'SELECT payload FROM journey_versions WHERE trip=? ORDER BY generation DESC LIMIT 1',
    t.id,
  );
  return {
    version: v
      ? {
          cities: JSON.parse(v.payload).draft.cities,
          dayCities: Object.fromEntries(
            JSON.parse(v.payload)
              .plan.days.filter((day) => day.day)
              .map((day) => [day.day, day.cityId]),
          ),
        }
      : null,
    versions: await all(
      env,
      "SELECT generation,json_extract(payload,'$.plan.title') title,json_extract(payload,'$.plan.visits') visits FROM journey_versions WHERE trip=? AND author=? ORDER BY generation DESC",
      t.id,
      u.id,
    ),
    choices: await all(
      env,
      'SELECT experience,choice FROM discover_choices WHERE trip=? AND uid=?',
      t.id,
      u.id,
    ),
    matches: await all(
      env,
      "SELECT d.experience,count(*) votes FROM discover_choices d WHERE d.trip=? AND d.choice='yes' AND (d.uid=? OR EXISTS(SELECT 1 FROM members WHERE trip=d.trip AND uid=d.uid)) GROUP BY experience HAVING count(*)>=2",
      t.id,
      t.owner,
    ),
  };
}

export async function addDiscovery(env, u, t, b) {
  const e = experiences.find((x) => x.id === b.id);
  need(e, 'Experiência desconhecida.');
  const c = lookupCity(e.cityId),
    id = (await digest('descobrir|' + t.id + '|' + e.id)).slice(0, 32);
  const day = str(b.day, 10),
    time = str(b.time, 5);
  need(
    (!day && !time) ||
      (validDay(day) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
        (!t.start || (day >= t.start && day <= t.end))),
    'Escolha data e horário dentro da viagem.',
  );
  const start = time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : 0,
    end = start + e.minutes;
  need(!time || end < 1440, 'Escolha um horário mais cedo.');
  const finish = time
    ? String(Math.floor(end / 60)).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0')
    : '';
  const data = {
    category: 'Passeio',
    finishTime: finish,
    journeyItem: e.id,
    lat: String(e.lat),
    lon: String(e.lon),
    address: e.title + ', ' + c.name,
    city: c.name,
    notes: 'Escolhida em Descobrir. Defina a data e o horário.',
  };
  const result = await run(
    env,
    `INSERT OR IGNORE INTO entries SELECT ?,?,?,'roteiro',?,?,?,?,1,? WHERE NOT EXISTS(SELECT 1 FROM entries WHERE trip=? AND json_extract(data,'$.journeyItem')=?) AND (?='' OR NOT EXISTS(SELECT 1 FROM entries WHERE trip=? AND day=? AND kind IN ('reservas','roteiro') AND time<>'' AND time<? AND coalesce(nullif(json_extract(data,'$.finishTime'),''),strftime('%H:%M',time,'+1 minute'))>? AND coalesce(json_extract(data,'$.status'),'')<>'Cancelada'))`,
    id,
    t.id,
    u.id,
    e.title,
    day,
    time,
    JSON.stringify(data),
    stamp(),
    t.id,
    e.id,
    day,
    t.id,
    day,
    finish,
    time,
  );
  if (
    !result.meta?.changes &&
    !(await first(
      env,
      "SELECT id FROM entries WHERE trip=? AND json_extract(data,'$.journeyItem')=?",
      t.id,
      e.id,
    ))
  )
    statusError(409, 'Já existe um compromisso nesse intervalo. Escolha outro horário.');
  return { ok: true };
}
