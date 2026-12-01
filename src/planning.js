import { all, first, query, run, need, statusError, str, validDay, stamp } from './catalog.js';
import { limits } from './trips.js';
const mins = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const hhmm = (n) =>
  String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
const position = (e) =>
  e.data.lat && e.data.lon ? [Number(e.data.lat), Number(e.data.lon)] : null;
function distance(a, b) {
  if (!a || !b) return Infinity;
  const scale = Math.cos(((a[0] + b[0]) * Math.PI) / 360);
  return (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * scale) ** 2;
}
export async function propose(env, t, b) {
  if ((await limits(env, t)).code === 'free')
    statusError(403, 'A otimização pertence ao Trip Pass e ao Vianu Plus.');
  const day = str(b.day),
    begin = str(b.begin),
    finish = str(b.finish),
    duration = Number(b.duration),
    margin = Number(b.margin);
  need(
    validDay(day) &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(begin) &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(finish) &&
      begin < finish,
    'Informe o dia e um intervalo válido.',
  );
  need(
    Number.isInteger(duration) &&
      duration >= 5 &&
      duration <= 480 &&
      Number.isInteger(margin) &&
      margin >= 0 &&
      margin <= 180,
    'Confira a duração e a margem entre visitas.',
  );
  const rows = (
    await all(
      env,
      "SELECT * FROM entries WHERE trip=? AND day=? AND kind IN ('reservas','roteiro') ORDER BY time,created",
      t.id,
      day,
    )
  ).map((r) => ({ ...r, data: JSON.parse(r.data) }));
  const fixed = rows
    .filter(
      (r) =>
        r.time && !r.data.done && !['Cancelada', 'Expirada', 'Utilizada'].includes(r.data.status),
    )
    .map((r) => ({
      start: mins(r.time),
      end:
        r.data.finishTime && r.data.finishTime > r.time
          ? mins(r.data.finishTime)
          : mins(r.time) + duration,
    }))
    .sort((a, b) => a.start - b.start);
  const queue = rows.filter(
    (r) => r.kind === 'roteiro' && !r.time && !r.data.locked && !r.data.done && !r.data.reservation,
  );
  let at = mins(begin),
    last = null;
  const result = [];
  while (queue.length) {
    const hit = fixed.find((x) => at < x.end + margin && at + duration + margin > x.start);
    if (hit) {
      at = hit.end + margin;
      continue;
    }
    if (at + duration > mins(finish)) break;
    if (last) queue.sort((a, b) => distance(last, position(a)) - distance(last, position(b)));
    const e = queue.shift();
    result.push({
      id: e.id,
      title: e.title,
      time: hhmm(at),
      end: hhmm(at + duration),
      revision: e.revision,
    });
    last = position(e) || last;
    at += duration + margin;
  }
  return { result, remaining: queue.map((r) => r.title) };
}
export async function applyProposal(env, t, b) {
  const proposal = await propose(env, t, b);
  need(Array.isArray(b.selected) && b.selected.length, 'Selecione ao menos uma alteração.');
  const approved = proposal.result.filter((r) =>
    b.selected.some((x) => x.id === r.id && x.time === r.time && x.revision === r.revision),
  );
  if (approved.length !== b.selected.length)
    statusError(409, 'O roteiro mudou. Gere a proposta novamente.');
  // A single SQLite statement takes a snapshot of every scheduling precondition.
  const input = JSON.stringify(approved);
  const result = await run(
    env,
    `UPDATE entries SET time=(SELECT json_extract(value,'$.time') FROM json_each(?) WHERE json_extract(value,'$.id')=entries.id),data=json_set(data,'$.finishTime',(SELECT json_extract(value,'$.end') FROM json_each(?) WHERE json_extract(value,'$.id')=entries.id)),revision=revision+1 WHERE trip=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?)) AND (SELECT count(*) FROM entries e JOIN json_each(?) j ON e.id=json_extract(j.value,'$.id') AND e.revision=json_extract(j.value,'$.revision') WHERE e.trip=? AND e.time='')=? AND NOT EXISTS(SELECT 1 FROM entries e JOIN json_each(?) j WHERE e.trip=? AND e.day=? AND e.kind IN ('reservas','roteiro') AND e.time<>'' AND e.time<json_extract(j.value,'$.end') AND coalesce(nullif(json_extract(e.data,'$.finishTime'),''),e.time)>=json_extract(j.value,'$.time') AND coalesce(json_extract(e.data,'$.status'),'')<>'Cancelada')`,
    input,
    input,
    t.id,
    input,
    input,
    t.id,
    approved.length,
    input,
    t.id,
    b.day,
  );
  if (result.meta.changes !== approved.length)
    statusError(409, 'Os horários mudaram. Gere a proposta novamente.');
  return { applied: approved.length };
}
