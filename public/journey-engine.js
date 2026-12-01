export const interests = [
  'Gastronomia',
  'Cafés',
  'Cultura',
  'História',
  'Arquitetura',
  'Museus',
  'Natureza',
  'Praias',
  'Compras',
  'Vida noturna',
  'Música eletrônica',
  'Shows e festivais',
  'Esportes',
  'Aventura',
  'Experiências românticas',
  'Bem-estar',
  'Fotografia',
  'Experiências locais',
  'Parques temáticos',
  'Luxo e sofisticação',
];
export const dayAfter = (s, n) =>
  new Date(Date.parse(s + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const dayDiff = (a, b) =>
  Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 86400000);
export const totalNights = (d) =>
  d.start && d.end
    ? dayDiff(d.start, d.end)
    : Number(d.approx ?? (d.cities.length > 1 ? d.cities.length * 2 : 3)) - 1;
export const km = (a, b) => {
  const r = Math.PI / 180,
    q =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, q)));
};
export const timeText = (m) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const mins = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export function distribute(d) {
  const n = Math.max(0, totalNights(d)),
    c = d.cities.length;
  d.stays = Object.fromEntries(
    d.cities.map((p, i) => [p.id, Math.floor(n / c) + (i < n % c ? 1 : 0)]),
  );
}
export function citySequence(cities) {
  if (cities.length < 2) return cities;
  const pending = cities.slice(1),
    result = [cities[0]];
  while (pending.length) {
    const last = result.at(-1);
    pending.sort((a, b) => km(last, a) - km(last, b));
    result.push(pending.shift());
  }
  return result;
}
export function recommend(pool, d) {
  const scores = new Map();
  for (const [id, v] of Object.entries(d.decisions || {})) {
    const e = pool.find((x) => x.id === id);
    if (e)
      scores.set(
        e.category,
        (scores.get(e.category) || 0) + (v === 'yes' ? 1 : v === 'no' ? -0.6 : 0.2),
      );
  }
  const list = pool.filter(
    (e) =>
      d.cities.some((p) => p.id === e.cityId) &&
      !(d.kids && e.tags.includes('Adulto')) &&
      !d.decisions[e.id],
  );
  const score = (e) =>
    (d.curiosity === 'Clássicos' && e.classic ? 3 : 0) +
    (d.curiosity === 'Lugares pouco conhecidos' && !e.classic ? 1 : 0) +
    (d.tier === 'Econômico' && e.free ? 2 : 0) +
    (d.kids && e.tags.includes('Família') ? 2 : 0) +
    Math.min(3, Math.max(-2, scores.get(e.category) || 0)) +
    (d.interests.includes(e.category) ? 3 : 0) +
    (d.special.includes('Ambientes internos') && ['Museus', 'Cultura'].includes(e.category)
      ? 1
      : 0);
  const batches = d.cities.map((p) => {
    const sorted = list.filter((e) => e.cityId === p.id).sort((a, b) => score(b) - score(a));
    const first = [],
      rest = [],
      used = new Set();
    for (const e of sorted) {
      if (used.has(e.category)) rest.push(e);
      else {
        first.push(e);
        used.add(e.category);
      }
    }
    return [...first.slice(0, 3), ...rest, ...first.slice(3)];
  });
  const result = [];
  for (let i = 0; i < 18; i++) for (const batch of batches) if (batch[i]) result.push(batch[i]);
  return result;
}
export function generateJourney(d, catalog) {
  if (!d.cities.length) throw Error('Escolha um destino.');
  const nights = totalNights(d);
  if (
    !Number.isInteger(nights) ||
    nights < 0 ||
    nights > 365 ||
    d.cities.reduce((s, c) => s + Number(d.stays[c.id] || 0), 0) !== nights
  )
    throw Error('Distribua exatamente as noites da viagem.');
  if (d.cities.slice(0, -1).some((c) => !d.stays[c.id]))
    throw Error('Reserve pelo menos uma noite em cada parada anterior ao destino final.');
  const days = [],
    alternatives = [],
    warnings = [],
    transfers = [],
    selected = catalog.filter((e) => d.decisions[e.id] === 'yes'),
    maybe = catalog.filter((e) => d.decisions[e.id] === 'maybe');
  let offset = 0;
  const pace = ['Devagar e sempre', 'Um pouco de tudo', 'Quero viver tudo'].indexOf(d.pace),
    daily = [2, 3, 5][pace] || 3;
  for (const [idx, city] of d.cities.entries()) {
    const stay = d.stays[city.id] || 0,
      count = stay + (idx === d.cities.length - 1 ? 1 : 0);
    let pool = selected.filter((e) => e.cityId === city.id);
    if (
      !Object.keys(d.decisions).some((id) => catalog.find((x) => x.id === id)?.cityId === city.id)
    )
      pool = recommend(catalog, d)
        .filter((e) => e.cityId === city.id)
        .slice(0, Math.min(8, Math.max(1, count) * daily));
    const distance = idx ? km(d.cities[idx - 1], city) : 0,
      mode = d.modes[city.id] || 'A decidir';
    const speed =
      { Avião: 650, Trem: 100, Ônibus: 55, Carro: 70 }[mode] || (distance > 600 ? 650 : 65);
    const travelMinutes = idx
      ? Math.ceil(((distance / speed) * 60 + (speed === 650 ? 180 : 60)) / 30) * 30
      : 0;
    if (idx)
      transfers.push({
        minutes: travelMinutes,
        from: d.cities[idx - 1].name,
        to: city.name,
        day: offset + 1,
        mode: d.modes[city.id] || 'A decidir',
      });
    for (let j = 0; j < count; j++) {
      const number = offset + j + 1,
        day = d.start ? dayAfter(d.start, number - 1) : '',
        fixed = d.fixed
          .filter((f) => f.cityId === city.id && f.day === number)
          .map((f) => ({ ...f, start: mins(f.time), end: mins(f.finish), fixed: true }))
          .sort((a, b) => a.start - b.start);
      for (let i = 1; i < fixed.length; i++)
        if (fixed[i].start < fixed[i - 1].end)
          throw Error(
            'Há reservas simultâneas em ' + city.name + '. Confira o dia ' + number + '.',
          );
      const transfer = idx > 0 && j === 0;
      let cursor = transfer
          ? Math.max(12 * 60, 8 * 60 + travelMinutes)
          : (d.special.includes('Começar mais tarde') ? 11 : 9) * 60,
        last = null,
        visits = 0;
      const items = [...fixed];
      const bound = fixed.find((x) => x.type === 'Partida')?.start ?? 18 * 60;
      for (const f of fixed) if (f.type === 'Chegada') cursor = Math.max(cursor, f.end + 60);
      while (pool.length && visits < daily) {
        pool.sort(
          (a, b) =>
            Number(!!d.must[b.id]) - Number(!!d.must[a.id]) ||
            (last ? km(last, a) - km(last, b) : 0),
        );
        const item = pool[0],
          distance = last ? km(last, item) : 0;
        const margin =
          (d.special.includes('Mais pausas') || d.special.includes('Mobilidade reduzida')
            ? 45
            : 25) +
          (distance > 12 ? 75 : distance > 5 ? 45 : distance > 2 ? 20 : 0) +
          (d.transport === 'Caminhada' && distance > 3 ? 45 : 0);
        let start = cursor + (last ? margin : 0),
          length = item.minutes || 60;
        for (const f of fixed)
          if (start < f.end + margin && start + length + margin > f.start) start = f.end + margin;
        if (start + length > bound) break;
        pool.shift();
        const end = start + length;
        items.push({
          id: item.id,
          title: item.title,
          category: item.category,
          lat: item.lat,
          lon: item.lon,
          start,
          end,
          time: timeText(start),
          finish: timeText(end),
          priority: !!d.must[item.id],
          margin: last ? margin : 0,
          source: item.source,
        });
        last = item;
        cursor = end;
        visits++;
      }
      items.sort((a, b) => a.start - b.start);
      days.push({
        number,
        day,
        cityId: city.id,
        city: city.name,
        photo: city.photo,
        transfer,
        items,
      });
    }
    offset += stay;
    for (const e of pool)
      alternatives.push({
        id: e.id,
        title: e.title,
        city: city.name,
        reason: 'Sem intervalo suficiente no ritmo escolhido.',
      });
  }
  for (const f of d.fixed)
    if (!days.some((day) => day.items.some((i) => i.fixed && i.id === f.id)))
      throw Error('A reserva “' + f.title + '” está fora da estadia na cidade. Revise o dia.');
  for (const e of maybe)
    alternatives.push({
      id: e.id,
      title: e.title,
      city: d.cities.find((c) => c.id === e.cityId)?.name,
      reason: 'Guardada para depois.',
    });
  if (transfers.length)
    warnings.push(
      'O roteiro reserva tempo para mudar de cidade. Os intervalos são estimados pela distância e pelo meio de transporte. Confirme as conexões e os horários.',
    );
  return {
    title:
      d.title ||
      (nights === 6 ? 'Uma semana em ' : 'Viagem a ') + d.cities.map((c) => c.name).join(', '),
    days,
    alternatives,
    transfers,
    warnings,
    visits: days.reduce((sum, d) => sum + d.items.filter((i) => !i.fixed).length, 0),
  };
}
