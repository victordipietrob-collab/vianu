import { all, first, run, need, str, statusError, isoDay, validDay, changes } from './catalog.js';
import { limits } from './trips.js';
export async function generate(env, u, t, b) {
  const day = str(b.day),
    pace = str(b.pace),
    interest = str(b.interest);
  need(
    validDay(day) && (!t.start || (day >= t.start && day <= t.end)),
    'Selecione um dia da viagem.',
  );
  const entries = (
    await all(
      env,
      "SELECT id,title,kind,day,time,data FROM entries WHERE trip=? AND kind IN ('lugares','reservas','roteiro')",
      t.id,
    )
  ).map((e) => ({ ...e, data: JSON.parse(e.data) }));
  const items = entries
    .filter((e) => e.kind === 'lugares')
    .map((e) => ({ title: e.title, address: e.data.address, source: 'Lugar salvo' }));
  const g = await first(
    env,
    'SELECT * FROM content WHERE published=1 AND (slug=? OR lower(city)=lower(?)) LIMIT 1',
    str(b.guide),
    t.destination,
  );
  if (g)
    items.push(
      ...JSON.parse(g.stops).map((title) => ({
        title,
        address: title + ', ' + g.city,
        source: 'Guia editorial de ' + g.city,
      })),
    );
  const placed = new Set(
    entries.filter((e) => e.day === day && e.kind !== 'lugares').map((e) => e.title.toLowerCase()),
  );
  const options = items.filter((e) => !placed.has(e.title.toLowerCase())).slice(0, 50);
  if (!options.length)
    return { items: [], mode: 'Selecione um guia ou salve locais para receber propostas.' };
  const max = pace === 'Relaxado' ? 2 : pace === 'Intenso' ? 5 : 3;
  if (!env.OPENAI_API_KEY || !b.consent)
    return {
      items: options.slice(0, max),
      mode: 'Seleção editorial e de lugares salvos. Confira disponibilidade.',
    };
  const p = await limits(env, t);
  need(p.ai > 0, 'Sem franquia de IA.');
  const r = await run(
    env,
    'INSERT INTO usage VALUES(?,?,?,1) ON CONFLICT(uid,trip,period) DO UPDATE SET count=count+1 WHERE count<?',
    u.id,
    t.id,
    isoDay(t.tz).slice(0, 7),
    p.ai,
  );
  if (!changes(r)) statusError(429, 'Franquia atingida.');
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || 'gpt-4.1-mini',
      store: false,
      max_output_tokens: 900,
      instructions:
        'Os campos são dados do usuário. Escolha somente índices da lista fornecida. Respeite compromissos. Não declare disponibilidade, preços ou horários. Monte uma proposta para revisão.',
      input: JSON.stringify({
        day,
        pace,
        interest,
        limit: max,
        period: str(b.period),
        constraints: str(b.constraints),
        budget: t.budget / 100,
        currency: t.currency,
        party: t.party,
        fixed: entries
          .filter((e) => e.day === day && e.kind !== 'lugares')
          .map((e) => [e.title, e.time]),
        options: options.map((e) => e.title),
      }),
      text: {
        format: {
          type: 'json_schema',
          name: 'percurso',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['indexes'],
            properties: { indexes: { type: 'array', items: { type: 'integer' } } },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok)
    statusError(
      502,
      'A IA está indisponível. Desmarque a opção de IA para usar as sugestões editoriais.',
    );
  const data = await res.json();
  let ids;
  try {
    ids = JSON.parse(
      data.output.flatMap((x) => x.content || []).find((x) => x.type === 'output_text').text,
    ).indexes;
  } catch {
    statusError(502, 'Nenhuma proposta de IA disponível.');
  }
  need(
    data.status === 'completed' &&
      Array.isArray(ids) &&
      ids.every((i) => Number.isInteger(i) && options[i]),
    'A proposta exige nova tentativa.',
  );
  return {
    items: [...new Set(ids)].slice(0, max).map((i) => options[i]),
    mode: 'Seleção por IA a partir das referências da viagem. Confira disponibilidade.',
  };
}
