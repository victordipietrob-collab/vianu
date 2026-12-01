import { boot, h, api, modal, dialog, notify, fmtDay } from './ui.js';
import { popularPlaces, searchPlaces, countryPlaces } from './geo.js';
import { experiences } from './experiences.js';
import {
  interests,
  generateJourney,
  recommend,
  totalNights,
  dayDiff,
  dayAfter,
  distribute,
  citySequence,
  timeText,
} from './journey-engine.js';
import { mountGlobe } from './globe.js';
const key = 'vianu.jornada.1',
  weekdays = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
  chapters = ['Destinos', 'Jornada', 'Datas', 'Viajantes', 'Estilo', 'Descobertas', 'Sua viagem'];
const dex = new Map(experiences.map((x) => [x.id, x]));
const profiles = [
  ['Individual', 'Viajando sozinho', 'solo', 'O mundo no seu ritmo.'],
  ['Casal', 'Em casal', 'couple', 'Uma viagem para compartilhar bons momentos.'],
  ['Amigos', 'Com amigos', 'friends', 'As melhores histórias começam assim.'],
  ['Família', 'Em família', 'family', 'Uma aventura para todas as idades.'],
  ['Trabalho', 'A trabalho', 'work', 'Tempo para seus compromissos e para explorar.'],
  ['Outros', 'Outro', 'bag', 'Uma viagem do seu jeito.'],
];
const styleTitles = [
  'Como você gosta de aproveitar seus dias?',
  'O que desperta mais a sua curiosidade?',
  'O que você mais gosta de viver?',
  'Qual orçamento combina com a viagem?',
  'Como prefere se locomover?',
  'Alguma preferência especial?',
];
const categoryArt = [
  'food',
  'coffee',
  'museum',
  'museum',
  'city',
  'museum',
  'nature',
  'beach',
  'shopping',
  'night',
  'music',
  'ticket',
  'sport',
  'mountain',
  'couple',
  'nature',
  'camera',
  'route',
  'ticket',
  'wallet',
];
const optArt = {
  'Devagar e sempre': 'coffee',
  'Um pouco de tudo': 'city',
  'Quero viver tudo': 'route',
  Clássicos: 'museum',
  'Uma mistura dos dois': 'route',
  'Lugares pouco conhecidos': 'camera',
  Econômico: 'wallet',
  Confortável: 'bag',
  Premium: 'hotel',
  'Sem preferência': 'route',
  Caminhada: 'solo',
  'Transporte público': 'train',
  'Carro por aplicativo': 'route',
  'Carro alugado': 'work',
  'Combinar opções': 'city',
  'Ainda não sei': 'route',
};
const button = (label, action, value = '', cls = 'soft', extra = '') =>
  '<button type="button" class="jbtn ' +
  cls +
  '" data-j="' +
  action +
  '" data-v="' +
  h(value) +
  '" ' +
  extra +
  '>' +
  label +
  '</button>';
const clay = (slug, size = 68) =>
  '<img class="clay" height="' +
  size +
  '" width="' +
  size +
  '" src="/img/clay-' +
  h(slug) +
  '.png" alt="" loading="lazy">';
const pic = (c, cls = '') =>
  c?.photo
    ? '<img class="' + cls + '" src="/img/' + h(c.photo) + '.jpg" alt="" loading="lazy">'
    : clay('city');
const flag = (code) =>
  /^[A-Z]{2}$/.test(code)
    ? String.fromCodePoint(...[...code].map((c) => c.charCodeAt(0) + 127397))
    : '';
const choices = (opts, field, current) =>
  '<div class="choiceGrid">' +
  opts
    .map(
      ([v, label, img, desc]) =>
        '<button type="button" class="choice ' +
        (current === v ? 'chosen' : '') +
        '" aria-pressed="' +
        (current === v) +
        '" data-j="choice" data-v="' +
        h(v) +
        '" data-field="' +
        field +
        '">' +
        clay(img, 70) +
        '<span><b>' +
        h(label) +
        '</b>' +
        (desc ? '<small>' + h(desc) + '</small>' : '') +
        '</span>' +
        (current === v ? '<i>✓</i>' : '') +
        '</button>',
    )
    .join('') +
  '</div>';
const count = (label, n, field) =>
  '<div class="stepper"><div>' +
  h(label) +
  '</div>' +
  button('−', 'counter', field + '|-1', 'round', 'aria-label="Diminuir ' + h(label) + '"') +
  '<strong>' +
  n +
  '</strong>' +
  button('+', 'counter', field + '|1', 'round', 'aria-label="Aumentar ' + h(label) + '"') +
  '</div>';
const fresh = () => ({
  id: '',
  expires: Date.now() + 7 * 864e5,
  step: 0,
  maxStep: 0,
  sub: 0,
  stage: 'intro',
  cities: [],
  stays: {},
  modes: {},
  multi: false,
  start: '',
  end: '',
  approx: 4,
  profile: 'Individual',
  adults: 1,
  kids: 0,
  pace: 'Um pouco de tudo',
  curiosity: 'Uma mistura dos dois',
  interests: [],
  tier: 'Sem preferência',
  budget: '',
  transport: 'Ainda não sei',
  special: [],
  decisions: {},
  must: {},
  history: [],
  fixed: [],
  plan: null,
  versions: [],
  analytics: false,
});
function read() {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (d?.expires > Date.now() && Array.isArray(d.cities)) return { ...fresh(), ...d };
    localStorage.removeItem(key);
  } catch {}
  return null;
}
let d,
  root,
  globe,
  focusCity,
  searchList = [],
  month,
  rangeStarted = false,
  renderId = 0,
  sessionPromise,
  dragId = '',
  countryCode = '',
  searchEpoch = 0,
  addingCity = false,
  status = '',
  mapObject;
