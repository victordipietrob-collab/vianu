import { h, btn, mapLink, idAttr } from './ui.js';
export async function mountMap(container, rows) {
  const points = rows.filter(
    (e) =>
      e.data.lat !== undefined &&
      e.data.lat !== '' &&
      e.data.lon !== undefined &&
      e.data.lon !== '',
  );
  if (!points.length) {
    container.textContent = 'Adicione latitude e longitude a um local para vê-lo no mapa.';
    return;
  }
  if (!document.querySelector('link[href="/leaflet.css"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/leaflet.css';
    document.head.append(css);
  }
  const L = await import('./leaflet.js');
  container.replaceChildren();
  const map = L.map(container, { scrollWheelZoom: false });
  const coords = points.map((e) => [Number(e.data.lat), Number(e.data.lon)]);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    referrerPolicy: 'strict-origin',
  }).addTo(map);
  points.forEach((e, i) => {
    const cls =
        e.kind === 'reservas' ? 'bookingPin' : e.kind === 'lugares' ? 'placePin' : 'activityPin',
      pin = L.divIcon({
        className: 'mapPin ' + cls,
        html: String(i + 1),
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
    L.marker(coords[i], { icon: pin, title: e.title })
      .addTo(map)
      .bindPopup(
        '<b>' +
          h(e.title) +
          '</b><p>' +
          h([e.data.category, e.day, e.time, e.data.address].filter(Boolean).join(' · ')) +
          '</p>' +
          mapLink(coords[i].join(',')),
      );
  });
  if (coords.length === 1) map.setView(coords[0], 15);
  else map.fitBounds(coords, { padding: [30, 30], maxZoom: 16 });
  return map;
}
