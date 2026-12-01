import {
  cents,
  need,
  str,
  validDay,
  isoDay,
  run,
  changes,
  statusError,
  expenseTypes,
  currencyCodes,
} from './catalog.js';
const url = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
let cached;
export function readQuotes(xml) {
  const date = xml.match(/<Cube\s+time=['"]([\d-]+)['"]/i)?.[1];
  if (!validDay(date || '')) statusError(502, 'Data da cotação indisponível.');
  const rates = { EUR: 1 };
  for (const m of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g))
    if (Number(m[2]) > 0) rates[m[1]] = Number(m[2]);
  if (!rates.USD) statusError(502, 'Fonte de câmbio indisponível.');
  return { date, rates };
}
export async function quote(from, to) {
  need(currencyCodes.includes(from) && currencyCodes.includes(to), 'Moeda inválida.');
  if (!cached || Date.now() > cached.expires) {
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    } catch {
      statusError(503, 'Cotação indisponível. Use uma taxa manual.');
    }
    if (!res.ok) statusError(503, 'Cotação indisponível. Use uma taxa manual.');
    cached = { ...readQuotes(await res.text()), expires: Date.now() + 3600000 };
  }
  if (!cached.rates[to] || !cached.rates[from])
    statusError(404, 'O BCE não publica este par. Use a taxa manual.');
  return {
    rate: cached.rates[to] / cached.rates[from],
    date: cached.date,
    source: 'Banco Central Europeu',
    url,
  };
}
export function analysis(trip, entries, spent) {
  const settings = JSON.parse(trip.budget_settings || '{}'),
    byDay = {},
    byPerson = new Map();
  for (const e of entries) {
    const d = e.data;
    if (e.kind !== 'financeiro' || !['Realizada', 'Antecipada'].includes(d.state)) continue;
    byDay[e.day || 'Sem data'] = (byDay[e.day || 'Sem data'] || 0) + d.base;
    for (const [name, v] of d.allocation) byPerson.set(name, (byPerson.get(name) || 0) + v);
  }
  let days = 0,
    elapsed = 0;
  const now = isoDay(trip.tz);
  if (trip.start && trip.end) {
    days = 1 + Math.round((Date.parse(trip.end) - Date.parse(trip.start)) / 86400000);
    elapsed = Math.max(
      0,
      Math.min(days, 1 + Math.round((Date.parse(now) - Date.parse(trip.start)) / 86400000)),
    );
  }
  return {
    settings,
    byDay,
    byPerson: [...byPerson],
    available: trip.budget - (settings.emergency || 0) - spent,
    average: elapsed ? Math.round(spent / elapsed) : null,
    projection: elapsed ? Math.round((spent * days) / elapsed) : null,
    percent: trip.budget ? Math.round((100 * spent) / trip.budget) : null,
  };
}
export async function setBudget(env, t, b) {
  const categories = {};
  for (const k of expenseTypes) {
    const v = b.categories?.[k];
    if (v) categories[k] = cents(v);
  }
  const settings = {
    daily: cents(b.daily || 0),
    person: cents(b.person || 0),
    emergency: cents(b.emergency || 0),
    categories,
  };
  const total = cents(b.total || 0);
  need(settings.emergency <= total, 'A reserva de emergência não pode superar o orçamento total.');
  const r = await run(
    env,
    'UPDATE trips SET budget=?,budget_settings=?,revision=revision+1 WHERE id=? AND revision=?',
    total,
    JSON.stringify(settings),
    t.id,
    Number(b.revision),
  );
  if (!changes(r)) statusError(409, 'Orçamento alterado por outra pessoa. Recarregue.');
  return { ok: true };
}
