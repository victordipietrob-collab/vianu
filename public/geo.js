import { rows, currencies } from './geo-popular.js';
const labels = new Intl.DisplayNames(['pt-BR'], { type: 'region' }),
  localNames = new Map(rows.map((r) => [r[0], r]));
export const normalize = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
const city = (r) => ({
  id: 'gn:' + r[0],
  name: (localNames.get(r[0]) || r)[1],
  country: labels.of(r[2]),
  code: r[2],
  lat: r[3],
  lon: r[4],
  tz: r[5],
  currency: currencies[r[2]] || '',
  photo: localNames.get(r[0])?.[8] || '',
});
export const popularPlaces = rows.map(city);
let pending;
const index = () =>
  (pending ??= import('./geo-table.js')
    .then((m) => m.default)
    .catch((e) => {
      pending = null;
      throw e;
    }));
export async function countryPlaces(code) {
  const all = await index();
  const list = all.filter((r) => r[2] === code);
  const curated = list.filter(
    (r) =>
      localNames.has(r[0]) ||
      ['Mendoza', 'San Carlos de Bariloche', 'Ushuaia', 'El Calafate', 'Córdoba'].includes(r[1]),
  );
  return [...new Map([...curated, ...list].map((r) => [r[0], r])).values()].slice(0, 32).map(city);
}
export async function searchPlaces(q) {
  const text = normalize(q);
  if (!text) return popularPlaces;
  const all = await index();
  const regions = {
    toscana: (r) => r[2] === 'IT' && r[6] === '16',
    patagonia: (r) => (r[2] === 'AR' && r[3] < -38) || (r[2] === 'CL' && r[3] < -41),
  };
  if (regions[text]) return all.filter(regions[text]).slice(0, 24).map(city);
  const countries = Object.keys(currencies)
    .filter((c) => normalize(labels.of(c)).startsWith(text) || c.toLowerCase() === text)
    .slice(0, 5)
    .map((code) => {
      const r = all.find((r) => r[2] === code);
      return r && { ...city(r), id: 'country:' + code, type: 'country', name: labels.of(code) };
    })
    .filter(Boolean);
  const matches = all
    .filter(
      (r) => normalize(r[1]).includes(text) || normalize(localNames.get(r[0])?.[1]).includes(text),
    )
    .sort((a, b) => {
      const score = (r) =>
        [r[1], localNames.get(r[0])?.[1]].some((s) => normalize(s) === text)
          ? 2
          : normalize(r[1]).startsWith(text)
            ? 1
            : 0;
      return score(b) - score(a) || b[7] - a[7];
    });
  return [...countries, ...matches.slice(0, 18).map(city)];
}
