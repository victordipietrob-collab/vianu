export const plans = [
  ['free', 0, 1, 5, 2, 2, 0, 25],
  ['pass', 3990, 1, 60, 5, 30, 30, 250],
  ['plus', 12990, 25, 150, 12, 100, 365, 1000],
];
export const names = { free: 'Free', pass: 'Trip Pass', plus: 'Vianu Plus' };
export const guides = [
  [
    'lisboa',
    'Lisboa',
    'Portugal',
    'Entre miradouros, ruas de pedra e o Tejo.',
    'Passeio por Alfama|Miradouro de Santa Luzia|Caminhada na Praça do Comércio',
  ],
  [
    'paris',
    'Paris',
    'França',
    'Bairros para descobrir a pé, das margens do Sena a Montmartre.',
    'Passeio pelas margens do Sena|Jardim das Tulherias|Caminhada por Montmartre',
  ],
  [
    'buenos-aires',
    'Buenos Aires',
    'Argentina',
    'Arquitetura, cafés e longas caminhadas pela capital portenha.',
    'Passeio por San Telmo|Plaza de Mayo|Bosques de Palermo',
  ],
  [
    'roma',
    'Roma',
    'Itália',
    'Praças e histórias para explorar com calma.',
    'Piazza Navona|Pantheon|Passeio por Trastevere',
  ],
  [
    'londres',
    'Londres',
    'Reino Unido',
    'Do Tâmisa aos parques de Londres.',
    'South Bank|Covent Garden|Hyde Park',
  ],
  [
    'nova-york',
    'Nova York',
    'Estados Unidos',
    'Caminhadas pelos bairros de Manhattan.',
    'Central Park|High Line|Washington Square Park',
  ],
  [
    'orlando',
    'Orlando',
    'Estados Unidos',
    'Um dia pelos espaços verdes da cidade.',
    'Lake Eola Park|Centro de Orlando|Lake Ivanhoe',
  ],
  [
    'miami',
    'Miami',
    'Estados Unidos',
    'Arquitetura e paisagens à beira-mar.',
    'Ocean Drive|South Pointe Park|Little Havana',
  ],
  [
    'barcelona',
    'Barcelona',
    'Espanha',
    'Descubra a cidade entre bairros e praças.',
    'Bairro Gótico|Passeig de Gràcia|Parc de la Ciutadella',
  ],
  [
    'rio-de-janeiro',
    'Rio de Janeiro',
    'Brasil',
    'Paisagem urbana e orla carioca.',
    'Praia de Ipanema|Arpoador|Lagoa Rodrigo de Freitas',
  ],
  [
    'sao-paulo',
    'São Paulo',
    'Brasil',
    'Cultura e arquitetura na capital paulista.',
    'Avenida Paulista|Parque Ibirapuera|Liberdade',
  ],
  [
    'foz-do-iguacu',
    'Foz do Iguaçu',
    'Brasil',
    'Um roteiro de natureza na fronteira.',
    'Cataratas do Iguaçu|Marco das Três Fronteiras|Centro de Foz',
  ],
];
export const kinds = {
  reservas: 'Reservas',
  roteiro: 'Roteiro',
  financeiro: 'Financeiro',
  checklist: 'Checklist',
  memorias: 'Memórias',
  lugares: 'Lugares salvos',
  emergencia: 'Emergência',
  acertos: 'Acertos',
};
export const categories = [
  'Voo',
  'Hospedagem',
  'Aluguel de carro',
  'Restaurante',
  'Trem',
  'Ônibus',
  'Transfer',
  'Cruzeiro',
  'Atração',
  'Evento',
  'Festival',
  'Seguro',
  'Outros',
];
export const expenseTypes = [
  'Passagens',
  'Hospedagem',
  'Alimentação',
  'Transporte',
  'Aluguel de carro',
  'Atrações',
  'Entretenimento',
  'Compras',
  'Seguro',
  'Outros',
];
export const stamp = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
export const isoDay = (tz = 'UTC', date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
export const phase = (t) =>
  t.archived
    ? 'Arquivada'
    : !t.start
      ? 'Em planejamento'
      : isoDay(t.tz) < t.start
        ? 'Próxima'
        : isoDay(t.tz) > t.end
          ? 'Concluída'
          : 'Em andamento';
export function statusError(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function str(value, max = 500) {
  return String(value ?? '')
    .trim()
    .slice(0, max);
}
export function need(value, message) {
  if (!value) statusError(400, message);
  return value;
}
export function validDay(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const d = new Date(value + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === value;
}
export function cents(value) {
  let s = String(value ?? '0')
    .trim()
    .replace(',', '.');
  need(/^\d{1,9}(\.\d{1,2})?$/.test(s), 'Informe um valor com até duas casas decimais.');
  const [a, b = ''] = s.split('.');
  return Number(a) * 100 + Number(b.padEnd(2, '0'));
}
export const currencyCodes = ['BRL', 'EUR', 'USD', 'GBP', 'ARS', 'CAD', 'CHF', 'AUD'];
export async function digest(data) {
  const b = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return hex(await crypto.subtle.digest('SHA-256', b));
}
export const hex = (buf) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const query = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
export const all = async (env, sql, ...args) => (await query(env, sql, ...args).all()).results;
export const first = (env, sql, ...args) => query(env, sql, ...args).first();
export const run = (env, sql, ...args) => query(env, sql, ...args).run();
export const changes = (r) => r.meta.changes;
export async function seed(env) {
  if (await first(env, "SELECT code FROM plans WHERE code='free'")) return;
  const stmts = [
    ...plans.map((p) => query(env, 'INSERT OR IGNORE INTO plans VALUES(?,?,?,?,?,?,?,?)', ...p)),
    ...guides.map(([s, c, n, i, st]) =>
      query(
        env,
        'INSERT OR IGNORE INTO content(slug,city,country,intro,stops) VALUES(?,?,?,?,?)',
        s,
        c,
        n,
        i,
        JSON.stringify(st.split('|')),
      ),
    ),
  ];
  await env.DB.batch(stmts);
}
export function safeUrl(v) {
  try {
    const u = new URL(v);
    return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}