const persist = () => {
  try {
    localStorage.setItem(key, JSON.stringify(d));
  } catch {
    notify('O navegador não conseguiu guardar o rascunho neste dispositivo.');
  }
};
const invalidate = () => {
  if (d.plan) d.plan = null;
};
async function ensureSession() {
  if (!sessionPromise)
    sessionPromise = api('journey/begin', { id: d.id })
      .then((r) => {
        d.id = r.id;
        d.expires = r.expires;
        persist();
      })
      .catch((e) => {
        sessionPromise = null;
        throw e;
      });
  return sessionPromise;
}
function event(name) {
  if (d?.analytics)
    ensureSession()
      .then(() => api('journey/event', { id: d.id, event: name, consent: true }))
      .catch(() => {});
}
function gotoStep(n) {
  d.step = n;
  d.maxStep = Math.max(n, d.maxStep);
  status = '';
  persist();
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function say(s) {
  status = s;
  const r = root.querySelector('#jstatus');
  if (r) {
    r.textContent = s;
    r.focus();
  } else notify(s);
}
function niceDate(s) {
  return s
    ? new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
        new Date(s + 'T12:00Z'),
      )
    : '';
}
function title(t, p = '') {
  return (
    '<div class="jheading"><h1>' + h(t) + '</h1>' + (p ? '<p>' + h(p) + '</p>' : '') + '</div>'
  );
}
function takeNext() {
  if (d.step === 0) {
    if (!d.cities.length) {
      say('Adicione uma cidade para continuar.');
      return;
    }
    gotoStep(1);
  } else if (d.step === 1) {
    if (!d.cities.length) {
      gotoStep(0);
      return;
    }
    if (!Object.keys(d.stays).length) distribute(d);
    gotoStep(2);
  } else if (d.step === 2) {
    if (rangeStarted || (d.start && !d.end)) {
      say('Escolha a data de volta ou use uma duração flexível.');
      return;
    }
    if (d.cities.slice(0, -1).some((c) => !d.stays[c.id])) {
      say('Reserve pelo menos uma noite em cada parada anterior ao destino final.');
      return;
    }
    if (d.cities.reduce((n, p) => n + Number(d.stays[p.id] || 0), 0) !== totalNights(d)) {
      say('Distribua todas as noites antes de continuar.');
      return;
    }
    event('dates_selected');
    gotoStep(3);
  } else if (d.step === 3) {
    event('traveler_profile_selected');
    gotoStep(4);
  } else if (d.step === 4) {
    if (d.sub < 5) {
      d.sub++;
      persist();
      render();
    } else {
      event('preferences_completed');
      gotoStep(5);
    }
  } else if (d.step === 5) {
    if (d.stage === 'intro') {
      d.stage = 'deck';
      event('discover_started');
    } else if (d.stage === 'deck') {
      d.stage = 'review';
      event('discover_completed');
    } else if (d.stage === 'review') d.stage = 'fixed';
    else {
      generate();
      return;
    }
    persist();
    render();
  }
}
function back() {
  if (d.step === 4 && d.sub) {
    d.sub--;
    persist();
    render();
  } else if (d.step === 5 && d.stage !== 'intro') {
    d.stage = { fixed: 'review', review: 'deck', deck: 'intro' }[d.stage];
    persist();
    render();
  } else if (d.step > 0) gotoStep(d.step - 1);
  else location.assign('/?inicio=1');
}
function generate() {
  event('itinerary_generation_started');
  try {
    const p = generateJourney(d, experiences);
    if (d.versions.length >= 5) d.versions.shift();
    d.plan = p;
    d.versions.push({
      at: Date.now(),
      state: JSON.parse(JSON.stringify({ ...d, plan: null, versions: [], history: [] })),
      plan: p,
    });
    event('itinerary_generation_completed');
    event('itinerary_preview_viewed');
    gotoStep(6);
  } catch (e) {
    event('itinerary_generation_failed');
    say(e.message);
  }
}
async function save() {
  if (!d.plan) {
    say('Gere o roteiro antes de salvar.');
    return;
  }
  try {
    await ensureSession();
    if (!boot.user) {
      event('signup_started');
      const next = encodeURIComponent('/explorar?salvar=1');
      modal(
        'Sua viagem merece ficar guardada.',
        '<p>Crie sua conta para salvar seu roteiro, acessar seus ingressos e compartilhar sua viagem.</p><div class="saveMini">' +
          pic(d.cities[0]) +
          '<div><b>' +
          h(d.plan.title) +
          '</b><small>' +
          d.plan.days.length +
          ' dias · ' +
          d.plan.visits +
          (d.plan.visits === 1 ? ' experiência' : ' experiências') +
          '</small></div></div><div class="tools"><a class="btn primary" href="/cadastro?seguir=' +
          next +
          '">' +
          (boot.hosted ? 'Continuar com ChatGPT' : 'Continuar com e-mail') +
          '</a><a class="textLink" href="/login?seguir=' +
          next +
          '">Já tenho uma conta</a></div>',
      );
      return;
    }
    const lean = (state) => ({
      ...state,
      cities: state.cities.map((c) => ({ id: c.id })),
      id: undefined,
      plan: undefined,
      versions: undefined,
      history: undefined,
    });
    const payload = {
      ...lean(d),
      id: d.id,
      previous: d.versions.slice(0, -1).map((v) => lean(v.state)),
    };
    const r = await api('journey/save', payload);
    event('first_trip_saved');
    localStorage.removeItem(key);
    location.replace('/app/viagens/' + r.id + '?boasvindas=1');
  } catch (e) {
    say(e.message);
  }
}
export async function startJourney() {
  const welcome = document.querySelector('#welcomeGlobe'),
    saved = read();
  if (welcome) {
    if (saved?.cities.length)
      document.querySelector('#resumeLink').innerHTML =
        '<a class="textLink" href="/explorar">Continuar minha viagem</a>';
    await mountGlobe(welcome, {
      places: popularPlaces,
      onCity: (p) => location.assign('/explorar?destino=' + encodeURIComponent(p.id)),
      onCountry: (code) => location.assign('/explorar?pais=' + code),
    });
    return;
  }
  root = document.querySelector('#journey');
  if (!root) return;
  d = saved || fresh();
  rangeStarted = !!(d.start && !d.end);
  const q = new URLSearchParams(location.search),
    dest = q.get('destino'),
    guide = q.get('guia');
  if (guide || dest) {
    focusCity = popularPlaces.find((p) => p.photo === guide || p.id === dest);
    if (focusCity) {
      d.step = 0;
      addingCity = !!d.cities.length;
    }
  }
  if (q.get('pais')) {
    countryCode = q.get('pais');
    d.step = 0;
    searchList = await countryPlaces(countryCode);
  }
  if (q.get('salvar') && d.plan) d.step = 6;
  else if (d.step === 6 && !d.plan) d.step = 5;
  month = (d.start || new Date().toLocaleDateString('sv-SE')).slice(0, 7) + '-01';
  root.onclick = async (e) => {
    const n = e.target.closest('[data-j]');
    if (!n) return;
    try {
      await handle(n.dataset.j, n.dataset.v || '', n);
    } catch (error) {
      say(error.message);
    }
  };
  root.onchange = changed;
  root.oninput = typing;
  render();
  ensureSession().catch(() => {});
  if (saved?.analytics) event('return_visit');
  if (q.get('salvar') && boot.user && d.plan) await save();
}
async function chooseCountry(code) {
  const token = ++searchEpoch;
  const ls = await countryPlaces(code);
  if (token !== searchEpoch) return;
  countryCode = code;
  searchList = ls;
  focusCity = null;
  const region = ls[0];
  if (region) globe?.focus({ ...region, type: 'country' });
  updateSearch();
}
function chooseCity(p) {
  searchEpoch++;
  focusCity = p;
  searchList = [];
  countryCode = '';
  globe?.focus(p);
  updateSearch();
}
function confirmPlace() {
  if (!focusCity) return;
  if (!d.cities.some((x) => x.id === focusCity.id)) {
    if (d.cities.length >= 12) throw Error('O limite é de 12 destinos por viagem.');
    d.cities.push(focusCity);
    event(d.cities.length === 1 ? 'destination_selected' : 'additional_destination_added');
  }
  invalidate();
  distribute(d);
  addingCity = false;
  focusCity = null;
  searchList = [];
  countryCode = '';
  gotoStep(1);
}
function searchHTML() {
  const list = searchList.length
    ? searchList
    : focusCity
      ? []
      : countryCode
        ? []
        : popularPlaces
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
            .slice(0, 6);
  return (
    (focusCity
      ? '<div class="cityConfirm">' +
        pic(focusCity) +
        '<div><small>' +
        flag(focusCity.code) +
        ' ' +
        h(focusCity.country) +
        '</small><h2>' +
        h(focusCity.name) +
        '</h2>' +
        button('É para lá que eu vou!', 'confirm', '', 'primary') +
        '</div></div>'
      : '') +
    (countryCode
      ? '<p class="hint">Cidades em ' + h(searchList[0]?.country || countryCode) + '</p>'
      : '') +
    '<div class="searchResults">' +
    list
      .map((p, i) =>
        button(
          (p.type === 'country' ? '◎' : flag(p.code)) +
            ' <span><b>' +
            h(p.name) +
            '</b><small>' +
            h(p.type === 'country' ? 'Explorar cidades' : p.country) +
            '</small></span>',
          'place',
          p.id,
          'searchItem',
        ),
      )
      .join('') +
    '</div>'
  );
}
function updateSearch() {
  const box = root.querySelector('#searchResults');
  if (box) box.innerHTML = searchHTML();
  globe?.update(
    [
      ...new Map(
        [
          ...popularPlaces,
          ...searchList.filter((x) => x.type !== 'country'),
          ...(focusCity ? [focusCity] : []),
          ...d.cities,
        ].map((p) => [p.id, p]),
      ).values(),
    ],
    d.cities,
  );
}
function destination() {
  return (
    title(
      'Onde sua próxima aventura começa?',
      'Explore o mundo ou procure um lugar que você sempre quis conhecer.',
    ) +
    '<div class="destinationGrid"><div class="worldStage"><div class="worldHalo"></div><div class="globe" id="pickerGlobe"></div><div class="worldCaption">Arraste para explorar</div></div><section class="placePanel"><label class="searchLabel">Pesquise uma cidade ou país<input id="citySearch" type="search" autocomplete="off" placeholder="Cidade, país ou região"></label><div id="searchResults">' +
    searchHTML() +
    '</div></section></div>'
  );
}
function journey() {
  return (
    title('Vamos ficar por aqui ou explorar outros lugares?') +
    choices(
      [
        ['single', 'Um destino', 'city', 'Quero aproveitar esse lugar com calma.'],
        ['multi', 'Vários destinos', 'route', 'Quero conhecer mais lugares pelo caminho.'],
      ],
      'journey',
      d.multi ? 'multi' : 'single',
    ) +
    '<div class="jRoute">' +
    d.cities
      .map(
        (p, i) =>
          '<div class="cityStop" draggable="true" data-drag="' +
          h(p.id) +
          '"><b class="stopNum">' +
          (i + 1) +
          '</b><div><strong>' +
          h(p.name) +
          '</strong><small>' +
          flag(p.code) +
          ' ' +
          h(p.country) +
          '</small></div>' +
          (d.multi
            ? '<div class="inlineControls">' +
              (i ? button('↑', 'move', i + '|-1', 'round', 'aria-label="Mover para antes"') : '') +
              (i < d.cities.length - 1
                ? button('↓', 'move', i + '|1', 'round', 'aria-label="Mover para depois"')
                : '') +
              (d.cities.length > 1
                ? button('×', 'removeCity', i, 'round', 'aria-label="Remover cidade"')
                : '') +
              '</div>'
            : '') +
          '</div>' +
          (i
            ? '<label class="legMode">Até ' +
              h(p.name) +
              '<select data-mode="' +
              h(p.id) +
              '">' +
              ['Ainda não decidi', 'Avião', 'Trem', 'Carro', 'Ônibus']
                .map(
                  (x) =>
                    '<option ' + (d.modes[p.id] === x ? 'selected' : '') + '>' + x + '</option>',
                )
                .join('') +
              '</select></label>'
            : ''),
      )
      .join('') +
    '</div>' +
    (d.multi
      ? '<div class="tools">' +
        button('+ Adicionar cidade', 'addCity') +
        (d.cities.length > 2 ? button('Sugerir sequência', 'sequence') : '') +
        '</div>'
      : '')
  );
}
function calendar() {
  const first = new Date(month + 'T12:00Z'),
    n = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate(),
    label = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    title(
      'Quando começa a sua aventura?',
      'Escolha as datas ou comece com uma duração aproximada.',
    ) +
    '<div class="dateLayout"><div class="calendar"><div class="monthHead">' +
    button('‹', 'month', '-1', 'round', 'aria-label="Mês anterior"') +
    '<b>' +
    h(label) +
    '</b>' +
    button('›', 'month', '1', 'round', 'aria-label="Próximo mês"') +
    '</div><div class="dates">' +
    weekdays.map((v) => '<small>' + v + '</small>').join('') +
    '<i></i>'.repeat(first.getUTCDay()) +
    Array.from({ length: n }, (_, i) => {
      const day = month.slice(0, 8) + String(i + 1).padStart(2, '0');
      return button(
        String(i + 1),
        'date',
        day,
        'date ' +
          (day === d.start || day === d.end
            ? 'edge'
            : d.start && day > d.start && day < d.end
              ? 'within'
              : ''),
        'aria-label="' + h(fmtDay(day)) + '"',
      );
    }).join('') +
    '</div></div><aside class="dateSummary"><span class="overline">Sua estadia</span><h2>' +
    (d.start
      ? h(niceDate(d.start)) + (d.end ? ' — ' + h(niceDate(d.end)) : ' · escolha a volta')
      : 'Datas flexíveis') +
    '</h2><p>' +
    (d.start && !d.end
      ? 'Selecione o último dia.'
      : totalNights(d) +
        1 +
        ' dias · ' +
        totalNights(d) +
        ' noites' +
        (!d.start ? ' na prévia' : '')) +
    '</p><div class="chipSet">' +
    [
      ['Fim de semana', 2],
      ['3 a 5 dias', 4],
      ['Uma semana', 7],
      ['Duas semanas', 14],
      ['Ainda não sei', 0],
    ]
      .map(([l, v]) =>
        button(
          l,
          'flex',
          v,
          'chip ' + (!d.start && (d.unsure ? v === 0 : d.approx === v) ? 'chosen' : ''),
        ),
      )
      .join('') +
    '</div></aside></div>' +
    (d.cities.length > 1 && !(d.start && !d.end)
      ? '<section class="stayPanel"><h3>Distribua ' +
        totalNights(d) +
        ' noites pela viagem</h3>' +
        d.cities.map((p) => count(p.name, d.stays[p.id] || 0, 'stay:' + p.id)).join('') +
        '<small>O dia da mudança inclui uma margem para o deslocamento.</small></section>'
      : '')
  );
}
function travelers() {
  return (
    title('Quem embarca nessa aventura com você?') +
    choices(profiles, 'profile', d.profile) +
    '<div class="partyPanel"><p>' +
    h(profiles.find((x) => x[0] === d.profile)?.[3]) +
    '</p>' +
    count(d.profile === 'Família' ? 'Adultos' : 'Viajantes', d.adults, 'adults') +
    (d.profile === 'Família' ? count('Crianças', d.kids, 'kids') : '') +
    '</div>'
  );
}
function style() {
  const configs = [
    ['pace', ['Devagar e sempre', 'Um pouco de tudo', 'Quero viver tudo']],
    ['curiosity', ['Clássicos', 'Uma mistura dos dois', 'Lugares pouco conhecidos']],
    null,
    ['tier', ['Econômico', 'Confortável', 'Premium', 'Sem preferência']],
    [
      'transport',
      [
        'Caminhada',
        'Transporte público',
        'Carro por aplicativo',
        'Carro alugado',
        'Combinar opções',
        'Ainda não sei',
      ],
    ],
  ];
  let inner = '';
  if (d.sub === 2)
    inner =
      '<div class="interestGrid">' +
      interests
        .map((s, i) =>
          button(
            clay(categoryArt[i], 42) +
              '<span>' +
              h(s) +
              '</span>' +
              (d.interests.includes(s) ? '<i>✓</i>' : ''),
            'interest',
            s,
            'interest ' + (d.interests.includes(s) ? 'chosen' : ''),
            'aria-pressed="' + d.interests.includes(s) + '"',
          ),
        )
        .join('') +
      '</div>';
  else if (d.sub === 5)
    inner =
      '<p class="hint">Opcional. Estas escolhas ficam neste navegador até você salvar a viagem.</p><div class="chipSet">' +
      [
        'Ambientes internos',
        'Começar mais tarde',
        'Mais pausas',
        'Mobilidade reduzida',
        'Acessibilidade',
        'Restrições alimentares',
      ]
        .map((v) =>
          button(
            (d.special.includes(v) ? '✓ ' : '') + v,
            'special',
            v,
            'chip ' + (d.special.includes(v) ? 'chosen' : ''),
            'aria-pressed="' + d.special.includes(v) + '"',
          ),
        )
        .join('') +
      '</div>';
  else {
    const [field, opts] = configs[d.sub];
    inner = choices(
      opts.map((v, i) => [
        v,
        v,
        optArt[v],
        d.sub === 0
          ? [
              'Tempo para explorar sem pressa.',
              'Passeios e pausas em equilíbrio.',
              'Mais experiências a cada dia.',
            ][i]
          : '',
      ]),
      field,
      d[field],
    );
    if (d.sub === 3)
      inner +=
        '<label class="jfield">Orçamento exato (opcional) · ' +
        h(currency()) +
        '<input id="budget" inputmode="decimal" value="' +
        h(d.budget) +
        '" placeholder="0,00"></label>';
  }
  return (
    '<span class="subcount">Seu estilo · ' +
    (d.sub + 1) +
    ' de 6</span>' +
    title(styleTitles[d.sub]) +
    inner
  );
}
function currency() {
  return ['BRL', 'EUR', 'USD', 'GBP', 'ARS', 'CAD', 'CHF', 'AUD'].includes(d.cities[0]?.currency)
    ? d.cities[0].currency
    : 'BRL';
}
function artFor(e) {
  return categoryArt[interests.indexOf(e.category)] || 'camera';
}
export function experienceCard(e, city) {
  return (
    '<article class="experienceCard" tabindex="0" aria-label="' +
    h(e.title) +
    '"><div class="experiencePhoto">' +
    (e.imageLocal
      ? '<img src="/img/' + h(e.imageLocal) + '" alt="' + h(e.title) + '">'
      : e.photo
        ? '<img src="/img/' +
          h(e.photo) +
          '.jpg" alt="Vista do destino"><small>Vista de ' +
          h(city) +
          '</small>'
        : clay(artFor(e), 130)) +
    '</div><div class="experienceCopy"><span class="overline">' +
    h(e.category) +
    ' · ' +
    h(city) +
    '</span><h2>' +
    h(e.title) +
    '</h2><p>' +
    h(e.description || 'Sugestão para explorar ' + city + '.') +
    '</p><small>Reserve cerca de ' +
    e.minutes +
    ' min no roteiro · estimativa</small></div></article>'
  );
}
export function swipeCard(el, choose) {
  if (!el) return;
  let x,
    y,
    moved = false;
  el.onpointerdown = (e) => {
    x = e.clientX;
    y = e.clientY;
    moved = false;
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (x == null) return;
    const dx = e.clientX - x;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - y)) {
      moved = true;
      el.style.transform =
        'translateX(' +
        Math.max(-100, Math.min(100, dx * 0.42)) +
        'px) rotate(' +
        dx * 0.025 +
        'deg)';
      el.dataset.direction = dx > 0 ? 'Quero conhecer' : 'Vou passar';
    }
  };
  el.onpointercancel = () => {
    x = null;
    el.style.transform = '';
    delete el.dataset.direction;
  };
  el.onpointerup = (e) => {
    const dx = e.clientX - x,
      dy = e.clientY - y;
    el.onpointercancel();
    if (moved && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) choose(dx > 0 ? 'yes' : 'no');
  };
  el.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      choose(e.key === 'ArrowRight' ? 'yes' : 'no');
    }
  };
}
export function experienceInfo(e, city) {
  return (
    '<div class="detailSheet">' +
    experienceCard(e, city) +
    '<dl><dt>Preço, horários e reserva</dt><dd>Informação a confirmar.</dd><dt>Acessibilidade</dt><dd>Informação a confirmar com o local.</dd></dl><div class="tools"><a class="textLink" target="_blank" rel="noreferrer" href="' +
    h(e.source) +
    '">Consultar fonte geográfica</a><a class="textLink" target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
    e.lat +
    ',' +
    e.lon +
    '">Ver no mapa</a></div></div>'
  );
}
const deck = () => recommend(experiences, d).filter((e) => !d.deckCity || e.cityId === d.deckCity);
function decide(v, id) {
  const e = dex.get(id) || deck()[0];
  if (!e) return;
  d.history.push({ id: e.id, was: d.decisions[e.id] || '' });
  d.decisions[e.id] = v;
  invalidate();
  event({ yes: 'experience_accepted', no: 'experience_rejected', maybe: 'experience_saved' }[v]);
  persist();
  render();
}
function discover() {
  if (d.stage === 'intro')
    return (
      '<div class="discoverIntro">' +
      clay('camera', 100) +
      title(
        'O que você quer viver nessa viagem?',
        'Deslize para escolher as experiências que combinam com você. Você também pode usar os botões.',
      ) +
      '<div class="gestureKey"><span>← Vou passar</span><span>Quero conhecer →</span></div>' +
      button('Pular e montar automaticamente', 'skip') +
      '</div>'
    );
  if (d.stage === 'deck') {
    const e = deck()[0];
    return (
      title('Descubra o seu próximo passeio') +
      '<div class="chipSet">' +
      button('Todos os destinos', 'deckCity', '', 'chip ' + (!d.deckCity ? 'chosen' : '')) +
      d.cities
        .map((c) =>
          button(h(c.name), 'deckCity', c.id, 'chip ' + (d.deckCity === c.id ? 'chosen' : '')),
        )
        .join('') +
      '</div><div class="deckWrap">' +
      (e
        ? experienceCard(e, d.cities.find((c) => c.id === e.cityId).name) +
          '<div class="decisionBar">' +
          button('× <span>Vou passar</span>', 'decide', 'no', 'decision') +
          button('◇ <span>Talvez</span>', 'decide', 'maybe', 'decision') +
          button('♥ <span>Quero conhecer</span>', 'decide', 'yes', 'decision like') +
          '</div><div class="tools">' +
          button('Detalhes', 'info', e.id) +
          button('Desfazer', 'undo', '', 'soft', d.history.length ? '' : 'disabled') +
          '</div>'
        : '<div class="empty"><h3>' +
          (d.history.length
            ? 'Você chegou ao fim desta seleção.'
            : 'Ainda não há sugestões verificadas para este destino.') +
          '</h3><p>Continue para revisar suas escolhas e incluir compromissos.</p></div>') +
      '</div>'
    );
  }
  if (d.stage === 'review') {
    const rows = Object.entries(d.decisions);
    return (
      title(
        'Suas escolhas de viagem',
        rows.filter((x) => x[1] === 'yes').length + ' experiências para conhecer.',
      ) +
      ['yes', 'maybe', 'no']
        .map(
          (type) =>
            '<details class="reviewGroup" ' +
            (type === 'yes' ? 'open' : '') +
            '><summary>' +
            { yes: 'Quero conhecer', maybe: 'Talvez', no: 'Vou passar' }[type] +
            ' · ' +
            rows.filter((x) => x[1] === type).length +
            '</summary>' +
            rows
              .filter((x) => x[1] === type)
              .map(([id]) => {
                const e = dex.get(id);
                if (!e) return '';
                return (
                  '<div class="reviewRow"><span><b>' +
                  h(e.title) +
                  '</b><small>' +
                  h(d.cities.find((c) => c.id === e.cityId)?.name) +
                  ' · ' +
                  h(e.category) +
                  '</small></span><div>' +
                  (type === 'yes'
                    ? button(
                        d.must[id] ? '★ Não posso perder' : '☆ Se der tempo',
                        'priority',
                        id,
                        'chip',
                      )
                    : button('Quero conhecer', 'recover', id, 'chip')) +
                  button('Remover escolha', 'resetOne', id, 'chip') +
                  '</div></div>'
                );
              })
              .join('') +
            '</details>',
        )
        .join('') +
      button('Voltar às descobertas', 'more')
    );
  }
  return (
    title(
      'Já tem alguma reserva confirmada?',
      'Inclua apenas o compromisso e a hora. Os documentos podem ser adicionados depois de salvar a viagem.',
    ) +
    '<div class="tools">' +
    button('+ Incluir compromisso', 'fixedAdd') +
    '</div>' +
    d.fixed
      .map(
        (f) =>
          '<div class="reviewRow"><span><b>' +
          h(f.title) +
          '</b><small>Dia ' +
          f.day +
          ' · ' +
          h(f.time) +
          '–' +
          h(f.finish) +
          '</small></span>' +
          button('Remover', 'fixedRemove', f.id, 'chip') +
          '</div>',
      )
      .join('')
  );
}
function preview() {
  const p = d.plan;
  if (!p)
    return (
      title('Sua viagem está pronta para revisão') +
      button('Gerar roteiro', 'generate', '', 'primary')
    );
  return (
    title(
      'Sua próxima aventura está pronta.',
      'Criamos uma viagem que combina com você, suas escolhas e seu jeito de explorar o mundo.',
    ) +
    '<div class="previewCover">' +
    pic(d.cities[0]) +
    '<div><span class="overline">Seu guia de viagem</span><h2>' +
    h(p.title) +
    '</h2><p>' +
    p.days.length +
    ' dias · ' +
    (d.adults + d.kids) +
    (d.adults + d.kids === 1 ? ' viajante' : ' viajantes') +
    ' · ' +
    p.visits +
    (p.visits === 1 ? ' experiência' : ' experiências') +
    '</p><p>' +
    h(d.cities.map((c) => c.name).join(' → ')) +
    '</p></div></div><div class="previewActions">' +
    button('Salvar minha viagem', 'save', '', 'primary') +
    button('Editar escolhas', 'more') +
    button('Alterar ritmo', 'pace') +
    button('Otimizar novamente', 'generate') +
    button('Mapa geral', 'map') +
    (d.versions.length > 1 ? button('Versões anteriores', 'versions') : '') +
    '</div>' +
    p.days
      .map(
        (day, i) =>
          '<details class="dayBlock" ' +
          (!i ? 'open' : '') +
          '><summary><span class="dayTag">Dia ' +
          day.number +
          '</span><span><b>' +
          h(day.city) +
          ' · ' +
          h(
            day.items.find((x) => !x.fixed)?.title ||
              (day.items.length ? 'Compromissos confirmados' : 'Tempo livre'),
          ) +
          '</b><small>' +
          h(day.day ? fmtDay(day.day) : 'Datas flexíveis') +
          ' · ' +
          day.items.length +
          (day.items.length === 1 ? ' compromisso' : ' compromissos') +
          '</small></span></summary>' +
          (day.photo
            ? '<img class="dayPhoto" loading="lazy" src="/img/' +
              h(day.photo) +
              '.jpg" alt="Vista de ' +
              h(day.city) +
              '">'
            : '') +
          (day.transfer
            ? '<p class="transferHint">' +
              h(p.transfers.find((t) => t.day === day.number)?.mode) +
              ' · cerca de ' +
              (p.transfers.find((t) => t.day === day.number)?.minutes / 60 || 0) +
              ' h reservadas para deslocamento. Confirme o horário de chegada.</p>'
            : '') +
          (day.items.length
            ? day.items
                .map(
                  (a) =>
                    '<div class="dayLine"><time>' +
                    h(a.time) +
                    '</time><div><b>' +
                    h(a.title) +
                    '</b><small>' +
                    h(
                      a.fixed
                        ? 'Reserva fixa'
                        : a.priority
                          ? 'Não posso perder'
                          : 'Visita sugerida',
                    ) +
                    ' · até ' +
                    h(a.finish) +
                    (a.margin ? ' · margem estimada ' + a.margin + ' min' : '') +
                    '</small></div></div>',
                )
                .join('')
            : '<p>Dia livre para explorar.</p>') +
          (day.items.some((i) => i.lat != null)
            ? button('Mapa do dia', 'map', day.number, 'chip')
            : '') +
          '</details>',
      )
      .join('') +
    (p.alternatives.length
      ? '<section class="reviewGroup"><h3>Alternativas</h3>' +
        p.alternatives
          .map((e) => '<p><b>' + h(e.title) + '</b> · ' + h(e.reason) + '</p>')
          .join('') +
        '</section>'
      : '') +
    '<p class="hint">Horários de visitas são propostas. Confira abertura, acessibilidade e transporte antes de sair.</p>'
  );
}
function render() {
  const epoch = ++renderId;
  globe?.destroy();
  globe = null;
  mapObject?.remove();
  mapObject = null;
  const renderers = [destination, journey, calendar, travelers, style, discover, preview];
  let advance =
    d.step === 0
      ? 'Continuar'
      : d.step === 5
        ? {
            intro: 'Começar descobertas',
            deck: 'Revisar escolhas',
            review: 'Continuar',
            fixed: 'Montar meu roteiro',
          }[d.stage]
        : 'Continuar';
  root.innerHTML =
    '<div class="jwrap"><nav class="chapterNav" aria-label="Capítulos da viagem">' +
    chapters
      .map((s, i) =>
        button(
          '<b>' + (i < d.step ? '✓' : i + 1) + '</b><span>' + s + '</span>',
          'step',
          i,
          'chapter ' + (d.step === i ? 'current' : ''),
          (i > d.maxStep || (i === 6 && !d.plan) ? 'disabled' : '') +
            (i === d.step ? ' aria-current="step"' : '') +
            ' aria-label="' +
            h('Capítulo ' + (i + 1) + ' · ' + s) +
            '"',
        ),
      )
      .join('') +
    '</nav><section class="chapterBody">' +
    renderers[d.step]() +
    '</section><p id="jstatus" role="alert" tabindex="-1">' +
    h(status) +
    '</p><div class="chapterFoot">' +
    button('Voltar', 'back') +
    '<span class="hint">Capítulo ' +
    (d.step + 1) +
    ' de 7</span>' +
    (d.step < 6 ? button(advance, 'next', '', 'primary') : '') +
    '</div><details class="draftSettings"><summary>Rascunho neste dispositivo</summary><p>Suas escolhas ficam disponíveis por sete dias neste navegador.</p><label><input type="checkbox" id="analytics" ' +
    (d.analytics ? 'checked' : '') +
    '> Permitir contagem anônima das etapas utilizadas</label>' +
    button('Apagar e recomeçar', 'restart', '', 'quiet') +
    '</details></div>';
  if (d.step === 0) {
    const host = root.querySelector('#pickerGlobe');
    mountGlobe(host, {
      places: [...popularPlaces, ...d.cities],
      selected: d.cities,
      focus: focusCity || d.cities.at(-1),
      onCountry: chooseCountry,
      onCity: chooseCity,
    })
      .then((g) => {
        if (epoch !== renderId) g.destroy();
        else globe = g;
      })
      .catch(() => {
        host.textContent = 'Use a busca para escolher seu destino.';
      });
  }
  if (d.step === 1)
    root.querySelectorAll('[data-drag]').forEach((n) => {
      n.ondragstart = (e) => {
        dragId = n.dataset.drag;
        e.dataTransfer.setData('text/plain', dragId);
      };
      n.ondragover = (e) => e.preventDefault();
      n.ondrop = (e) => {
        e.preventDefault();
        const a = d.cities.findIndex((p) => p.id === dragId),
          b = d.cities.findIndex((p) => p.id === n.dataset.drag);
        if (a >= 0 && b >= 0) {
          d.cities.splice(b, 0, d.cities.splice(a, 1)[0]);
          invalidate();
          persist();
          render();
        }
      };
    });
  if (d.stage === 'deck' && d.step === 5)
    swipeCard(root.querySelector('.experienceCard'), (v) => decide(v));
}
async function typing(e) {
  if (e.target.id === 'budget') {
    d.budget = e.target.value;
    invalidate();
    persist();
    return;
  }
  if (e.target.id !== 'citySearch') return;
  const epoch = ++searchEpoch,
    q = e.target.value;
  focusCity = null;
  countryCode = '';
  try {
    const rows = await searchPlaces(q);
    if (epoch !== searchEpoch) return;
    searchList = rows;
    event('destination_searched');
    updateSearch();
    if (!rows.length)
      root.querySelector('#searchResults').textContent =
        'Nenhum destino encontrado. Tente outra grafia.';
  } catch (err) {
    say(err.message);
  }
}
function changed(e) {
  if (e.target.dataset.mode) {
    d.modes[e.target.dataset.mode] = e.target.value;
    invalidate();
    persist();
  }
  if (e.target.id === 'analytics') {
    d.analytics = e.target.checked;
    persist();
    if (d.analytics) event('onboarding_started');
  }
}
async function handle(a, v, n) {
  if (a === 'next') {
    takeNext();
    return;
  }
  if (a === 'back') {
    back();
    return;
  }
  if (a === 'step') {
    if (+v <= d.maxStep) gotoStep(+v);
    return;
  }
  if (a === 'confirm') {
    confirmPlace();
    return;
  }
  if (a === 'place') {
    const p = [...searchList, ...popularPlaces].find((x) => x.id === v);
    if (p?.type === 'country') await chooseCountry(p.code);
    else if (p) chooseCity(p);
    return;
  }
  if (a === 'choice') {
    const field = n.dataset.field;
    if (field === 'journey') {
      if (v === 'single' && d.cities.length > 1 && !confirm('Manter somente o primeiro destino?'))
        return;
      if (v === 'single') {
        d.cities = d.cities.slice(0, 1);
        prune();
        distribute(d);
      }
      d.multi = v === 'multi';
    } else if (field === 'profile') {
      d.profile = v;
      d.adults = v === 'Individual' || v === 'Trabalho' ? 1 : v === 'Amigos' ? 3 : 2;
      d.kids = v === 'Família' ? 1 : 0;
    } else d[field] = v;
  }
  if (a === 'addCity') {
    d.multi = true;
    addingCity = true;
    focusCity = null;
    gotoStep(0);
    return;
  }
  if (a === 'move') {
    const [i, by] = v.split('|').map(Number);
    d.cities.splice(i + by, 0, d.cities.splice(i, 1)[0]);
  }
  if (a === 'removeCity') {
    if (!confirm('Remover a cidade e suas escolhas desta viagem?')) return;
    d.cities.splice(+v, 1);
    prune();
    distribute(d);
  }
  if (a === 'sequence') {
    const seq = citySequence(d.cities);
    if (
      confirm(
        'Sequência sugerida por proximidade geográfica: ' +
          seq.map((p) => p.name).join(' → ') +
          '. Aplicar?',
      )
    )
      d.cities = seq;
  }
  if (a === 'month') {
    const x = new Date(month + 'T12:00Z');
    x.setUTCMonth(x.getUTCMonth() + Number(v));
    month = x.toISOString().slice(0, 10);
    render();
    return;
  }
  if (a === 'date') {
    if (!rangeStarted) {
      d.start = v;
      d.end = '';
      rangeStarted = true;
    } else {
      let s = d.start;
      d.start = s < v ? s : v;
      d.end = s < v ? v : s;
      if (dayDiff(d.start, d.end) > 365) {
        d.start = s;
        d.end = '';
        say('Selecione um intervalo de até 366 dias.');
        return;
      }
      rangeStarted = false;
      distribute(d);
    }
    d.unsure = false;
  }
  if (a === 'flex') {
    d.start = '';
    d.end = '';
    rangeStarted = false;
    d.unsure = v === '0';
    d.approx = Number(v) || 4;
    distribute(d);
  }
  if (a === 'counter') {
    const [field, delta] = v.split('|');
    if (field.startsWith('stay:')) {
      const id = field.slice(5),
        value = (d.stays[id] || 0) + Number(delta);
      if (value < 0 || value > totalNights(d)) return;
      d.stays[id] = value;
    } else {
      const min = field === 'adults' ? 1 : 0;
      d[field] = Math.min(49, Math.max(min, d[field] + Number(delta)));
    }
  }
  if (a === 'interest' || a === 'special') {
    const arr = a === 'interest' ? d.interests : d.special;
    const i = arr.indexOf(v);
    if (i < 0) arr.push(v);
    else arr.splice(i, 1);
  }
  if (a === 'deckCity') {
    d.deckCity = v;
    persist();
    render();
    return;
  }
  if (a === 'decide') {
    decide(v);
    return;
  }
  if (a === 'undo') {
    const o = d.history.pop();
    if (o) {
      if (o.was) d.decisions[o.id] = o.was;
      else delete d.decisions[o.id];
      delete d.must[o.id];
    }
  }
  if (a === 'info') {
    const e = dex.get(v);
    event('experience_details_opened');
    const m = modal(
      e.title,
      experienceInfo(e, d.cities.find((c) => c.id === e.cityId)?.name) +
        '<div class="tools">' +
        ['yes', 'maybe', 'no']
          .map((t, i) =>
            button(['Quero conhecer', 'Guardar para depois', 'Vou passar'][i], 'detailPick', t),
          )
          .join('') +
        '</div>',
    );
    m.querySelectorAll('[data-j]').forEach(
      (b) =>
        (b.onclick = () => {
          dialog.close();
          decide(b.dataset.v, v);
        }),
    );
    return;
  }
  if (a === 'priority') d.must[v] = !d.must[v];
  if (a === 'recover') d.decisions[v] = 'yes';
  if (a === 'resetOne') {
    delete d.decisions[v];
    delete d.must[v];
  }
  if (a === 'more') {
    d.stage = 'deck';
    gotoStep(5);
    return;
  }
  if (a === 'skip') d.stage = 'fixed';
  if (a === 'fixedRemove') d.fixed = d.fixed.filter((f) => f.id !== v);
  if (a === 'fixedAdd') {
    fixedForm();
    return;
  }
  if (a === 'pace') {
    d.sub = 0;
    gotoStep(4);
    return;
  }
  if (a === 'generate') {
    generate();
    return;
  }
  if (a === 'save') {
    await save();
    return;
  }
  if (a === 'versions') {
    const m = modal(
      'Versões da prévia',
      d.versions
        .map((x, i) =>
          button('Versão ' + (i + 1) + ' · ' + x.plan.visits + ' experiências', 'restore', i),
        )
        .join(''),
    );
    m.querySelectorAll('button').forEach(
      (b) =>
        (b.onclick = () => {
          const version = d.versions[+b.dataset.v];
          d = {
            ...d,
            ...version.state,
            versions: d.versions,
            plan: version.plan,
            step: 6,
            maxStep: 6,
          };
          dialog.close();
          persist();
          render();
        }),
    );
    return;
  }
  if (a === 'map') {
    const { mountMap } = await import('./map.js');
    mapObject?.remove();
    const body = modal(
      v ? 'Mapa do dia ' + v : 'Mapa do roteiro',
      '<div id="mapCanvas"></div><p>Os números mostram a sequência das visitas.</p>',
    );
    mapObject = await mountMap(
      body.querySelector('#mapCanvas'),
      d.plan.days
        .filter((day) => !v || day.number === Number(v))
        .flatMap((day) =>
          day.items
            .filter((i) => i.lat != null)
            .map((i) => ({
              title: i.title,
              day: day.day,
              time: i.time,
              kind: 'roteiro',
              data: { lat: i.lat, lon: i.lon, category: i.category },
            })),
        ),
    );
    return;
  }
  if (a === 'restart') {
    if (!confirm('Apagar este rascunho do dispositivo e começar de novo?')) return;
    localStorage.removeItem(key);
    location.assign('/explorar');
    return;
  }
  invalidate();
  persist();
  render();
}
function prune() {
  const ids = new Set(d.cities.map((p) => p.id));
  d.fixed = d.fixed.filter((f) => ids.has(f.cityId));
  for (const key of Object.keys(d.decisions))
    if (!ids.has(dex.get(key)?.cityId)) {
      delete d.decisions[key];
      delete d.must[key];
    }
  d.deckCity = '';
}
function fixedForm() {
  const m = modal(
    'Compromisso confirmado',
    '<form class="form" id="fixedForm"><div class="fields"><label>Compromisso<input name="title" maxlength="100" required></label><label>Tipo<select name="type">' +
      ['Chegada', 'Partida', 'Hospedagem', 'Restaurante', 'Ingresso', 'Aluguel de carro', 'Outro']
        .map((x) => '<option>' + x + '</option>')
        .join('') +
      '</select></label><label>Cidade<select name="cityId">' +
      d.cities.map((c) => '<option value="' + h(c.id) + '">' + h(c.name) + '</option>').join('') +
      '</select></label><label>Dia da viagem<input name="day" type="number" min="1" max="' +
      (totalNights(d) + 1) +
      '" value="1" required></label><label>Início local<input type="time" name="time" required></label><label>Fim local<input type="time" name="finish" required></label></div><p class="formError" role="alert"></p><button class="btn primary">Adicionar compromisso</button></form>',
  );
  m.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.finish <= f.time) {
      m.querySelector('.formError').textContent = 'O fim precisa ser posterior ao início.';
      return;
    }
    d.fixed.push({ ...f, id: crypto.randomUUID(), day: Number(f.day) });
    invalidate();
    persist();
    dialog.close();
    render();
  };
}
