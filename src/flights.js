import { need, validDay } from './catalog.js';
function minuteAt(ms, zone) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return (
    values.year + '-' + values.month + '-' + values.day + 'T' + values.hour + ':' + values.minute
  );
}
export function flightInstant(day, time, zone, offset) {
  need(
    validDay(day) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    'Confira a data e o horário do voo.',
  );
  const target = day + 'T' + time,
    utc = Date.parse(target + 'Z');
  if (offset) {
    need(
      /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(offset),
      'Informe o deslocamento UTC no formato +00:00.',
    );
    const actual = Date.parse(target + offset);
    need(minuteAt(actual, zone) === target, 'O deslocamento UTC não coincide com o fuso e a hora.');
    return actual;
  }
  const offsets = new Set();
  for (const delta of [-36, -12, 0, 12, 36]) {
    const probe = utc + delta * 3600000;
    offsets.add(Date.parse(minuteAt(probe, zone) + 'Z') - probe);
  }
  const instants = [...offsets].map((n) => utc - n).filter((ms) => minuteAt(ms, zone) === target);
  need(
    instants.length === 1,
    'Horário ambíguo ou inexistente no fuso. Confira a hora e informe o deslocamento UTC.',
  );
  return instants[0];
}
export function duration(day, time, d) {
  if (!day || !time || !d.finish || !d.finishTime || !d.zone || !d.endZone) return;
  const start = flightInstant(day, time, d.zone, d.offset),
    end = flightInstant(d.finish, d.finishTime, d.endZone, d.endOffset);
  need(end > start, 'A chegada precisa ocorrer após a partida, considerando os fusos informados.');
  d.durationMinutes = (end - start) / 60000;
}
