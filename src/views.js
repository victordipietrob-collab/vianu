import { transportGuides, transportGuidesReviewedOn } from './transport-guides.js';
import { names } from './catalog.js';
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
import { icon } from '../public/icons.js';
export { icon };
export const logo = () => '<a class="brand" href="/" aria-label="Vianu, início">vianu</a>';
export const photoSlugs = [
  'lisboa',
  'paris',
  'buenos-aires',
  'roma',
  'rio-de-janeiro',
  'foz-do-iguacu',
  'barcelona',
  'nova-york',
  'sao-paulo',
  'londres',
  'miami',
  'orlando',
];
export const pic = (slug, cls = '') =>
  photoSlugs.includes(slug)
    ? '<img class="' + cls + '" src="/img/' + slug + '.jpg" alt="" loading="lazy">'
    : '<div class="cityArt ' + cls + '">' + icon('compass', 54) + '</div>';
export const cash = (n) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n / 100);
export function shell(
  title,
  body,
  boot = {},
  desc = 'Organize voos, reservas, ingressos, roteiro e despesas da sua viagem na Vianu.',
) {
  return (
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#300030"><meta name="description" content="' +
    esc(desc) +
    '"><title>' +
    esc(title) +
    ' · Vianu</title><link rel="icon" href="/icone.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/journey.css"></head><body><a class="skip" href="#main">Pular para o conteúdo</a>' +
    body +
    '<dialog id="dialog"><button id="close" class="close" aria-label="Fechar">×</button><div id="dialog-body"></div></dialog><div id="toast" role="status"></div><script type="application/json" id="boot">' +
    JSON.stringify(boot).replace(/</g, '\\u003c') +
    '</script><script type="module" src="/client.js"></script></body></html>'
  );
}
function header(u) {
  return (
    '<header class="head"><div class="wrap headerin">' +
    logo() +
    '<nav aria-label="Navegação principal"><a href="/como-funciona">Como funciona</a><a href="/funcionalidades">Funcionalidades</a><a href="/planos">Planos</a><a href="/destinos">Destinos</a></nav><div class="headRight">' +
    (u
      ? '<a class="btn primary small" href="/app">Minhas viagens</a>'
      : '<a class="login" href="/login">Entrar</a><a class="btn primary small" href="/explorar">Começar viagem</a>') +
    '<details class="mobileMenu"><summary aria-label="Menu">' +
    icon('menu') +
    '</summary><div><a href="/como-funciona">Como funciona</a><a href="/funcionalidades">Funcionalidades</a><a href="/planos">Planos</a><a href="/destinos">Destinos</a><a href="/login">Entrar</a></div></details></div></div></header>'
  );
}
const footer = () =>
  '<footer><div class="wrap foot">' +
  logo() +
  '<p>Organize menos. Viva mais.</p><nav><a href="/sobre">Sobre</a><a href="/ajuda">Ajuda e contato</a><a href="/termos">Termos</a><a href="/privacidade">Privacidade</a></nav><small>Português (BR) · BRL</small></div></footer>';
const featureList = [
  ['case', 'Reservas', 'Reúna voos, hotéis e experiências, onde quer que você tenha reservado.'],
  ['route', 'Roteiro', 'Organize cada dia e proteja os horários das reservas confirmadas.'],
  ['wallet', 'Wallet', 'Encontre o ingresso e abra o arquivo original na hora de apresentar.'],
  ['card', 'Despesas', 'Veja o saldo da viagem e divida a conta entre os viajantes.'],
  ['pin', 'Deslocamentos', 'Abra os endereços do roteiro no seu aplicativo de mapas.'],
  ['people', 'Viajantes', 'Convide quem vai com você e escolha o que cada pessoa pode editar.'],
];
const features = () =>
  '<div class="featureGrid">' +
  featureList
    .map(
      ([i, t, d]) =>
        '<article><div class="glyph">' +
        icon(i) +
        '</div><h3>' +
        t +
        '</h3><p>' +
        d +
        '</p></article>',
    )
    .join('') +
  '</div>';
const steps = () =>
  '<div class="steps">' +
  [
    ['Crie sua viagem', 'Escolha o destino, as datas e quem vai com você.'],
    ['Adicione suas reservas', 'Guarde PDFs e imagens ou preencha os dados manualmente.'],
    ['Conecte seus planos', 'Associe reservas, documentos e atividades de cada dia.'],
    ['Aproveite a viagem', 'Consulte seu próximo compromisso, o ingresso e o saldo.'],
  ]
    .map(
      ([t, d], i) =>
        '<article><b>' +
        String(i + 1).padStart(2, '0') +
        '</b><h3>' +
        t +
        '</h3><p>' +
        d +
        '</p></article>',
    )
    .join('') +
  '</div>';
