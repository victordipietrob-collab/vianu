import {
  h,
  act,
  api,
  btn,
  input,
  edit,
  modal,
  dialog,
  listRow,
  empty,
  money,
  fmtDay,
  title,
  idAttr,
} from './ui.js';
export async function adminPage(el) {
  const d = await api('admin'),
    panel = (t, b) => '<section class="panel"><h2>' + h(t) + '</h2>' + b + '</section>',
    refresh = async () => {
      dialog.close();
      await adminPage(el);
    };
  el.innerHTML = title('Administração', d.role);
  if (d.metrics)
    el.innerHTML +=
      '<div class="stats">' +
      Object.entries(d.metrics)
        .map(
          ([k, v]) =>
            '<div class="stat"><small>' +
            h(k) +
            '</small><strong>' +
            h(k === 'receita' ? money(v) : v) +
            '</strong></div>',
        )
        .join('') +
      '</div>';
  if (d.funnel) {
    const values = Object.fromEntries(d.funnel.map((v) => [v.event, v.sessions])),
      starts = values.onboarding_started || 0;
    const stages = [
      ['Planejamento iniciado', 'onboarding_started'],
      ['Destino escolhido', 'destination_selected'],
      ['Datas escolhidas', 'dates_selected'],
      ['Viajantes definidos', 'traveler_profile_selected'],
      ['Estilo definido', 'preferences_completed'],
      ['Descobertas revisadas', 'discover_completed'],
      ['Roteiro visualizado', 'itinerary_preview_viewed'],
      ['Cadastro iniciado', 'signup_started'],
      ['Viagem salva', 'guest_trip_migrated'],
      ['Retorno ao planejador', 'return_visit'],
    ];
    const rows = stages
      .map(([label, key]) =>
        listRow(
          label,
          (values[key] || 0) +
            ' sessões · ' +
            (starts
              ? Math.round(((values[key] || 0) * 100) / starts) + '% das iniciadas'
              : 'Sem base para percentual'),
        ),
      )
      .join('');
    el.innerHTML += panel(
      'Criação de viagens',
      '<p>Sessões que autorizaram a medição. As etapas opcionais podem ser puladas.</p>' +
        rows +
        listRow(
          'Tempo médio até salvar',
          d.journeyStats.minutes == null
            ? 'Sem amostra'
            : Math.round(d.journeyStats.minutes) + ' min',
        ) +
        listRow(
          'Experiências aceitas por viagem salva',
          d.journeyStats.choices == null
            ? 'Sem amostra'
            : Number(d.journeyStats.choices).toFixed(1),
        ) +
        listRow('Viajantes que pagaram após salvar', String(d.journeyPaid.converted)) +
        listRow('Custo de API por roteiro inicial', 'R$ 0,00 · geração local'),
    );
  }
  if (d.plans) {
    el.innerHTML += panel(
      'Planos e limites',
      d.plans
        .map((p) =>
          listRow(
            p.code,
            money(p.price) + ' · ' + p.docs + ' documentos',
            btn('Editar', 'plan', 'quiet', idAttr(p.code)),
          ),
        )
        .join(''),
    );
    act.plan = (n) => {
      const p = d.plans.find((p) => p.code === n.dataset.id);
      edit(
        'Configurar plano',
        Object.entries({
          price: 'Preço em centavos',
          docs: 'Documentos por viagem',
          trips: 'Viagens ativas',
          people: 'Participantes',
          ai: 'Consultas de IA por pessoa/viagem/mês',
          days: 'Dias de benefício',
          storage: 'Armazenamento em MB',
        })
          .map(([k, l]) => input(k, l, 'number', p[k], true))
          .join(''),
        async (b) => {
          await api('admin/plans', { ...b, id: p.code });
          await refresh();
        },
      );
    };
  }
  if (d.users) {
    el.innerHTML += panel(
      'Contas',
      d.users
        .map((u) =>
          listRow(
            u.name,
            u.email +
              ' · ' +
              (u.suspended ? 'Suspensa' : 'Ativa') +
              ' · ' +
              fmtDay(u.created.slice(0, 10)),
            btn('Gerenciar', 'manageUser', 'quiet', idAttr(u.id)),
          ),
        )
        .join(''),
    );
    act.manageUser = (n) => {
      const u = d.users.find((x) => x.id === n.dataset.id);
      edit(
        'Gerenciar ' + u.name,
        input('action', 'Ação', [u.suspended ? 'reativar' : 'suspender', 'revogar']),
        async (b) => {
          if (!confirm('Confirmar esta operação administrativa?')) return;
          await api('admin/users', { ...b, id: u.id });
          await refresh();
        },
      );
    };
  }
  if (d.content) {
    el.innerHTML += panel(
      'Conteúdo editorial',
      btn('Novo guia', 'cms') +
        [...new Set([...d.content.map((c) => c.slug), ...d.drafts.map((c) => c.slug)])]
          .map((slug) =>
            listRow(
              slug,
              d.drafts.find((c) => c.slug === slug)?.state || 'Publicado',
              btn('Editar', 'cms', 'quiet', idAttr(slug)),
            ),
          )
          .join(''),
    );
    act.cms = (n) => {
      const id = n.dataset.id || '',
        draft = d.drafts.find((c) => c.slug === id),
        pub = d.content.find((c) => c.slug === id);
      const c = draft
        ? JSON.parse(draft.payload)
        : pub
          ? { ...pub, stops: JSON.parse(pub.stops) }
          : {};
      edit(
        'Editar guia',
        input('id', 'Slug', 'text', id, true) +
          input('city', 'Cidade', 'text', c.city, true) +
          input('country', 'País', 'text', c.country, true) +
          input('intro', 'Apresentação', 'textarea', c.intro) +
          input('stops', 'Paradas (uma por linha)', 'textarea', c.stops?.join('\n'), true) +
          input(
            'state',
            'Estado',
            ['Rascunho', 'Em revisão', 'Publicado', 'Despublicado'],
            draft?.state || 'Rascunho',
          ),
        async (b) => {
          await api('admin/cms', b);
          await refresh();
        },
      );
    };
  }
  if (d.tickets) {
    el.innerHTML += panel(
      'Atendimento',
      d.tickets
        .map((t) => listRow(t.subject, t.status, btn('Abrir', 'ticket', 'quiet', idAttr(t.id))))
        .join('') || empty('Nenhuma solicitação.'),
    );
    act.ticket = (n) => {
      const t = d.tickets.find((x) => x.id === n.dataset.id);
      edit(
        t.subject,
        '<p class="span">' +
          h(t.body) +
          '</p>' +
          input('status', 'Status', ['Aberto', 'Em atendimento', 'Resolvido'], t.status),
        async (b) => {
          await api('admin/tickets', { ...b, id: t.id });
          await refresh();
        },
      );
    };
  }
  if (d.audit)
    el.innerHTML += panel(
      'Histórico administrativo',
      d.audit
        .map((a) => listRow(a.action, a.actor + ' · ' + a.target + ' · ' + a.created))
        .join('') || empty('Nenhum evento registrado.'),
    );
}
