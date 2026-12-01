import { icon } from './icons.js';
import {
  app,
  boot,
  h,
  input,
  form,
  values,
  bindForm,
  btn,
  link,
  act,
  api,
  notify,
  modal,
  dialog,
  title,
  empty,
  listRow,
  fmtDay,
  dateRange,
  idAttr,
  today,
  localTime,
  money,
  safePath,
  signIn,
  next,
} from './ui.js';
import { tripPage, tripForm } from './trip-ui.js';
import { adminPage } from './admin-ui.js';
import { clearOffline } from './offline.js';
const path = location.pathname,
  q = new URLSearchParams(location.search),
  user = boot.user;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
if (document.querySelector('#journey') || document.querySelector('#welcomeGlobe'))
  import('./journey.js').then((m) => m.startJourney()).catch((e) => notify(e.message));
if (app)
  start().catch(
    (err) =>
      (app.innerHTML =
        '<section class="auth"><h1>Não foi possível abrir a página</h1><p>' +
        h(err.message) +
        '</p>' +
        link('Tentar novamente', location.href) +
        '</section>'),
  );
async function start() {
  if (['/cadastro', '/login', '/recuperar', '/acesso', '/convite', '/adicionar'].includes(path)) {
    await authScreen();
    return;
  }
  const nav = [
    ['Início', '/app', 'home'],
    ['Viagens', '/app/viagens', 'case'],
    ['Wallet', '/app/wallet', 'wallet'],
    ['Assistente', '/app/assistente', 'spark'],
    ['Perfil', '/app/perfil', 'user'],
  ];
  const secondary = [
    ['Notificações', '/app/notificacoes', 'bell'],
    ['Assinatura', '/app/assinatura', 'card'],
    ...(user.admin ? [['Administração', '/admin', 'lock']] : []),
  ];
  const navItem = ([s, p, i]) =>
    '<a href="' +
    p +
    '" class="' +
    (path === p ? 'active' : '') +
    '"><b aria-hidden="true">' +
    icon(i, 21) +
    '</b><span>' +
    s +
    '</span></a>';
  app.innerHTML =
    '<div class="appLayout"><aside class="side"><small>Área do viajante</small>' +
    [...nav, ...secondary].map(navItem).join('') +
    btn('Recolher', 'collapse', 'outline') +
    '</aside><div class="inner" id="screen"></div></div><nav class="mobileBar" aria-label="Área do viajante">' +
    nav.map(navItem).join('') +
    '</nav>';
  if (localStorage.getItem('vianu-menu') === 'small') document.body.classList.add('collapse');
  act.collapse = () => {
    const on = document.body.classList.toggle('collapse');
    localStorage.setItem('vianu-menu', on ? 'small' : 'large');
  };
  const target = document.querySelector('#screen');
  if (path === '/admin') {
    await adminPage(target);
    return;
  }
  if (path.startsWith('/app/viagens/')) {
    await tripPage(target, path.split('/')[3], path.split('/')[4] || 'hoje');
    return;
  }
  if (path === '/app/perfil') {
    await profile(target);
    return;
  }
  if (path === '/app/notificacoes') {
    const rows = await api('notices');
    target.innerHTML =
      title('Notificações') +
      '<div class="tools">' +
      btn('Marcar todas como lidas', 'read') +
      '</div>' +
      (rows.length
        ? rows
            .map((r) =>
              listRow(
                r.title,
                (r.seen ? 'Lida' : 'Nova') + ' · ' + fmtDay(r.created.slice(0, 10)),
                link('Ver viagem', '/app/viagens/' + r.trip, 'quiet'),
              ),
            )
            .join('')
        : empty('Nenhum lembrete por enquanto.', 'A antecedência pode ser ajustada no perfil.'));
    act.read = async () => {
      await api('notices', {});
      location.reload();
    };
    return;
  }
  const trips = await api('trips');
  if (path === '/app/assinatura') {
    await billing(target, trips);
    return;
  }
  if (['/app/wallet', '/app/assistente'].includes(path)) {
    const wallet = path.endsWith('wallet');
    target.innerHTML =
      title(wallet ? 'Wallet' : 'Assistente', 'Selecione a viagem que deseja consultar.') +
      (trips.length
        ? trips
            .map((t) =>
              listRow(
                t.title,
                t.destination,
                link('Abrir', '/app/viagens/' + t.id + '/' + (wallet ? 'wallet' : 'assistente')),
              ),
            )
            .join('')
        : empty('Crie sua primeira viagem para começar.') +
          link('Nova viagem', '/app/viagens/nova'));
    return;
  }
  if (!['/app', '/app/viagens'].includes(path)) {
    target.innerHTML = title('Página não encontrada') + link('Voltar às viagens', '/app');
    return;
  }
  const tripCard = (t) =>
    '<a class="tripCard" href="/app/viagens/' +
    t.id +
    '">' +
    (boot.guides.some((g) => g.slug === t.cover) && /^[a-z0-9-]+$/.test(t.cover)
      ? '<img src="/img/' + t.cover + '.jpg" alt="">'
      : '<div class="cityArt">⌖</div>') +
    '<div><span class="pill">' +
    h(t.phase) +
    '</span><h3>' +
    h(t.title) +
    '</h3><p>' +
    h(t.destination) +
    '</p><small>' +
    h(dateRange(t)) +
    ' · ' +
    t.party +
    ' viajante(s) · ' +
    t.count +
    ' reserva(s)</small></div></a>';
  const sections = ['Em andamento', 'Próxima', 'Em planejamento', 'Concluída', 'Arquivada'];
  target.innerHTML =
    '<div class="pageTop">' +
    title(
      trips.length ? 'Minhas viagens' : 'Para onde vamos?',
      trips.length
        ? 'Seus planos, do embarque à volta para casa.'
        : 'Crie uma viagem, importe sua primeira reserva ou entre com um convite.',
    ) +
    link('+ Nova viagem', '/app/viagens/nova', 'primary') +
    '</div><div class="tools">' +
    btn('Entrar com convite', 'join') +
    link('Explorar demonstração', '/demonstracao') +
    link('Notificações', '/app/notificacoes') +
    '</div>' +
    (trips.length
      ? sections
          .map((s) => {
            const ls = trips.filter((t) => t.phase === s);
            return ls.length
              ? '<h2 class="subheading">' +
                  ({
                    Próxima: 'Próximas viagens',
                    Concluída: 'Viagens concluídas',
                    Arquivada: 'Arquivadas',
                  }[s] || s) +
                  '</h2><div class="tripCards">' +
                  ls.map(tripCard).join('') +
                  '</div>'
              : '';
          })
          .join('')
      : empty(
          'Sua primeira viagem começa aqui.',
          'Depois de criar a viagem, você já pode importar uma reserva.',
        )) +
    (trips.some((t) => t.owner !== user.id)
      ? '<h2 class="subheading">Compartilhadas comigo</h2>' +
        trips
          .filter((t) => t.owner !== user.id)
          .map((t) => listRow(t.title, t.role, link('Abrir', '/app/viagens/' + t.id, 'quiet')))
          .join('')
      : '');
  act.join = () => joinForm();
}
function joinForm(token = '') {
  bindForm(
    modal(
      'Entrar em viagem compartilhada',
      form(input('token', 'Código ou link do convite', 'text', token, true), 'Entrar na viagem'),
    ),
    async (b) => {
      const token = b.token.split('#').pop().trim();
      const r = await api('join', { token });
      location.assign('/app/viagens/' + r.id);
    },
  );
}
async function authScreen() {
  if (path === '/adicionar') {
    if (!user) {
      app.innerHTML =
        '<section class="auth">' +
        title('Adicionar à Vianu', 'Entre com o e-mail verificado associado à reserva.') +
        link('Entrar', '/login?seguir=' + encodeURIComponent(path + location.hash), 'primary') +
        '</section>';
      return;
    }
    const token = location.hash.slice(1),
      draft = await api('pending', { token }),
      trips = (await api('trips')).filter((t) => t.role !== 'Visualizador');
    app.innerHTML =
      '<section class="auth">' +
      title('Importar reserva', draft.payload.title) +
      (trips.length
        ? form(
            input(
              'trip',
              'Viagem',
              trips.map((t) => [t.id, t.title]),
            ),
            'Revisar dados',
          )
        : '') +
      link('Criar nova viagem', '/app/viagens/nova') +
      '</section>';
    sessionStorage.setItem('vianu-import', token);
    if (trips.length)
      bindForm(app, async (b) => location.assign('/app/viagens/' + b.trip + '/reservas'));
    return;
  }
  if (path === '/convite') {
    const token = location.hash.slice(1);
    if (!user) {
      const back = path + location.hash;
      app.innerHTML =
        '<section class="auth">' +
        title('Convite de viagem', 'Entre na sua conta para aceitar o convite.') +
        link('Entrar', '/login?seguir=' + encodeURIComponent(back), 'primary') +
        link('Criar conta', '/cadastro?seguir=' + encodeURIComponent(back)) +
        '</section>';
      return;
    }
    app.innerHTML =
      '<section class="auth">' +
      title('Convite de viagem') +
      btn('Usar convite', 'join', 'primary') +
      '</section>';
    act.join = () => joinForm(token);
    joinForm(token);
    return;
  }
  if (user && path !== '/acesso') {
    location.replace(next);
    return;
  }
  if (boot.hosted) {
    app.innerHTML =
      '<section class="auth">' +
      title(
        'Entrar na Vianu',
        'Use sua conta ChatGPT para salvar o roteiro e abrir suas viagens.',
      ) +
      '<a class="btn primary" target="_top" href="' +
      h(signIn(next)) +
      '">Continuar com ChatGPT</a></section>';
    return;
  }
  const signup = path === '/cadastro',
    reset = path === '/recuperar',
    redeem = path === '/acesso',
    magic = q.get('modo') === 'magic',
    newpass = redeem && q.get('modo') === 'reset';
  const t = signup
    ? 'Crie sua conta'
    : reset
      ? 'Recuperar senha'
      : redeem
        ? newpass
          ? 'Escolha uma nova senha'
          : 'Confirme sua entrada'
        : magic
          ? 'Receber link de acesso'
          : 'Entre na Vianu';
  const fields =
    (signup ? input('name', 'Nome', 'text', '', true) : '') +
    (!redeem ? input('email', 'E-mail', 'email', '', true) : '') +
    ((!reset && !magic && !redeem) || newpass
      ? input(
          'password',
          signup || newpass ? 'Senha (mínimo de 12 caracteres)' : 'Senha',
          'password',
          '',
          true,
        )
      : '');
  app.innerHTML =
    '<section class="auth">' +
    title(t) +
    (!boot.mail && (reset || (magic && !redeem))
      ? '<p>O envio de links por e-mail ainda precisa ser configurado.</p>'
      : form(
          fields,
          signup ? 'Criar conta' : reset || (magic && !redeem) ? 'Enviar link' : 'Continuar',
        )) +
    '<div class="tools">' +
    (signup
      ? link('Já tenho conta', '/login?seguir=' + encodeURIComponent(next), 'quiet')
      : link('Criar conta', '/cadastro?seguir=' + encodeURIComponent(next), 'quiet')) +
    (!signup && !redeem && boot.mail
      ? link('Esqueci a senha', '/recuperar', 'quiet') +
        link('Entrar com link', '/login?modo=magic', 'quiet')
      : '') +
    '</div></section>';
  const f = app.querySelector('form');
  if (f)
    bindForm(f, async (b) => {
      const op = redeem
        ? 'redeem'
        : reset
          ? 'reset'
          : signup
            ? 'signup'
            : magic
              ? 'magic'
              : 'login';
      b.token = location.hash.slice(1);
      b.ref = q.get('ref') || '';
      const res = await api('auth/' + op, b);
      if (res.message) {
        f.innerHTML = '<p role="status">' + h(res.message) + '</p>';
      } else location.replace(next);
    });
}
async function profile(el) {
  const x = await api('profile');
  el.innerHTML =
    title('Meu perfil', user.email) +
    '<p class="hint">Identificador da conta: <code>' +
    h(user.id) +
    '</code></p>' +
    '<section class="panel">' +
    form(
      input('name', 'Nome', 'text', user.name, true) +
        input(
          'minutes',
          'Antecedência dos lembretes',
          [
            [15, '15 minutos'],
            [30, '30 minutos'],
            [60, '1 hora'],
            [180, '3 horas'],
            [1440, '1 dia'],
          ],
          x.pref?.minutes ?? 60,
        ) +
        input('enabled', 'Lembretes na aplicação', 'checkbox', x.pref ? !!x.pref.enabled : true),
    ) +
    '</section><div class="tools">' +
    link('Assinatura', '/app/assinatura') +
    link('Notificações', '/app/notificacoes') +
    btn('Sair da conta', 'logout') +
    '</div><section class="panel"><h2>Atendimento</h2>' +
    btn('Abrir solicitação', 'support') +
    x.tickets.map((t) => listRow(t.subject, t.status)).join('') +
    '</section><section class="panel"><h2>Indicar a Vianu</h2><p class="mono">' +
    h(location.origin + '/cadastro?ref=' + user.id) +
    '</p></section>';
  bindForm(el.querySelector('form'), async (b) => {
    await api('profile', b);
    notify('Preferências salvas.');
  });
  act.support = () =>
    bindForm(
      modal(
        'Solicitação de suporte',
        form(
          input('subject', 'Assunto', 'text', '', true) +
            input('body', 'Mensagem', 'textarea', '', true),
          'Enviar solicitação',
        ),
      ),
      async (b) => {
        await api('support', b);
        location.reload();
      },
    );
  act.logout = async () => {
    await clearOffline();
    if (boot.hosted) {
      window.top.location.href = '/signout-with-chatgpt?return_to=%2F';
    } else {
      await api('auth/logout', {});
      location.replace('/');
    }
  };
}
async function billing(el, trips) {
  const x = await api('billing');
  el.innerHTML =
    title(
      'Minha assinatura',
      user.plus_until > new Date().toISOString()
        ? 'Vianu Plus ativo até ' + fmtDay(user.plus_until.slice(0, 10))
        : 'Conta Free · Passes são associados a cada viagem.',
    ) +
    '<div class="panel"><h2>Contratação</h2><p>' +
    (x.ready
      ? 'Escolha o plano. O pagamento ocorre no checkout da Stripe.'
      : 'A contratação paga ainda não está aberta neste ambiente.') +
    '</p>' +
    (x.ready
      ? form(
          input('plan', 'Plano', [
            ['pass', 'Trip Pass'],
            ['plus', 'Vianu Plus'],
          ]) +
            input(
              'trip',
              'Viagem para o Trip Pass',
              trips.filter((t) => t.owner === user.id).map((t) => [t.id, t.title]),
            ),
          'Ir para o checkout',
        )
      : '') +
    '<div class="tools">' +
    link('Consultar planos e limites', '/planos') +
    (x.ready && x.customer ? btn('Gerenciar ou cancelar assinatura', 'portal') : '') +
    '</div></div><h2 class="subheading">Histórico de pagamentos</h2>' +
    (x.payments.length
      ? x.payments
          .map((p) => listRow(money(p.amount), p.plan + ' · ' + fmtDay(p.created.slice(0, 10))))
          .join('')
      : empty('Nenhum pagamento registrado.'));
  if (x.ready)
    bindForm(el, async (b) => {
      location.assign((await api('billing', b)).url);
    });
  act.portal = async () => location.assign((await api('billing', { portal: true })).url);
}