const tiles = (gs) =>
  '<div class="tiles">' +
  gs
    .map(
      (g) =>
        '<a class="tile" href="/destinos/' +
        esc(g.slug) +
        '">' +
        pic(g.slug) +
        '<span>' +
        esc(g.country) +
        '</span><h3>' +
        esc(g.city) +
        '</h3></a>',
    )
    .join('') +
  '</div>';
const pricing = (ps) =>
  '<div class="prices">' +
  ps
    .map(
      (p) =>
        '<article><h3>' +
        names[p.code] +
        '</h3><div class="price">' +
        (p.price ? cash(p.price) : 'Grátis') +
        '</div><small>' +
        {
          free: 'Para começar a organizar',
          pass: 'Por viagem · pagamento único',
          plus: 'Por ano · renovação anual',
        }[p.code] +
        '</small><p>' +
        p.trips +
        (p.trips === 1 ? ' viagem ativa' : ' viagens ativas') +
        ' · ' +
        p.docs +
        ' documentos por viagem · ' +
        p.people +
        ' participantes · ' +
        p.storage +
        ' MB por viagem.</p><p>' +
        p.ai +
        ' solicitações de IA por pessoa/viagem ao mês, quando o serviço estiver disponível.</p><p>' +
        (p.code === 'pass'
          ? 'Benefícios até ' + p.days + ' dias após o retorno.'
          : p.code === 'plus'
            ? 'Cancelamento no portal da assinatura.'
            : 'Roteiro, reservas, checklist e despesas manuais.') +
        '</p><a class="btn outline" href="' +
        (p.code === 'free' ? '/explorar' : '/app/assinatura') +
        '">' +
        (p.code === 'free' ? 'Começar grátis' : 'Consultar contratação') +
        '</a></article>',
    )
    .join('') +
  '</div>';
export function demoCard() {
  return (
    '<div class="tripMock"><div class="mockHead"><span>' +
    icon('case', 17) +
    ' Minha viagem</span><small>Demonstração</small></div><h3>Um dia em Lisboa</h3><div class="mockRow"><i>' +
    icon('plane', 18) +
    '</i><div><b>Chegada a Lisboa</b><small>Voo de ida</small></div><strong>08:40</strong></div><div class="mockRow"><i>' +
    icon('hotel', 18) +
    '</i><div><b>Check-in no hotel</b><small>Hospedagem</small></div><strong>14:00</strong></div><div class="mockRow"><i>' +
    icon('ticket', 18) +
    '</i><div><b>Passeio por Alfama</b><small>Roteiro do dia</small></div><strong>16:30</strong></div></div>'
  );
}
const hero = () =>
  '<div class="wrap hero"><div class="heroCopy"><div class="tagline"><span></span> Organize menos. Viva mais.</div><h1>Sua viagem inteira.<br><em>Em um só lugar.</em></h1><p>Seus voos, hotéis, reservas, ingressos, roteiros e despesas. Tudo conectado para você aproveitar o que realmente importa: viajar.</p><div class="actions"><a class="btn primary" href="/explorar">Organizar minha viagem</a><a class="btn outline" href="/demonstracao">Conhecer a Vianu</a></div></div><div class="heroArt"><img class="heroPhoto" src="/img/lisboa-alfama.jpg" alt="Paisagem de Lisboa, Portugal" fetchpriority="high"><span class="photoLabel">' +
  icon('pin', 15) +
  ' Lisboa, Portugal</span>' +
  demoCard() +
  '</div></div>';
const heads = (eyebrow, title, desc = '') =>
  '<div class="intro"><span class="eyebrow">' +
  eyebrow +
  '</span><h1>' +
  title +
  '</h1>' +
  (desc ? '<p>' + desc + '</p>' : '') +
  '</div>';
