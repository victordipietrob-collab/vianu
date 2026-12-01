import rows from '../public/geo-table.js';
import { rows as popular, currencies } from '../public/geo-popular.js';
let byId;
const photos = new Map(popular.map((p) => [p[0], p[8]])),
  labels = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
export function lookupCity(id) {
  byId ??= new Map(rows.map((row) => ['gn:' + row[0], row]));
  const r = byId.get(id);
  return (
    r && {
      id,
      name: popular.find((p) => p[0] === r[0])?.[1] || r[1],
      country: labels.of(r[2]),
      code: r[2],
      lat: r[3],
      lon: r[4],
      tz: r[5],
      currency: currencies[r[2]],
      photo: photos.get(r[0]) || '',
    }
  );
}
