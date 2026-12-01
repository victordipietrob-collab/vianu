import {
  h,
  boot,
  act,
  api,
  notify,
  btn,
  input,
  bindForm,
  modal,
  dialog,
  edit,
  values,
  listRow,
  empty,
  link,
  idAttr,
  fmtDay,
} from './ui.js';
import { keepOffline, hasOffline, removeOffline } from './offline.js';
export function uploadForm(tools, defaults = {}) {
  const { ctx, endpoint, reload } = tools;
  const opts = [['', 'Sem vínculo'], ...ctx.entries.map((e) => [e.id, e.title])];
  edit(
    'Adicionar arquivos',
    '<label class="span">PDF, JPG, PNG ou WEBP · até 8 MB por arquivo<input type="file" name="original" multiple required accept="image/jpeg,image/png,image/webp,application/pdf"></label>' +
      input(
        'category',
        'Categoria',
        [
          'Cartão de embarque',
          'Hospedagem',
          'Aluguel de carro',
          'Restaurante',
          'Atração',
          'Evento',
          'Transporte',
          'Seguro',
          'Documento pessoal',
          'Fotografia',
          'Outros',
        ],
        defaults.category || 'Outros',
      ) +
      input('entry', 'Registro associado', opts, defaults.entry) +
      input('day', 'Data de uso', 'date') +
      input('private', 'Visível somente para mim', 'checkbox', true),
    async (b, f) => {
      const files = [...f.elements.original.files];
      for (const file of files) {
        const fd = new FormData();
        for (const k of ['category', 'entry', 'day', 'private']) fd.set(k, String(b[k]));
        fd.set('file', file);
        const r = await api(endpoint + '/files', fd);
        if (
          r.duplicate &&
          confirm('“' + file.name + '” já está na Wallet. Manter uma segunda cópia?')
        ) {
          fd.set('allowDuplicate', 'true');
          await api(endpoint + '/files', fd);
        }
      }
      await reload('Envio concluído.');
    },
    'Salvar arquivos',
  );
}
export function showOriginal(tools, id) {
  const { ctx } = tools,
    files = ctx.files.filter((f) => !f.archived || f.id === id),
    idx = files.findIndex((f) => f.id === id),
    f = files[idx];
  if (!f) return;
  dialog.classList.add('bigDialog');
  dialog.addEventListener('close', () => dialog.classList.remove('bigDialog'), { once: true });
  const src = '/api/files/' + f.id;
  modal(
    f.name,
    '<div class="viewer">' +
      (f.mime === 'application/pdf'
        ? '<iframe src="' + src + '" title="PDF original"></iframe>'
        : '<img src="' + src + '" alt="' + h(f.name) + '">') +
      '<div class="actions">' +
      link('Baixar original', src + '?download') +
      (idx > 0 ? btn('Anterior', 'present', 'quiet', idAttr(files[idx - 1].id)) : '') +
      (idx < files.length - 1
        ? btn('Próximo', 'present', 'quiet', idAttr(files[idx + 1].id))
        : '') +
      btn('Tela cheia', 'fullscreen', 'quiet') +
      '</div></div>',
  );
  act.fullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (dialog.requestFullscreen) await dialog.requestFullscreen();
    else notify('Use a ampliação do navegador.');
  };
}
export async function walletView(m, tools) {
  const { ctx, write, reload } = tools,
    manage = (f) => write && (f.owner === boot.user.id || tools.owner);
  m.innerHTML =
    '<div class="sectionTitle"><h2>Documentos e ingressos</h2>' +
    (write ? btn('+ Adicionar documento', 'upload', 'primary') : '') +
    '</div><div class="tools"><label>Buscar documento<input id="search" type="search"></label><label>Visualização<select id="arch"><option value="0">Ativos</option><option value="1">Arquivados</option></select></label>' +
    link('Abrir Wallet offline', '/offline.html', 'quiet') +
    '</div><div id="docs"></div>';
  const saved = new Set();
  for (const f of ctx.files) if (await hasOffline(f.id, f.version)) saved.add(f.id);
  const render = () => {
    const term = m.querySelector('#search').value.toLowerCase(),
      arch = Number(m.querySelector('#arch').value),
      files = ctx.files.filter(
        (f) => f.archived === arch && (f.name + ' ' + f.category).toLowerCase().includes(term),
      );
    m.querySelector('#docs').innerHTML =
      files
        .map((f) =>
          listRow(
            f.name,
            [
              f.category,
              fmtDay(f.day),
              f.private ? 'Privado' : 'Compartilhado',
              f.used ? 'Utilizado' : '',
              saved.has(f.id) ? 'Salvo offline' : '',
            ]
              .filter(Boolean)
              .join(' · '),
            btn('Apresentar', 'present', 'outline', idAttr(f.id)) +
              btn('Opções', 'fileOptions', 'quiet', idAttr(f.id)),
          ),
        )
        .join('') ||
      empty('Nenhum arquivo nesta seleção.', 'Adicione o PDF ou a imagem original da sua reserva.');
  };
  m.querySelector('#search').oninput = render;
  m.querySelector('#arch').onchange = render;
  render();
  act.fileOptions = (n) => {
    const f = ctx.files.find((x) => x.id === n.dataset.id);
    modal(
      f.name,
      '<p>' +
        h(f.category) +
        ' · ' +
        Math.ceil(f.bytes / 1024) +
        ' KB</p><div class="tools">' +
        link('Download', '/api/files/' + f.id + '?download') +
        (saved.has(f.id)
          ? btn('Remover cópia offline', 'forget')
          : ctx.plan.code !== 'free'
            ? btn('Disponibilizar offline', 'keep')
            : '') +
        (manage(f) && f.owner === boot.user.id ? btn('Substituir original', 'replaceFile') : '') +
        (manage(f)
          ? btn(f.used ? 'Marcar não utilizado' : 'Marcar utilizado', 'used') +
            btn(f.archived ? 'Restaurar' : 'Arquivar', 'archive') +
            btn('Excluir', 'removeFile', 'danger')
          : '') +
        '</div>',
    );
    act.replaceFile = () =>
      edit(
        'Substituir original',
        '<p class="span">O novo arquivo passará a ser apresentado neste ingresso.</p><label>Novo original<input type="file" name="file" required accept="application/pdf,image/jpeg,image/png,image/webp"></label>',
        async (b, form) => {
          if (!confirm('Substituir o arquivo original?')) return;
          const fd = new FormData(form);
          fd.set('version', String(f.version));
          await api('files/' + f.id + '/replace', fd);
          await removeOffline(f.id);
          await reload('Original substituído.');
        },
        'Substituir',
      );
    act.keep = () =>
      edit(
        'Salvar neste dispositivo',
        input(
          'pass',
          'Senha para abrir a cópia offline (10 caracteres ou mais)',
          'password',
          '',
          true,
        ),
        async (b) => {
          await keepOffline(f, b.pass);
          await reload('Original salvo para acesso offline.');
        },
        'Criptografar e salvar',
      );
    act.forget = async () => {
      await removeOffline(f.id);
      await reload('Cópia local removida.');
    };
    act.used = async () => {
      await api('files/' + f.id, { used: !f.used });
      await reload();
    };
    act.archive = async () => {
      await api('files/' + f.id, { archived: !f.archived });
      await reload();
    };
    act.removeFile = async () => {
      if (confirm('Excluir o original “' + f.name + '”?')) {
        await api('files/' + f.id, { remove: true, confirm: true });
        await removeOffline(f.id);
        await reload('Arquivo excluído.');
      }
    };
  };
}
