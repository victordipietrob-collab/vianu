import { all, first, query, stamp, isoDay } from './catalog.js';
export async function reminders(env, who = '') {
  const rows = await all(
    env,
    `SELECT e.*,t.tz,t.owner FROM entries e JOIN trips t ON e.trip=t.id WHERE e.kind IN ('reservas','roteiro','checklist') AND t.archived=0 AND (json_extract(e.data,'$.finish') BETWEEN date('now','-1 day') AND date('now','+3 days') OR json_extract(e.data,'$.checkIn') BETWEEN date('now','-1 day') AND date('now','+3 days') OR e.day BETWEEN date('now','-1 day') AND date('now','+3 days') OR json_extract(e.data,'$.cancel') BETWEEN date('now','-1 day') AND date('now','+3 days')) AND (?='' OR t.owner=? OR EXISTS(SELECT 1 FROM members m WHERE m.trip=t.id AND m.uid=?))`,
    who,
    who,
    who,
  );
  for (const e of rows) {
    const d = JSON.parse(e.data);
    if (d.done || ['Cancelada', 'Utilizada', 'Expirada'].includes(d.status)) continue;
    const users = who
      ? [{ uid: who }]
      : [{ uid: e.owner }, ...(await all(env, 'SELECT uid FROM members WHERE trip=?', e.trip))];
    const now = new Date(),
      day = isoDay(e.tz, now),
      time = new Intl.DateTimeFormat('en-GB', {
        timeZone: e.tz,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(now);
    for (const { uid } of users) {
      const pref = await first(env, 'SELECT * FROM preferences WHERE uid=?', uid);
      if (pref && !pref.enabled) continue;
      for (const [date, hour, label] of [
        [e.day, e.time || '09:00', 'Próximo compromisso'],
        [d.cancel, '09:00', 'Prazo de cancelamento'],
        [d.checkIn, d.checkInTime || '09:00', 'Check-in de voo'],
        [
          d.finish,
          d.finishTime || '09:00',
          d.category === 'Aluguel de carro'
            ? 'Devolução do carro'
            : d.category === 'Hospedagem'
              ? 'Check-out'
              : 'Fim da reserva',
        ],
      ]) {
        if (!date) continue;
        const mins =
          (Date.parse(date + 'T' + hour + 'Z') - Date.parse(day + 'T' + time + 'Z')) / 60000;
        if (mins < -15 || mins > (pref?.minutes ?? 60)) continue;
        await query(
          env,
          'INSERT OR IGNORE INTO notices(id,uid,trip,title,created) VALUES(?,?,?,?,?)',
          [uid, e.id, label, date, hour].join(':'),
          uid,
          e.trip,
          label + ' · ' + e.title + ' · ' + hour,
          stamp(),
        ).run();
      }
    }
  }
}
