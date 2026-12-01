import { first, need, str, statusError } from './catalog.js';
import { throttle } from './auth.js';
export async function directions(env, u, t, b) {
  if (!env.GOOGLE_ROUTES_API_KEY)
    statusError(503, 'As rotas detalhadas precisam de um provedor configurado.');
  need(b.consent === true, 'Autorize o envio dos dois locais ao provedor de rotas.');
  const mode = str(b.mode);
  need(
    ['WALK', 'TRANSIT', 'DRIVE', 'BICYCLE'].includes(mode) && b.from !== b.to,
    'Escolha dois locais diferentes e um modo.',
  );
  const way = async (id) => {
    const e = await first(env, 'SELECT data FROM entries WHERE trip=? AND id=?', t.id, str(id));
    need(e, 'Local não encontrado.');
    const d = JSON.parse(e.data);
    if (d.lat && d.lon)
      return { location: { latLng: { latitude: Number(d.lat), longitude: Number(d.lon) } } };
    need(d.address, 'Informe o endereço.');
    return { address: d.address };
  };
  const origin = await way(b.from),
    destination = await way(b.to);
  await throttle(env, 'routes:' + u.id + ':' + t.id, 40, 86400);
  const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_ROUTES_API_KEY,
      'X-Goog-FieldMask':
        'routes.duration,routes.distanceMeters,routes.legs.steps.travelMode,routes.legs.steps.navigationInstruction,routes.legs.steps.transitDetails,routes.legs.steps.staticDuration,routes.travelAdvisory.transitFare',
    },
    body: JSON.stringify({
      origin,
      destination,
      travelMode: mode,
      languageCode: 'pt-BR',
      units: 'METRIC',
    }),
    signal: AbortSignal.timeout(16000),
  });
  if (!r.ok) statusError(502, 'O provedor não conseguiu calcular esta rota.');
  const route = (await r.json()).routes?.[0];
  if (!route) statusError(404, 'Nenhum trajeto disponível.');
  return {
    minutes: Math.ceil(parseFloat(route.duration) / 60),
    meters: route.distanceMeters,
    fare: route.travelAdvisory?.transitFare,
    steps: (route.legs || [])
      .flatMap((leg) => leg.steps || [])
      .map((s) => ({
        mode: s.travelMode,
        instruction: s.navigationInstruction?.instructions,
        line: s.transitDetails?.transitLine?.nameShort || s.transitDetails?.transitLine?.name,
        color: s.transitDetails?.transitLine?.color,
        headsign: s.transitDetails?.headsign,
        from: s.transitDetails?.stopDetails?.departureStop?.name,
        to: s.transitDetails?.stopDetails?.arrivalStop?.name,
        count: s.transitDetails?.stopCount,
      })),
  };
}
