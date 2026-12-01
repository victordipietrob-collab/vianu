import { analysis } from './budget.js';
import { duration } from './flights.js';
import {
  categories,
  expenseTypes,
  currencyCodes,
  need,
  cents,
  str,
  safeUrl,
  validDay,
} from './catalog.js';
// [key, label, input type or finite choices, optional reservation category]
export const fields = {
  reservas: [
    ['category', 'Categoria', categories],
    ['provider', 'Empresa'],
    ['reference', 'Localizador'],
    ['status', 'Reserva', ['A confirmar', 'Confirmada', 'Cancelada', 'Utilizada', 'Expirada']],
    ['payment', 'Pagamento', ['Não informado', 'Pendente', 'Parcialmente paga', 'Paga']],
    ['address', 'Endereço'],
    ['city', 'Cidade'],
    ['holder', 'Titular ou passageiros'],
    ['finish', 'Data final', 'date'],
    ['finishTime', 'Hora final', 'time'],
    ['zone', 'Fuso de partida / check-in'],
    ['endZone', 'Fuso de chegada / check-out'],
    ['origin', 'Aeroporto de origem', 'text', 'Voo'],
    ['destination', 'Aeroporto de destino', 'text', 'Voo'],
    ['number', 'Número do voo', 'text', 'Voo'],
    ['gate', 'Terminal e portão', 'text', 'Voo'],
    ['seat', 'Assento e bagagem', 'text', 'Voo'],
    ['room', 'Acomodação', 'text', 'Hospedagem'],
    ['pickup', 'Local de retirada', 'text', 'Aluguel de carro'],
    ['dropoff', 'Local de devolução', 'text', 'Aluguel de carro'],
    ['car', 'Veículo, seguro e caução', 'text', 'Aluguel de carro'],
    ['guests', 'Número de pessoas', 'number'],
    ['price', 'Valor na moeda da viagem', 'money'],
    ['cancel', 'Prazo de cancelamento', 'date'],
    ['policy', 'Política de cancelamento', 'textarea'],
    ['phone', 'Telefone'],
    ['link', 'Site oficial', 'url'],
    ['notes', 'Observações', 'textarea'],
  ],
  roteiro: [
    [
      'category',
      'Categoria',
      [
        'Atração',
        'Restaurante',
        'Café',
        'Compras',
        'Passeio',
        'Evento',
        'Transporte',
        'Hospedagem',
        'Horário livre',
        'Anotação',
      ],
    ],
    ['finishTime', 'Horário final', 'time'],
    ['address', 'Localização'],
    ['people', 'Participantes'],
    ['cost', 'Custo estimado', 'money'],
    ['reservation', 'Reserva associada', 'reservation'],
    ['locked', 'Compromisso fixo', 'checkbox'],
    ['done', 'Atividade concluída', 'checkbox'],
    ['notes', 'Observações', 'textarea'],
  ],
  checklist: [
    [
      'category',
      'Categoria',
      [
        'Documentos',
        'Reservas',
        'Bagagem',
        'Saúde',
        'Câmbio',
        'Internet',
        'Transporte',
        'Preparativos',
        'Retorno',
      ],
    ],
    ['person', 'Responsável'],
    ['parent', 'Item principal'],
    ['done', 'Concluído', 'checkbox'],
    ['notes', 'Observações', 'textarea'],
  ],
  lugares: [
    [
      'category',
      'Categoria',
      [
        'Atração',
        'Gastronomia',
        'Arquitetura',
        'Museu',
        'Compras',
        'Vida noturna',
        'Natureza',
        'Transporte',
        'Outros',
      ],
    ],
    ['address', 'Endereço ou cidade'],
    ['link', 'Link original', 'url'],
    ['list', 'Lista'],
    ['notes', 'Anotações', 'textarea'],
  ],
  emergencia: [
    [
      'category',
      'Categoria',
      ['Hospedagem', 'Seguro', 'Contato pessoal', 'Consulado', 'Serviço local'],
    ],
    ['phone', 'Telefone'],
    ['address', 'Endereço'],
    ['link', 'Fonte oficial', 'url'],
    ['notes', 'Informações de contato', 'textarea'],
  ],
  memorias: [
    ['favorite', 'Favorito', 'checkbox'],
    ['rating', 'Avaliação', ['Sem avaliação', '1', '2', '3', '4', '5']],
    ['activity', 'Atividade'],
    ['notes', 'Diário', 'textarea'],
  ],
  financeiro: [
    ['amount', 'Valor original', 'money'],
    ['currency', 'Moeda original', currencyCodes],
    ['rate', 'Câmbio efetivo (1 unidade na moeda da viagem)', 'decimal'],
    ['category', 'Categoria', expenseTypes],
    ['state', 'Situação', ['Realizada', 'Antecipada', 'Prevista', 'Pendente']],
    ['method', 'Forma de pagamento', ['Dinheiro', 'Crédito', 'Débito', 'Transferência', 'Outros']],
    ['account', 'Conta debitada', 'account'],
    ['payer', 'Quem pagou'],
    ['division', 'Divisão', ['Individual', 'Igual', 'Percentual', 'Valores']],
    [
      'shares',
      'Beneficiários (um por linha; para percentuais ou valores, nome = número)',
      'textarea',
    ],
    ['reservation', 'Reserva associada', 'reservation'],
    ['notes', 'Observações', 'textarea'],
  ],
  acertos: [
    ['amount', 'Valor na moeda da viagem', 'money'],
    ['from', 'Pago por'],
    ['to', 'Recebido por'],
    ['notes', 'Observações', 'textarea'],
  ],
};
fields.reservas.push(
  ...[
    ['offset', 'Deslocamento UTC na partida (opcional)', 'text', 'Voo'],
    ['endOffset', 'Deslocamento UTC na chegada (opcional)', 'text', 'Voo'],
    ['connection', 'Trecho ou grupo de conexões', 'text', 'Voo'],
    ['baggage', 'Franquia de bagagem', 'text', 'Voo'],
    ['checkIn', 'Data de abertura do check-in', 'date', 'Voo'],
    ['checkInTime', 'Hora de abertura do check-in', 'time', 'Voo'],
    ['fuel', 'Política de combustível', 'text', 'Aluguel de carro'],
    ['mileage', 'Quilometragem', 'text', 'Aluguel de carro'],
    ['driver', 'Condutor', 'text', 'Aluguel de carro'],
    ['menu', 'Cardápio', 'url', 'Restaurante'],
    ['dress', 'Dress code', 'text', 'Restaurante'],
    ['restrictions', 'Restrições de entrada', 'textarea', 'Atração'],
    ['tickets', 'Quantidade de ingressos', 'number', 'Atração'],
  ],
);
for (const kind of ['reservas', 'roteiro', 'lugares', 'emergencia']) {
  fields[kind].push(['lat', 'Latitude (opcional)'], ['lon', 'Longitude (opcional)']);
}
export function cleanEntry(kind, b, trip) {
  const title = str(b.title, 160),
    day = str(b.day, 10),
    time = str(b.time, 5);
  need(title, 'Informe um título.');
  need(!day || validDay(day), 'Data inválida.');
  need(!time || /^([01]\d|2[0-3]):[0-5]\d$/.test(time), 'Horário inválido.');
  const d = {};
  for (const [key, label, type, category] of fields[kind]) {
    if (category && d.category !== category) continue;
    const v = b.data?.[key];
    if (type === 'checkbox') {
      d[key] = v === true;
      continue;
    }
    d[key] = str(v, type === 'textarea' ? 4000 : 300);
    if (Array.isArray(type)) {
      d[key] = d[key] || type[0];
      need(type.includes(d[key]), 'Confira ' + label + '.');
    }
    if (!d[key]) continue;
    if (type === 'url') need(safeUrl(d[key]), 'Use um endereço https ou http.');
    if (type === 'date') need(validDay(d[key]), 'Data inválida.');
    if (type === 'time') need(/^([01]\d|2[0-3]):[0-5]\d$/.test(d[key]), 'Horário inválido.');
    if (type === 'money') cents(d[key]);
    if (['zone', 'endZone'].includes(key)) {
      try {
        new Intl.DateTimeFormat('pt', { timeZone: d[key] });
      } catch {
        need(false, 'Use um fuso IANA válido.');
      }
    }
  }
  if (d.lat || d.lon) {
    const coordinate = (v, max) =>
      /^-?\d{1,3}(?:[.,]\d{1,8})?$/.test(v) && Math.abs(Number(v.replace(',', '.'))) <= max;
    need(coordinate(d.lat, 90) && coordinate(d.lon, 180), 'Informe latitude e longitude válidas.');
    d.lat = d.lat.replace(',', '.');
    d.lon = d.lon.replace(',', '.');
  }
  if (kind === 'reservas' && d.category === 'Voo') duration(day, time, d);
  if (d.finish && day)
    need(d.finish >= day || (kind === 'reservas' && d.category === 'Voo'), 'Confira a data final.');
  if (kind === 'financeiro') {
    const amount = cents(d.amount);
    need(amount > 0, 'Informe um valor positivo.');
    if (d.currency === trip.currency) d.rate = '1';
    const rate = d.rate.replace(',', '.');
    need(/^\d{1,5}(\.\d{1,6})?$/.test(rate) && Number(rate) > 0, 'Informe a taxa efetiva.');
    const [whole, frac = ''] = rate.split('.');
    const scaled = BigInt(whole + frac.padEnd(6, '0'));
    d.base = Number((BigInt(amount) * scaled + 500000n) / 1000000n);
    need(Number.isSafeInteger(d.base) && d.base < 1e12, 'O valor convertido é muito alto.');
    d.payer = d.payer || 'Eu';
    d.allocation = allocate(d, amount, d.base);
  }
  if (kind === 'acertos') {
    d.base = cents(d.amount);
    need(
      d.base > 0 && d.from && d.to && d.from !== d.to,
      'Informe duas pessoas diferentes e o valor do acerto.',
    );
  }
  return { title, day, time, data: d };
}
function allocate(d, amount, total) {
  if (d.division === 'Individual') return [[d.payer, total]];
  const rows = d.shares
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  need(rows.length > 0 && rows.length <= 100, 'Informe os beneficiários da divisão.');
  const weights = rows.map((s) => {
    if (d.division === 'Igual') return [s, 1];
    const i = s.lastIndexOf('=');
    need(i > 0, 'Use o formato nome = número.');
    return [s.slice(0, i).trim(), cents(s.slice(i + 1))];
  });
  need(
    new Set(weights.map((r) => r[0])).size === weights.length,
    'Cada beneficiário deve aparecer uma vez.',
  );
  const sum = weights.reduce((v, r) => v + r[1], 0);
  need(
    sum > 0 &&
      (d.division !== 'Percentual' || sum === 10000) &&
      (d.division !== 'Valores' || sum === amount),
    'A divisão precisa corresponder ao total da despesa.',
  );
  const portions = weights.map(([name, w], index) => ({
    name,
    index,
    n: Number((BigInt(total) * BigInt(w)) / BigInt(sum)),
    remainder: Number((BigInt(total) * BigInt(w)) % BigInt(sum)),
  }));
  const left = total - portions.reduce((n, r) => n + r.n, 0);
  for (const r of [...portions]
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
    .slice(0, left))
    r.n++;
  return portions.map((r) => [r.name, r.n]);
}
export function ledger(entries, trip) {
  let spent = 0,
    planned = 0;
  const byCategory = {},
    balances = new Map(),
    paidReservations = new Set(),
    change = (who, v) => balances.set(who, (balances.get(who) || 0) + v);
  for (const e of entries) {
    const d = e.data;
    if (e.kind === 'financeiro') {
      if (d.reservation) paidReservations.add(d.reservation);
      if (['Realizada', 'Antecipada'].includes(d.state)) {
        spent += d.base;
        byCategory[d.category] = (byCategory[d.category] || 0) + d.base;
        change(d.payer, d.base);
        for (const [name, n] of d.allocation) change(name, -n);
      } else planned += d.base;
    } else if (e.kind === 'acertos') {
      change(d.from, d.base);
      change(d.to, -d.base);
    }
  }
  let committed = 0;
  for (const e of entries)
    if (
      e.kind === 'reservas' &&
      e.data.status !== 'Cancelada' &&
      !paidReservations.has(e.id) &&
      e.data.price
    )
      committed += cents(e.data.price);
  return {
    ...analysis(trip.tz ? trip : { ...trip, tz: 'UTC' }, entries, spent),
    spent,
    planned,
    committed,
    remaining: trip.budget - spent,
    byCategory,
    balances: [...balances],
  };
}