export function publicView(path, u, gs, ps, boot) {
  let content, title;
  const gs3 = photoSlugs
    .slice(0, 3)
    .map((s) => gs.find((g) => g.slug === s))
    .filter(Boolean);
  if (path === '/') {
    title = 'Para onde vamos?';
    content =
      '<section class="welcome wrap"><div class="welcomeText"><span class="overline"><i></i> Organize menos. Viva mais.</span><h1>Para onde<br><em>vamos?</em></h1><p>O mundo está esperando por você. Vamos montar uma viagem do seu jeito?</p><a class="btn takeoff" href="/explorar">Vamos montar sua viagem ' +
      icon('compass', 20) +
      '</a><div id="resumeLink"></div></div><div class="worldStage"><div class="worldHalo"></div><div class="globe" id="welcomeGlobe"></div><div class="worldCaption">' +
      icon('compass', 17) +
      ' Arraste para explorar</div></div></section><section class="inspire"><div class="wrap"><div class="sectionHead"><div><span class="overline"><i></i> Guias de destino</span><h2>Por onde começar?</h2></div><a class="textLink" href="/destinos">Ver todos os destinos</a></div>' +
      tiles(gs3) +
      '</div></section>';
  } else if (path === '/destinos') {
    title = 'Destinos';
    content =
      '<section class="wrap section">' +
      heads(
        'Guias de destino',
        'Para onde vamos?',
        'Explore os roteiros e salve as paradas na sua viagem.',
      ) +
      tiles(gs) +
      '</section>';
  } else if (path.startsWith('/destinos/')) {
    const g = gs.find((x) => x.slug === path.split('/')[2]);
    if (!g) return null;
    title = g.city;
    const transport = transportGuides[g.slug];
    content =
      '<section class="wrap section guide">' +
      heads(esc(g.country), esc(g.city), esc(g.intro)) +
      pic(g.slug, 'guidepic') +
      '<h2>Um dia em ' +
      esc(g.city) +
      '</h2><ol class="stops">' +
      JSON.parse(g.stops)
        .map(
          (s) =>
            '<li>' +
            esc(s) +
            '<a class="textLink" target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent(s + ', ' + g.city) +
            '">Ver no mapa</a></li>',
        )
        .join('') +
      '</ol><p>Roteiro editorial. Confirme horários e disponibilidade antes de sair.</p><a class="btn primary" href="/app/viagens/nova?guia=' +
      esc(g.slug) +
      '">Copiar roteiro para minha viagem</a>' +
      (transport
        ? '<section class="panel"><h2>Transporte em ' +
          esc(g.city) +
          '</h2><p>' +
          esc(transport.note) +
          '</p><a href="' +
          esc(transport.url) +
          '" rel="noreferrer" target="_blank">' +
          esc(transport.operator) +
          '</a><p class="hint">Referência editorial · ' +
          esc(transportGuidesReviewedOn) +
          '</p></section>'
        : '') +
      '</section>';
  } else if (path === '/planos') {
    title = 'Planos';
    content =
      '<section class="wrap section">' +
      heads('Vianu', 'Escolha seu plano') +
      pricing(ps) +
      '</section>';
  } else if (path === '/demonstracao') {
    title = 'Demonstração';
    content =
      '<section class="wrap section">' +
      heads('Demonstração de produto', 'Um dia em Lisboa', 'Explore uma viagem de exemplo.') +
      '<div class="demobox">' +
      demoCard() +
      '<div><h2>Lisboa a pé</h2><p>Abra o guia da cidade para explorar as paradas e montar seu roteiro.</p><a class="btn primary" href="/destinos/lisboa">Explorar Lisboa</a></div></div></section>';
  } else if (path === '/como-funciona' || path === '/funcionalidades') {
    title = path === '/como-funciona' ? 'Como funciona' : 'Funcionalidades';
    content =
      '<section class="wrap section">' +
      heads('Conheça a Vianu', title) +
      (path === '/como-funciona' ? steps() : features()) +
      '<a class="btn primary" href="/explorar">Organizar minha viagem</a></section>';
  } else if (['/sobre', '/ajuda', '/privacidade', '/termos'].includes(path)) {
    const info = {
      '/sobre': [
        'Sobre a Vianu',
        'Viajar deveria ser mais simples. A Vianu reúne informações que você já tem em companhias aéreas, hotéis e outros serviços, antes, durante e depois da viagem.',
      ],
      '/ajuda': [
        'Central de ajuda',
        'Sua conta permite criar viagens, convidar participantes e anexar documentos. Para falar com a equipe sobre uma viagem, abra uma solicitação pelo perfil.',
      ],
      '/privacidade': [
        'Privacidade',
        'A Vianu armazena dados de conta, viagens e arquivos que você enviar. Documentos pessoais podem ser marcados como privados. O assistente externo exige autorização antes do envio de contexto. Use o perfil para solicitar acesso, correção ou exclusão dos seus dados.',
      ],
      '/termos': [
        'Termos de uso',
        'Você escolhe o que adicionar e compartilhar. Confirme as condições e os horários diretamente com os fornecedores de viagem. Os planos exibem os limites e o período de acesso aplicáveis. O atendimento recebe solicitações pelo perfil.',
      ],
    }[path];
    title = info[0];
    content =
      '<section class="wrap section narrow">' +
      heads('Vianu', title, info[1]) +
      '<a class="btn outline" href="/app/perfil">Acessar meu perfil</a></section>';
  } else return null;
  return shell(title, header(u) + '<main id="main">' + content + '</main>' + footer(), boot);
}
export function interactive(title, boot) {
  return shell(
    title,
    header(boot.user) +
      '<main id="main" class="workspace"><div id="app"><p class="loading">Carregando…</p></div></main>',
    boot,
  );
}

export function journeyView(boot) {
  return shell(
    'Monte sua viagem',
    header(boot.user) +
      '<main id="main" class="journeyMain"><div id="journey"><p class="loading">Abrindo a viagem…</p></div></main>',
    boot,
  );
}
