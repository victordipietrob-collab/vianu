import {
  boot,
  h,
  input,
  form,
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
  edit,
  values,
  mapUrl,
  mapLink,
  dialogBody,
} from './ui.js';
import { walletView, uploadForm, showOriginal } from './wallet.js';
const currencies = ['BRL', 'EUR', 'USD', 'GBP', 'ARS', 'CAD', 'CHF', 'AUD'];
export function tripForm(root, t, guide) {
  const g = boot.guides.find((x) => x.slug === guide),
    c = t || {},
    cover = g?.slug || c.cover || '';
  root.innerHTML = form(
    input('title', 'Nome da viagem', 'text', c.title || (g ? 'Viagem a ' + g.city : ''), true) +
      input('destination', 'Destino principal', 'text', c.destination || g?.city || '', true) +
      input('cities', 'Outras cidades e países', 'text', c.cities) +
      input('start', 'Data de início', 'date', c.start) +
      input('end', 'Data de término', 'date', c.end) +
      input(
        'tz',
        'Fuso horário da viagem',
        'text',
        c.tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
        true,
      ) +
      input('currency', 'Moeda principal', currencies, c.currency || 'BRL') +
      input('budget', 'Orçamento total', 'money', c.budget ? String(c.budget / 100) : '') +
      input(
        'profile',
        'Perfil',
        ['Individual', 'Casal', 'Família', 'Amigos', 'Trabalho', 'Outros'],
        c.profile,
      ) +
      input('party', 'Número de viajantes', 'number', c.party || 1, true) +
      input('origin', 'País de origem', 'text', c.origin) +
      input(
        'cover',
        'Imagem da capa',
        [
          ['', 'Sem fotografia'],
          ...boot.guides
            .filter((g) =>
              [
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
              ].includes(g.slug),
            )
            .map((g) => [g.slug, g.city]),
        ],
        cover,
      ) +
      (t ? input('archived', 'Arquivar viagem', 'checkbox', !!c.archived) : ''),
    t ? 'Salvar alterações' : 'Criar viagem',
  );
  bindForm(root, async (b) => {
    const r = await api(t ? 'trips/' + t.id : 'trips', { ...b, guide, revision: c.revision });
    location.assign(
      '/app/viagens/' +
        r.id +
        (sessionStorage.getItem('vianu-import') ? '/reservas' : t ? '' : '?nova=1'),
    );
  });
}
const tabs = {
  hoje: 'Hoje',
  roteiro: 'Roteiro',
  descobrir: 'Descobrir',
  reservas: 'Reservas',
  wallet: 'Wallet',
  mapa: 'Mapa',
  financeiro: 'Financeiro',
  viajantes: 'Viajantes',
  checklist: 'Checklist',
  memorias: 'Memórias',
  lugares: 'Lugares',
  emergencia: 'Emergência',
  assistente: 'Assistente',
};
const singular = {
  reservas: 'reserva',
  roteiro: 'atividade',
  financeiro: 'despesa',
  acertos: 'acerto',
  checklist: 'item',
  memorias: 'memória',
  lugares: 'lugar',
  emergencia: 'contato',
};
export async function tripPage(el, id, tab) {
  const base = '/app/viagens/' + id,
    endpoint = 'trips/' + id,
    ctx = await api(endpoint),
    { trip: t, entries, files, finance: f } = ctx,
    write = t.role !== 'Visualizador',
    owner = t.owner === boot.user.id,
    now = today(t.tz);
  const route = (k) => base + '/' + k,
    eById = (id) => entries.find((e) => e.id === id);
  const selected = () => entries.filter((e) => e.kind === tab),
    panel = (s, b) => '<section class="panel"><h2>' + h(s) + '</h2>' + b + '</section>';
  const reload = async (m) => {
    if (m) notify(m);
    dialog.close();
    await tripPage(el, id, tab);
  };
  const heading = (s, a = '') => '<div class="sectionTitle"><h2>' + h(s) + '</h2>' + a + '</div>';
  const add = (k, label) =>
    write
      ? btn(label || '+ Adicionar ' + singular[k], 'entry', 'primary', 'data-kind="' + k + '"')
      : '';
  const editRow = (e) =>
    listRow(
      e.title,
      [
        e.day && fmtDay(e.day),
        e.time,
        e.data.category,
        e.data.status,
        e.data.locked ? 'Compromisso fixo' : '',
        e.data.done ? 'Concluído' : '',
      ]
        .filter(Boolean)
        .join(' · '),
      btn('Detalhes', 'details', 'quiet', idAttr(e.id)) +
        (write ? btn('Editar', 'entry', 'quiet', idAttr(e.id)) : ''),
    );
  el.innerHTML =
    '<div class="tripBar"><a href="/app/viagens">Minhas viagens</a><span class="pill">' +
    h(t.phase) +
    '</span></div><div class="pageTop">' +
    title(t.title, [t.destination, t.cities, dateRange(t)].filter(Boolean).join(' · ')) +
    '<div class="tools">' +
    (write ? btn('+ Adicionar', 'globalAdd', 'primary') : '') +
    (owner ? btn('Configurar', 'settings') : '') +
    '</div></div><nav class="tabs" aria-label="Módulos da viagem">' +
    Object.entries(tabs)
      .map(
        ([k, l]) =>
          '<a href="' +
          route(k) +
          '"' +
          (k === tab ? ' class="active" aria-current="page"' : '') +
          '>' +
          l +
          '</a>',
      )
      .join('') +
    '</nav><div id="module"></div>';
  const m = el.querySelector('#module'),
    ctxTools = { ctx, endpoint, write, owner, reload };
  act.settings = () =>
    tripForm(modal('Configurar viagem', '<div id="settings"></div>').querySelector('#settings'), t);
  act.globalAdd = () =>
    modal(
      'Adicionar à viagem',
      '<div class="tools">' +
        add('reservas', 'Reserva') +
        btn('Importar reserva', 'import') +
        add('roteiro', 'Atividade') +
        btn('Documento', 'upload') +
        add('financeiro', 'Despesa') +
        add('memorias', 'Anotação') +
        btn('Fotografia', 'photo') +
        '</div>',
    );
  act.upload = () => uploadForm(ctxTools);
  act.photo = () => uploadForm(ctxTools, { category: 'Fotografia' });
  act.entry = (n) => {
    const e = eById(n.dataset.id);
    entryForm(e?.kind || n.dataset.kind, e);
  };
  act.delete = async (n) => {
    const e = eById(n.dataset.id);
    if (!confirm('Excluir “' + e.title + '” desta viagem?')) return;
    await api(endpoint + '/entries/' + e.id, {
      remove: true,
      confirm: true,
      confirmLocked: !!e.data.locked,
      revision: e.revision,
    });
    await reload('Registro excluído.');
  };
  act.toggle = async (n) => {
    const e = eById(n.dataset.id);
    if (e.data.locked && !confirm('Alterar este compromisso fixo?')) return;
    await api(endpoint + '/entries/' + e.id, {
      ...e,
      confirmLocked: !!e.data.locked,
      data: { ...e.data, done: !e.data.done },
    });
    await reload();
  };
  act.copy = (n) => {
    const e = eById(n.dataset.id);
    entryForm(e.kind, {
      ...e,
      id: undefined,
      title: e.title + ' (cópia)',
      data: { ...e.data, locked: false },
    });
  };
  act.toItinerary = (n) => {
    const e = eById(n.dataset.id);
    entryForm('roteiro', {
      title: e.title,
      day: e.day,
      time: e.time,
      data: {
        address: e.data.address,
        notes: e.data.notes,
        ...(e.kind === 'reservas'
          ? { reservation: e.id, locked: e.data.status === 'Confirmada' }
          : {}),
      },
    });
  };
  act.details = (n) => {
    const e = eById(n.dataset.id),
      attached = files.filter((f) => f.entry === e.id);
    const flightDuration = e.data.durationMinutes
      ? listRow(
          'Duração do voo',
          Math.floor(e.data.durationMinutes / 60) + 'h ' + (e.data.durationMinutes % 60) + 'min',
        )
      : '';
    const data =
      flightDuration +
      boot.fields[e.kind]
        .map(([k, l]) => {
          const v = e.data[k];
          return v && typeof v !== 'object'
            ? listRow(
                l,
                v === true
                  ? 'Sim'
                  : k === 'reservation'
                    ? eById(v)?.title || 'Reserva removida'
                    : v,
              )
            : '';
        })
        .join('');
    const opinions = ctx.feedback.filter((x) => x.entry === e.id);
    const feedback = ['roteiro', 'lugares'].includes(e.kind)
      ? '<div class="panel"><h3>Opiniões dos viajantes</h3>' +
        opinions.map((x) => listRow(x.name, (x.vote ? 'Apoia · ' : '') + x.comment)).join('') +
        btn('Votar ou comentar', 'feedback', 'quiet', idAttr(e.id)) +
        '</div>'
      : '';
    modal(
      e.title,
      '<p>' +
        h([fmtDay(e.day), e.time].filter(Boolean).join(' · ')) +
        '</p>' +
        data +
        feedback +
        attached
          .map((f) =>
            listRow(f.name, 'Documento', btn('Apresentar', 'present', 'quiet', idAttr(f.id))),
          )
          .join('') +
        '<div class="tools">' +
        (e.data.address ? mapLink(e.data.address) : '') +
        (write
          ? btn('Editar', 'entry', 'outline', idAttr(e.id)) +
            btn('Duplicar', 'copy', 'outline', idAttr(e.id)) +
            (e.kind === 'lugares' || e.kind === 'reservas'
              ? btn('Adicionar ao roteiro', 'toItinerary', 'outline', idAttr(e.id))
              : '') +
            btn('Excluir', 'delete', 'danger', idAttr(e.id))
          : '') +
        '</div>',
    );
  };
  act.feedback = (n) => {
    const previous = ctx.feedback.find((v) => v.entry === n.dataset.id && v.uid === boot.user.id);
    edit(
      'Votar ou comentar',
      input('vote', 'Apoio esta sugestão', 'checkbox', !!previous?.vote) +
        input('comment', 'Comentário', 'textarea', previous?.comment),
      async (b) => {
        await api(endpoint + '/feedback', { ...b, id: n.dataset.id });
        await reload('Opinião registrada.');
      },
    );
  };
  act.present = (n) => showOriginal(ctxTools, n.dataset.id);
  function entryForm(kind, e = {}, originFile = '', importId = '') {
    const d = e.data || {},
      dataFields = boot.fields[kind]
        .map(([k, label, type, category]) => {
          if (type === 'account')
            type = [
              ['', 'Sem conta associada'],
              ...ctx.accounts.list.map((a) => [a.id, a.name + ' · ' + a.currency]),
            ];
          if (type === 'reservation')
            type = [
              ['', 'Sem vínculo'],
              ...entries.filter((r) => r.kind === 'reservas').map((r) => [r.id, r.title]),
            ];
          return (
            '<div ' +
            (category ? 'data-category="' + h(category) + '"' : '') +
            ' class="' +
            (type === 'textarea' ? 'span' : '') +
            '">' +
            input(
              'd_' + k,
              label,
              type,
              d[k] ?? (k === 'currency' ? t.currency : k === 'payer' ? boot.user.name : ''),
            ) +
            '</div>'
          );
        })
        .join('');
    const editForm = edit(
      (e.id ? 'Editar ' : 'Adicionar ') + singular[kind],
      input('title', 'Título', 'text', e.title, true) +
        input('day', kind === 'checklist' ? 'Prazo' : 'Data', 'date', e.day ?? '') +
        input('time', 'Horário local', 'time', e.time) +
        dataFields,
      async (b) => {
        const payload = {
          kind,
          title: b.title,
          day: b.day,
          time: b.time,
          data: Object.fromEntries(
            Object.entries(b)
              .filter(([k]) => k.startsWith('d_'))
              .map(([k, v]) => [k.slice(2), v]),
          ),
          revision: e.revision,
        };
        if (e.id && e.data.locked) {
          if (!confirm('Confirmar alteração deste compromisso fixo?')) return;
          payload.confirmLocked = true;
        }
        let r = importId
          ? await api(endpoint + '/import', { ...payload, importId })
          : await api(endpoint + '/entries' + (e.id ? '/' + e.id : ''), payload);
        if (importId) sessionStorage.removeItem('vianu-import');
        if (r.duplicate) {
          const orig = eById(r.duplicate);
          if (confirm('Já existe uma reserva com esse localizador. Atualizar a existente?')) {
            r = await api(endpoint + '/entries/' + r.duplicate, {
              ...payload,
              revision: orig.revision,
              allowDuplicate: true,
            });
          } else if (confirm('Manter uma reserva separada?'))
            r = await api(endpoint + '/entries', { ...payload, allowDuplicate: true });
          else return;
        }
        if (originFile) await api('files/' + originFile, { entry: r.id });
        await reload('Registro salvo.');
      },
    );
    const selector = editForm.elements.d_category;
    if (selector) {
      const update = () =>
        editForm
          .querySelectorAll('[data-category]')
          .forEach((el) => (el.hidden = el.dataset.category !== selector.value));
      selector.onchange = update;
      update();
    }
  }
  act.import = (node) => {
    const receipt = node?.dataset?.receipt === 'true';
    const root = modal(
      receipt ? 'Importar comprovante' : 'Importar reserva',
      '<p>Revise os dados antes de confirmar. O arquivo original fica na Wallet.</p>' +
        form(
          input('text', 'Texto da confirmação', 'textarea') +
            '<label class="span">Arquivo original (opcional)<input type="file" name="original" accept="application/pdf,image/jpeg,image/png,image/webp"></label><label class="check"><input name="private" type="checkbox" checked>Manter original privado</label>' +
            (boot.ai
              ? input(
                  'consent',
                  'Autorizar extração por IA. Com texto preenchido, apenas o texto é enviado. Sem texto, será enviado o arquivo selecionado',
                  'checkbox',
                  false,
                )
              : ''),
          'Revisar reserva',
        ),
    );
    bindForm(root, async (b, form) => {
      let fileId = '';
      if (b.original?.size) {
        const fd = new FormData();
        fd.set('file', b.original);
        fd.set('private', String(b.private));
        fd.set('category', receipt ? 'Comprovante' : 'Reserva');
        const up = await api(endpoint + '/files', fd);
        fileId = up.id || up.duplicate;
      }
      if (!b.text && !fileId) throw Error('Cole o texto ou escolha um arquivo.');
      const result =
        (b.text || (boot.ai && b.consent && fileId)) && (!receipt || (boot.ai && b.consent))
          ? await api(endpoint + '/assistant', {
              op: receipt ? 'receipt' : 'import',
              text: b.text,
              file: fileId,
              consent: b.consent,
              fileConsent: b.consent,
            })
          : { draft: { title: '', data: { notes: b.text } } };
      entryForm(receipt ? 'financeiro' : 'reservas', result.draft, fileId);
      if (fileId)
        dialogBody.insertAdjacentHTML(
          'afterbegin',
          '<a href="/api/files/' +
            fileId +
            '" target="_blank" rel="noreferrer">Consultar o original</a>',
        );
    });
  };
  if (tab === 'hoje') {
    const next = entries.filter(
      (e) =>
        ['reservas', 'roteiro'].includes(e.kind) &&
        !e.data.done &&
        !['Cancelada', 'Utilizada', 'Expirada'].includes(e.data.status) &&
        e.day &&
        (e.day > now || (e.day === now && (!e.time || e.time >= localTime(t.tz)))),
    )[0];
    const days = t.start ? Math.round((Date.parse(t.start) - Date.parse(now)) / 86400000) : null;
    const stats = [
      ['Reservas', entries.filter((e) => e.kind === 'reservas').length],
      ['Documentos visíveis', files.length],
      ['Saldo da viagem', money(f.remaining, t.currency)],
      ['Viajantes previstos', t.party],
    ];
    m.innerHTML =
      heading(
        t.phase === 'Em andamento'
          ? 'Hoje na viagem'
          : t.phase === 'Concluída'
            ? 'Resumo da viagem'
            : 'Preparativos',
      ) +
      '<p>' +
      h(
        t.phase === 'Em andamento'
          ? 'Horário local · ' + localTime(t.tz) + ' · ' + t.tz
          : days > 0
            ? 'Faltam ' + days + ' dias para a partida.'
            : t.destination,
      ) +
      '</p><div class="stats">' +
      stats
        .map(
          ([k, v]) =>
            '<div class="stat"><small>' + h(k) + '</small><strong>' + h(v) + '</strong></div>',
        )
        .join('') +
      '</div>' +
      panel(
        'Próximo compromisso',
        next
          ? editRow(next) +
              (next.data.address ? mapLink(next.data.address) : '') +
              files
                .filter((x) => x.entry === next.id)
                .map((x) => btn('Apresentar ingresso', 'present', 'outline', idAttr(x.id)))
                .join('')
          : empty('Nenhum compromisso futuro com data definida.'),
      ) +
      (write
        ? panel(
            'Já tem alguma reserva? Vamos organizar tudo.',
            '<div class="tools">' +
              btn('Importar reserva', 'import', 'primary') +
              add('reservas', 'Adicionar manualmente') +
              '</div>',
          )
        : '') +
      panel(
        'Acesso rápido',
        '<div class="tools">' +
          link('Abrir Wallet', route('wallet')) +
          link('Ver roteiro', route('roteiro')) +
          link('Informações de emergência', route('emergencia')) +
          btn('Exportar dados', 'export') +
          '</div>',
      );
    const hotel = entries.find(
      (e) =>
        e.kind === 'reservas' &&
        e.data.category === 'Hospedagem' &&
        e.day &&
        e.day <= now &&
        e.data.finish >= now &&
        e.data.address &&
        e.data.status === 'Confirmada',
    );
    if (hotel)
      m.insertAdjacentHTML(
        'beforeend',
        panel(
          'Hospedagem atual',
          listRow(
            hotel.title,
            hotel.data.address,
            mapLink(hotel.data.address, 'Voltar para minha hospedagem'),
          ),
        ),
      );
    if (t.phase === 'Concluída')
      m.innerHTML += panel('Memórias', link('Abrir retrospectiva', route('memorias')));
    if (t.cover && boot.guides.some((g) => g.slug === t.cover))
      m.insertAdjacentHTML(
        'afterbegin',
        '<section class="travelCover"><img src="/img/' +
          h(t.cover) +
          '.jpg" alt=""><div><small>' +
          h(t.phase) +
          '</small><h2>' +
          h(
            new URLSearchParams(location.search).has('boasvindas')
              ? 'Sua próxima aventura começa aqui'
              : t.destination,
          ) +
          '</h2><p>' +
          h(dateRange(t)) +
          '</p></div></section>',
      );
  } else if (tab === 'descobrir') {
    const { tripDiscovery } = await import('./discover-trip.js');
    await tripDiscovery(m, ctxTools);
  } else if (tab === 'wallet') {
    await walletView(m, ctxTools);
  } else if (tab === 'viajantes') {
    m.innerHTML =
      heading('Viajantes', owner ? btn('Criar convite', 'invite', 'primary') : '') +
      ctx.members
        .map((p) =>
          listRow(
            p.name,
            p.role,
            owner && p.uid !== t.owner ? btn('Permissões', 'member', 'quiet', idAttr(p.uid)) : '',
          ),
        )
        .join('') +
      (owner
        ? panel(
            'Convites',
            ctx.invitations
              .filter((i) => !i.claimed && i.expires > Date.now())
              .map((i) =>
                listRow(
                  i.email || 'Link de convite',
                  i.role + ' · até ' + fmtDay(new Date(i.expires).toISOString().slice(0, 10)),
                  btn('Revogar', 'revoke', 'quiet', idAttr(i.id)),
                ),
              )
              .join('') || empty('Nenhum convite pendente.'),
          )
        : '');
    act.invite = () =>
      edit(
        'Convidar viajante',
        input('email', 'Restringir a este e-mail (opcional)', 'email') +
          input('role', 'Perfil', ['Visualizador', 'Editor']),
        async (b) => {
          const { token } = await api(endpoint + '/invite', b),
            url = location.origin + '/convite#' + token;
          modal(
            'Convite válido por 7 dias',
            '<p>Compartilhe o link com a pessoa convidada.</p><p class="mono">' +
              h(url) +
              '</p><div class="tools">' +
              btn('Copiar link', 'copyInvite') +
              '</div>',
          );
          act.copyInvite = async () => {
            await navigator.clipboard.writeText(url);
            notify('Convite copiado.');
          };
          dialog.addEventListener('close', () => reload(), { once: true });
        },
        'Gerar link',
      );
    act.revoke = async (n) => {
      if (confirm('Revogar o convite?')) {
        await api(endpoint + '/revoke', { id: n.dataset.id });
        await reload();
      }
    };
    act.member = (n) =>
      edit(
        'Permissões',
        input(
          'role',
          'Acesso',
          ['Editor', 'Visualizador', 'Remover'],
          ctx.members.find((x) => x.uid === n.dataset.id).role,
        ),
        async (b) => {
          if (b.role === 'Remover' && !confirm('Remover o acesso desta pessoa?')) return;
          await api(endpoint + '/member', { uid: n.dataset.id, ...b });
          await reload();
        },
      );
  } else if (tab === 'financeiro') {
    const stats = [
      ['Orçamento', t.budget],
      ['Gasto realizado', f.spent],
      ['Saldo restante', f.remaining],
      ['Previsto ou pendente', f.planned],
      ['Reservas sem lançamento', f.committed],
    ];
    m.innerHTML =
      heading('Financeiro', add('financeiro', '+ Registrar despesa')) +
      (write ? btn('Importar comprovante', 'import', 'outline', 'data-receipt="true"') : '') +
      '<div class="stats">' +
      stats
        .map(
          ([k, v]) =>
            '<div class="stat"><small>' +
            k +
            '</small><strong>' +
            h(money(v, t.currency)) +
            '</strong></div>',
        )
        .join('') +
      '</div>' +
      panel(
        'Gastos por categoria',
        Object.entries(f.byCategory)
          .map(([k, v]) =>
            listRow(
              k,
              money(v, t.currency),
              '<progress aria-label="' +
                h(k) +
                '" max="' +
                f.spent +
                '" value="' +
                v +
                '"></progress>',
            ),
          )
          .join('') || empty('Nenhuma despesa realizada.'),
      ) +
      panel(
        'Despesas',
        selected()
          .map((e) =>
            listRow(
              e.title,
              [money(e.data.base, t.currency), e.data.state, e.data.payer].join(' · '),
              btn('Detalhes', 'details', 'quiet', idAttr(e.id)),
            ),
          )
          .join('') || empty('Nenhuma despesa cadastrada.'),
      ) +
      panel(
        'Acerto entre viajantes',
        f.balances
          .map(([n, v]) =>
            listRow(
              n,
              v > 0
                ? 'A receber ' + money(v, t.currency)
                : v < 0
                  ? 'A pagar ' + money(-v, t.currency)
                  : 'Em dia',
            ),
          )
          .join('') +
          entries
            .filter((e) => e.kind === 'acertos')
            .map(editRow)
            .join('') +
          add('acertos', 'Registrar acerto'),
      ) +
      panel(
        'Conversor de moedas',
        btn('Usar taxa manual', 'fx') + btn('Consultar cotação do BCE', 'quote'),
      );
    const settings = f.settings,
      optsCategories = boot.fields.financeiro.find((a) => a[0] === 'category')[2],
      fmt = (n) => money(n, t.currency),
      limit = (v, n) => (n ? fmt(v) + ' de ' + fmt(n) : fmt(v));
    m.insertAdjacentHTML(
      'beforeend',
      panel(
        'Planejado e realizado',
        listRow(
          'Orçamento consumido',
          f.percent === null ? 'Orçamento em aberto' : f.percent + '%',
        ) +
          listRow('Reserva de emergência', fmt(settings.emergency || 0)) +
          listRow('Disponível após reserva de emergência', fmt(f.available)) +
          (f.average === null
            ? ''
            : listRow('Média por dia transcorrido', fmt(f.average)) +
              listRow(
                'Projeção ao fim da viagem',
                fmt(f.projection) + ' · estimativa pelo ritmo registrado',
              )) +
          Object.entries(settings.categories || {})
            .map(([k, v]) => listRow(k, limit(f.byCategory[k] || 0, v)))
            .join('') +
          (owner ? btn('Ajustar orçamento', 'budget') : ''),
      ) +
        panel(
          'Gastos por dia',
          Object.entries(f.byDay)
            .sort()
            .map(([k, v]) => listRow(k, limit(v, settings.daily)))
            .join('') || empty('Nenhum gasto realizado.'),
        ) +
        panel(
          'Consumo por viajante',
          f.byPerson.map(([k, v]) => listRow(k, limit(v, settings.person))).join('') ||
            empty('Nenhum consumo registrado.'),
        ),
    );
    act.budget = () =>
      edit(
        'Orçamento da viagem',
        input('total', 'Orçamento total', 'money', t.budget / 100) +
          input('emergency', 'Reserva de emergência', 'money', (settings.emergency || 0) / 100) +
          input('daily', 'Meta por dia', 'money', (settings.daily || 0) / 100) +
          input('person', 'Meta por viajante', 'money', (settings.person || 0) / 100) +
          optsCategories
            .map((k, i) =>
              input(
                'cat' + i,
                k,
                'money',
                settings.categories?.[k] ? settings.categories[k] / 100 : '',
              ),
            )
            .join(''),
        async (b) => {
          await api(endpoint + '/budget', {
            ...b,
            revision: t.revision,
            categories: Object.fromEntries(optsCategories.map((k, i) => [k, b['cat' + i]])),
          });
          await reload('Orçamento atualizado.');
        },
      );
    act.quote = () =>
      edit(
        'Cotação de referência',
        input('from', 'Moeda de origem', currencies, 'USD') +
          input('to', 'Moeda de destino', currencies, t.currency) +
          input('amount', 'Valor original', 'money', '1', true),
        async (b) => {
          const r = await api('fx?from=' + b.from + '&to=' + b.to);
          const amount = Number(b.amount.replace(',', '.'));
          if (!Number.isFinite(amount) || amount < 0) throw Error('Valor inválido.');
          modal(
            'Conversão de referência',
            '<p>' +
              h(money(Math.round(amount * r.rate * 100), b.to)) +
              '</p><p>1 ' +
              h(b.from) +
              ' = ' +
              h(r.rate.toLocaleString('pt-BR', { maximumFractionDigits: 6 })) +
              ' ' +
              h(b.to) +
              '</p><p>' +
              h(r.source) +
              ' · ' +
              h(fmtDay(r.date)) +
              '</p><p class="hint">Registre a taxa efetivamente paga ao cadastrar a despesa.</p>',
          );
        },
        'Consultar',
      );
    const accounts = ctx.accounts.list;
    const opts = accounts.map((a) => [a.id, a.name + ' · ' + a.currency]);
    m.insertAdjacentHTML(
      'beforeend',
      panel(
        'Contas e saldos',
        accounts
          .map((a) => listRow(a.name, money(a.balance, a.currency) + ' · ' + a.type))
          .join('') +
          (write && ctx.plan.code !== 'free'
            ? btn('Adicionar conta', 'account') +
              (accounts.length >= 2 ? btn('Registrar transferência ou câmbio', 'transfer') : '')
            : '') +
          ctx.accounts.transfers
            .map((x) => {
              const a = accounts.find((a) => a.id === x.source),
                b = accounts.find((a) => a.id === x.target);
              return listRow(
                a.name + ' para ' + b.name,
                money(x.debit, a.currency) + ' / ' + money(x.credit, b.currency),
              );
            })
            .join(''),
      ),
    );
    act.account = () =>
      edit(
        'Conta manual',
        input('name', 'Nome', 'text', '', true) +
          input('type', 'Tipo', [
            'Dinheiro',
            'Wise',
            'Nubank Global',
            'Cartão de crédito',
            'Conta internacional',
            'Outras',
          ]) +
          input('currency', 'Moeda', currencies, t.currency) +
          input('opening', 'Saldo inicial', 'money', '0', true),
        async (b) => {
          await api(endpoint + '/accounts', { ...b, op: 'create' });
          await reload();
        },
      );
    act.transfer = () => {
      const key = crypto.randomUUID();
      edit(
        'Transferência ou câmbio',
        input('source', 'Conta de saída', opts) +
          input('debit', 'Valor debitado', 'money', '', true) +
          input('target', 'Conta de entrada', opts) +
          input('credit', 'Valor creditado', 'money', '', true),
        async (b) => {
          await api(endpoint + '/accounts', { ...b, op: 'transfer', key });
          await reload();
        },
      );
    };
    act.fx = () =>
      edit(
        'Conversor manual',
        input('amount', 'Valor a converter', 'money', '', true) +
          input('rate', 'Taxa (moeda da viagem por unidade)', 'decimal', '', true),
        async (b) => {
          const n = Number(b.amount.replace(',', '.')),
            r = Number(b.rate.replace(',', '.'));
          if (!Number.isFinite(n * r) || n < 0 || r <= 0)
            throw Error('Informe valor e taxa válidos.');
          modal(
            'Conversão manual',
            '<p>' +
              h(money(Math.round(n * r * 100), t.currency)) +
              '</p><p>Taxa informada por você em ' +
              h(fmtDay(now)) +
              '.</p>',
          );
        },
        'Converter',
      );
  } else if (tab === 'mapa') {
    const rows = entries.filter((e) => e.data.address || (e.data.lat && e.data.lon));
    let liveMap;
    m.innerHTML =
      heading('Mapa e deslocamentos') +
      '<p>Selecione um local salvo para abrir a navegação.</p><div class="tools">' +
      input('day', 'Filtrar por dia', 'date') +
      btn('Abrir mapa OpenStreetMap', 'showMap') +
      (boot.routing ? btn('Calcular deslocamento', 'directions') : '') +
      '</div><div id="mapCanvas" hidden></div><div id="places"></div>';
    const render = () => {
      const day = m.querySelector('input').value;
      const ls = rows.filter((e) => !day || e.day === day);
      const canvas = m.querySelector('#mapCanvas');
      if (liveMap) liveMap.remove();
      liveMap = null;
      canvas.hidden = true;
      act.showMap = async () => {
        canvas.hidden = false;
        if (liveMap) liveMap.remove();
        const lib = await import('./map.js');
        liveMap = await lib.mountMap(canvas, ls);
      };
      m.querySelector('#places').innerHTML =
        ls
          .map((e) =>
            listRow(
              e.title,
              [e.data.address, e.time].filter(Boolean).join(' · '),
              mapLink(e.data.address) + ' ' + btn('Outros mapas', 'maps', 'quiet', idAttr(e.id)),
            ),
          )
          .join('') ||
        empty(
          'Nenhum endereço neste período.',
          'Adicione uma localização à reserva, atividade ou lugar salvo.',
        );
    };
    m.querySelector('input').onchange = render;
    render();
    act.directions = () => {
      const opts = rows.map((r) => [r.id, r.title]);
      edit(
        'Calcular deslocamento',
        input('from', 'Origem', opts) +
          input('to', 'Destino', opts) +
          input('mode', 'Modalidade', [
            ['WALK', 'A pé'],
            ['TRANSIT', 'Transporte público'],
            ['DRIVE', 'Carro'],
            ['BICYCLE', 'Bicicleta'],
          ]) +
          input('consent', 'Enviar esses locais ao Google para calcular a rota', 'checkbox', false),
        async (b) => {
          const r = await api(endpoint + '/directions', b);
          modal(
            'Deslocamento · Google Maps',
            '<p>' +
              h(r.minutes) +
              ' min · ' +
              h(r.meters) +
              ' m</p><div class="timeline">' +
              r.steps
                .map(
                  (s) =>
                    (/^#[0-9a-f]{6}$/i.test(s.color)
                      ? '<svg width="40" height="8" aria-hidden="true"><path d="M4 4h32" stroke="' +
                        s.color +
                        '" stroke-width="6"/></svg>'
                      : '') +
                    listRow(
                      s.line || s.instruction || s.mode,
                      [s.from, s.headsign, s.to, s.count ? s.count + ' paradas' : '']
                        .filter(Boolean)
                        .join(' · '),
                    ),
                )
                .join('') +
              '</div>',
          );
        },
        'Consultar rota',
      );
    };
    act.maps = (n) => {
      const e = eById(n.dataset.id),
        addr = e.data.address || [e.data.lat, e.data.lon].join(',');
      modal(
        e.title,
        '<p>' +
          h(addr) +
          '</p><div class="tools">' +
          mapLink(addr, 'Google Maps') +
          link('Apple Maps', mapUrl(addr, 'apple')) +
          link('Waze', mapUrl(addr, 'waze')) +
          (e.data.lat && e.data.lon
            ? link(
                'Uber',
                'https://m.uber.com/ul/?action=setPickup&dropoff[latitude]=' +
                  encodeURIComponent(e.data.lat) +
                  '&dropoff[longitude]=' +
                  encodeURIComponent(e.data.lon),
              )
            : '') +
          btn('Como chegar a partir de onde estou', 'locate') +
          '</div>',
      );
      act.locate = () => {
        if (!navigator.geolocation) {
          notify('Localização indisponível. Use os links de navegação.');
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (p) => {
            const url = mapUrl(addr) + '&origin=' + p.coords.latitude + ',' + p.coords.longitude;
            modal(
              'Navegar a partir daqui',
              '<p>Origem identificada neste dispositivo.</p>' +
                link('Abrir rota no Google Maps', url),
            );
          },
          () => notify('Localização indisponível. Escolha a origem no aplicativo de mapas.'),
          { timeout: 10000 },
        );
      };
    };
  } else if (tab === 'assistente') {
    m.innerHTML =
      heading('Assistente da viagem') +
      '<div class="panel"><h2>Consultar minha viagem</h2><div class="tools">' +
      [
        ['agenda', 'O que tenho hoje?'],
        ['bookings', 'Consultar reservas'],
        ['budget', 'Quanto posso gastar?'],
      ]
        .map(([k, v]) => btn(v, 'ask', 'outline', 'data-op="' + k + '"'))
        .join('') +
      '</div><div id="answer" aria-live="polite"></div></div>' +
      (boot.ai
        ? panel(
            'Perguntar à IA',
            form(
              input('text', 'Sua pergunta ou pedido de roteiro', 'textarea', '', true) +
                input(
                  'consent',
                  'Autorizar envio da pergunta, destino, agenda e saldo à IA',
                  'checkbox',
                  false,
                ),
              'Consultar',
            ),
          )
        : '<p class="hint">As consultas acima usam os registros desta viagem. A integração de IA está desativada.</p>');
    const answer = async (b) => {
      const r = await api(endpoint + '/assistant', b);
      m.querySelector('#answer').innerHTML = '<p class="answer">' + h(r.text) + '</p>';
    };
    act.ask = (n) => answer({ op: n.dataset.op });
    if (boot.ai) bindForm(m, async (b) => answer({ ...b, op: 'ask' }));
  } else if (boot.fields[tab]) {
    m.innerHTML =
      heading(tabs[tab], add(tab)) +
      '<div class="tools">' +
      (tab === 'reservas' && write ? btn('Importar reserva', 'import') : '') +
      '<label>Buscar<input id="filter" type="search"></label><label>Data<input id="dayFilter" type="date"></label></div><div id="records"></div>';
    const render = () => {
      const term = m.querySelector('#filter').value.toLocaleLowerCase('pt'),
        day = m.querySelector('#dayFilter').value;
      const rows = selected().filter(
        (e) =>
          (!day || e.day === day) &&
          JSON.stringify([e.title, e.data]).toLocaleLowerCase('pt').includes(term),
      );
      let last = null;
      m.querySelector('#records').innerHTML =
        '<div class="' +
        (tab === 'roteiro' ? 'timeline' : '') +
        '">' +
        (rows
          .map((e) => {
            let day = '';
            if (tab === 'roteiro' && last !== e.day) {
              last = e.day;
              day = '<h3>' + h(fmtDay(e.day)) + '</h3>';
            }
            return (
              day +
              editRow(e) +
              (write && ['roteiro', 'checklist'].includes(tab)
                ? btn(e.data.done ? 'Marcar pendente' : 'Concluir', 'toggle', 'quiet', idAttr(e.id))
                : '')
            );
          })
          .join('') || empty('Nenhum registro encontrado.')) +
        '</div>';
    };
    m.querySelector('#filter').oninput = render;
    m.querySelector('#dayFilter').onchange = render;
    render();
    if (tab === 'checklist' && write) {
      m.insertAdjacentHTML(
        'afterbegin',
        btn('Reutilizar lista', 'reuse') + btn('Sugestões de preparativos', 'suggestCheck'),
      );
      act.reuse = async () => {
        const ts = (await api('trips')).filter((x) => x.id !== t.id);
        if (!ts.length) {
          notify('Nenhuma outra viagem disponível.');
          return;
        }
        edit(
          'Reutilizar checklist',
          input(
            'trip',
            'Viagem de origem',
            ts.map((x) => [x.id, x.title]),
          ),
          async (b) => {
            await api(endpoint + '/reuse', b);
            await reload('Itens incorporados.');
          },
        );
      };
      act.suggestCheck = () => {
        const ideas = [
          'Organizar documentos da viagem',
          'Revisar reservas',
          'Preparar a bagagem',
          ...(t.profile === 'Família'
            ? ['Separar itens de cada familiar']
            : t.profile === 'Trabalho'
              ? ['Conferir compromissos de trabalho']
              : []),
        ].filter((x) => !selected().some((e) => e.title === x));
        modal(
          'Sugestões de preparativos',
          '<div class="tools">' +
            (ideas.length
              ? ideas.map((x, i) => btn(x, 'checkIdea', 'outline', 'data-idx="' + i + '"')).join('')
              : empty('Sugestões já adicionadas.')) +
            '</div>',
        );
        act.checkIdea = (n) =>
          entryForm('checklist', {
            title: ideas[Number(n.dataset.idx)],
            data: { category: 'Preparativos' },
          });
      };
    }
    if (tab === 'roteiro' && write) {
      m.insertAdjacentHTML(
        'afterbegin',
        btn('Calendário semanal', 'calendar') + btn('Gerar roteiro do dia', 'generate'),
      );
      act.calendar = () => {
        let start = t.start || now;
        const show = () => {
          const days = Array.from({ length: 7 }, (_, i) =>
            new Date(Date.parse(start + 'T12:00Z') + i * 86400000).toISOString().slice(0, 10),
          );
          const node = modal(
            'Calendário semanal',
            '<div class="tools">' +
              btn('Semana anterior', 'prevWeek') +
              btn('Próxima semana', 'nextWeek') +
              '</div><p class="hint">Arraste uma atividade para outro dia ou use o botão Mover.</p><div class="week">' +
              days
                .map(
                  (day) =>
                    '<section class="weekDay" data-drop="' +
                    day +
                    '"><h3>' +
                    h(fmtDay(day)) +
                    '</h3>' +
                    entries
                      .filter((e) => e.kind === 'roteiro' && e.day === day)
                      .map(
                        (e) =>
                          '<div draggable="true" data-drag="' +
                          e.id +
                          '"><strong>' +
                          h(e.time || 'A definir') +
                          '</strong> ' +
                          h(e.title) +
                          ' ' +
                          btn('Mover', 'moveDay', 'quiet', idAttr(e.id)) +
                          '</div>',
                      )
                      .join('') +
                    '</section>',
                )
                .join('') +
              '</div>',
          );
          const move = (e, target) =>
            edit(
              'Mover atividade',
              input('day', 'Nova data', 'date', target || e.day, true) +
                input('time', 'Horário', 'time', e.time),
              async (b) => {
                if (e.data.locked && !confirm('Mover este compromisso fixo?')) return;
                await api(endpoint + '/entries/' + e.id, {
                  ...e,
                  day: b.day,
                  time: b.time,
                  confirmLocked: !!e.data.locked,
                });
                await reload('Atividade movida.');
              },
            );
          act.prevWeek = () => {
            start = new Date(Date.parse(start + 'T12:00Z') - 7 * 86400000)
              .toISOString()
              .slice(0, 10);
            show();
          };
          act.nextWeek = () => {
            start = new Date(Date.parse(start + 'T12:00Z') + 7 * 86400000)
              .toISOString()
              .slice(0, 10);
            show();
          };
          act.moveDay = (n) => move(eById(n.dataset.id));
          node
            .querySelectorAll('[data-drag]')
            .forEach(
              (n) =>
                (n.ondragstart = (ev) => ev.dataTransfer.setData('text/plain', n.dataset.drag)),
            );
          node.querySelectorAll('[data-drop]').forEach((n) => {
            n.ondragover = (ev) => ev.preventDefault();
            n.ondrop = (ev) => {
              ev.preventDefault();
              const e = eById(ev.dataTransfer.getData('text/plain'));
              if (e && e.kind === 'roteiro') move(e, n.dataset.drop);
            };
          });
        };
        show();
      };
      act.generate = () =>
        edit(
          'Gerar roteiro do dia',
          input('day', 'Dia', 'date', t.start || now, true) +
            input('period', 'Período', ['Dia inteiro', 'Manhã', 'Tarde', 'Noite']) +
            input(
              'guide',
              'Referência editorial',
              [['', 'Somente lugares salvos'], ...boot.guides.map((g) => [g.slug, g.city])],
              boot.guides.find((g) => g.city === t.destination)?.slug || '',
            ) +
            input('pace', 'Ritmo', ['Equilibrado', 'Relaxado', 'Intenso']) +
            input('interest', 'Interesses') +
            input('constraints', 'Restrições e preferências', 'textarea') +
            (boot.ai
              ? input(
                  'consent',
                  'Autorizar uso de IA com estas preferências, agenda e orçamento',
                  'checkbox',
                  false,
                )
              : ''),
          async (b) => {
            const result = await api(endpoint + '/generate', b);
            modal(
              'Proposta para ' + fmtDay(b.day),
              '<p>' +
                h(result.mode) +
                '</p>' +
                result.items
                  .map((item, i) =>
                    listRow(
                      item.title,
                      item.source,
                      btn('Revisar e adicionar', 'pickStop', 'quiet', 'data-idx="' + i + '"'),
                    ),
                  )
                  .join(''),
            );
            act.pickStop = (n) => {
              const item = result.items[Number(n.dataset.idx)];
              entryForm('roteiro', {
                title: item.title,
                day: b.day,
                data: { address: item.address, notes: item.source + ' · ' + b.period },
              });
            };
          },
          'Gerar proposta',
        );
    }
    if (tab === 'roteiro' && write && ctx.plan.code !== 'free') {
      m.insertAdjacentHTML('afterbegin', btn('Otimizar meu roteiro', 'optimize'));
      act.optimize = () =>
        edit(
          'Propor horários',
          input('day', 'Dia do roteiro', 'date', t.start || now, true) +
            input('begin', 'Começar às', 'time', '09:00', true) +
            input('finish', 'Terminar até', 'time', '18:00', true) +
            input('duration', 'Minutos por visita', 'number', '60', true) +
            input('margin', 'Margem entre visitas em minutos', 'number', '30', true),
          async (b) => {
            const p = await api(endpoint + '/optimize', b);
            if (!p.result.length) {
              modal(
                'Proposta de roteiro',
                '<p>Nenhuma atividade flexível sem horário cabe nesse intervalo.</p>',
              );
              return;
            }
            edit(
              'Revisar proposta',
              '<p class="span">A duração e a margem foram informadas por você. Confira deslocamentos e horários de funcionamento.</p>' +
                p.result
                  .map((r) => input(r.id, r.time + '–' + r.end + ' · ' + r.title, 'checkbox', true))
                  .join('') +
                (p.remaining.length
                  ? '<p class="span">Sem espaço: ' + h(p.remaining.join(', ')) + '</p>'
                  : ''),
              async (selected) => {
                await api(endpoint + '/optimize', {
                  ...b,
                  apply: true,
                  selected: p.result.filter((r) => selected[r.id]),
                });
                await reload('Proposta aplicada.');
              },
              'Aplicar itens selecionados',
            );
          },
          'Gerar proposta',
        );
    }
    if (tab === 'memorias')
      m.insertAdjacentHTML(
        'beforeend',
        panel(
          'Retrospectiva',
          listRow(
            t.destination,
            entries.filter((e) => e.kind === 'roteiro' && e.data.done).length +
              ' atividades concluídas · ' +
              files.filter((f) => f.category === 'Fotografia').length +
              ' fotografias visíveis',
          ) +
            files
              .filter((f) => f.category === 'Fotografia')
              .map((f) =>
                listRow(f.name, fmtDay(f.day), btn('Ver foto', 'present', 'quiet', idAttr(f.id))),
              )
              .join('') +
            '<div class="tools">' +
            (write ? btn('Adicionar fotografia', 'photo') : '') +
            (owner
              ? btn('Criar link de resumo', 'snapshot') +
                btn('Revogar links de resumo', 'unpublish')
              : '') +
            '</div>',
        ),
      );
    act.snapshot = async () => {
      if (!confirm('Compartilhar o destino e a quantidade de atividades concluídas?')) return;
      const r = await api(endpoint + '/snapshot', { confirm: true });
      modal(
        'Link do resumo',
        '<p class="mono">' +
          h(location.origin + '/resumo/' + r.id) +
          '</p><p class="hint">Na hospedagem privada, o visitante também precisa de acesso ao Site.</p>',
      );
    };
    act.unpublish = async () => {
      if (confirm('Revogar todos os links de resumo desta viagem?')) {
        await api(endpoint + '/unpublish', {});
        notify('Links revogados.');
      }
    };
  } else m.innerHTML = empty('Módulo não encontrado.');
  if (tab === 'reservas' && write) {
    if (owner && boot.inbound) {
      m.insertAdjacentHTML('beforeend', btn('Endereço de encaminhamento', 'inbox'));
      act.inbox = async () => {
        const r = await api(endpoint + '/inbox', {});
        modal(
          'Encaminhar confirmações',
          '<p>Encaminhe pelo e-mail verificado da sua conta para</p><p class="mono">' +
            h(r.address) +
            '</p>',
        );
      };
    }
    for (const i of ctx.inbox)
      m.insertAdjacentHTML(
        'beforeend',
        listRow(
          i.payload.title,
          'Aguardando revisão',
          btn('Revisar', 'reviewImport', 'outline', idAttr(i.id)),
        ),
      );
    act.reviewImport = (n) => {
      const x = ctx.inbox.find((i) => i.id === n.dataset.id);
      entryForm('reservas', x.payload, '', x.id);
    };
    const token = sessionStorage.getItem('vianu-import');
    if (token) {
      const d = await api('pending', { token }).catch(() => null);
      if (d) {
        sessionStorage.removeItem('vianu-import');
        entryForm('reservas', d.payload, '', d.id);
      } else sessionStorage.removeItem('vianu-import');
    }
  }
  act.export = () => {
    const data = {
      trip: t,
      entries,
      files: files.map((f) => ({ ...f, original: '/api/files/' + f.id + '?download' })),
      members: ctx.members,
      finance: f,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vianu-' + id + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  // Refresh shared data only when no form or keyboard editing is in progress.
  clearTimeout(tripPage.timer);
  const refresh = () => {
    if (
      document.hidden ||
      dialog.open ||
      m.querySelector('input:focus,textarea:focus,select:focus') ||
      m.querySelector('#filter')?.value ||
      m.querySelector('#dayFilter')?.value
    ) {
      tripPage.timer = setTimeout(refresh, 15000);
      return;
    }
    if (['roteiro', 'checklist', 'reservas', 'hoje', 'viajantes'].includes(tab))
      tripPage(el, id, tab).catch(() => {});
  };
  tripPage.timer = setTimeout(refresh, 15000);
}
