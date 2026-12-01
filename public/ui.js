export const boot = JSON.parse(document.querySelector('#boot').textContent),
  app = document.querySelector('#app');
export const h = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const money = (n, c = 'BRL') =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: c }).format(n / 100);
export const fmtDay = (s) =>
  s
    ? new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(s + 'T12:00:00Z'))
    : 'Sem data';
export const dateRange = (t) =>
  t.start ? fmtDay(t.start) + ' – ' + fmtDay(t.end) : 'Datas em aberto';
export const today = (tz) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export const localTime = (tz) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: tz,
  }).format(new Date());
export function notify(msg) {
  const el = document.querySelector('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => el.classList.remove('show'), 5000);
}
export function btn(text, action, cls = 'outline', attrs = '') {
  return (
    '<button type="button" class="btn ' +
    cls +
    '" data-act="' +
    h(action) +
    '" ' +
    attrs +
    '>' +
    h(text) +
    '</button>'
  );
}
export function link(text, url, cls = 'outline') {
  return '<a class="btn ' + cls + '" href="' + h(url) + '">' + h(text) + '</a>';
}
export function input(name, label, type = 'text', value = '', required = false) {
  if (Array.isArray(type))
    return (
      '<label>' +
      h(label) +
      '<select name="' +
      h(name) +
      '">' +
      type
        .map((x) => {
          const [v, l] = Array.isArray(x) ? x : [x, x];
          return (
            '<option value="' +
            h(v) +
            '"' +
            (String(v) === String(value) ? ' selected' : '') +
            '>' +
            h(l) +
            '</option>'
          );
        })
        .join('') +
      '</select></label>'
    );
  if (type === 'checkbox')
    return (
      '<label class="check"><input type="checkbox" name="' +
      h(name) +
      '"' +
      (value ? ' checked' : '') +
      '>' +
      h(label) +
      '</label>'
    );
  if (type === 'textarea')
    return (
      '<label class="span">' +
      h(label) +
      '<textarea name="' +
      h(name) +
      '" rows="3" ' +
      (required ? 'required' : '') +
      '>' +
      h(value) +
      '</textarea></label>'
    );
  return (
    '<label>' +
    h(label) +
    '<input name="' +
    h(name) +
    '" type="' +
    (['money', 'decimal'].includes(type) ? 'text' : h(type || 'text')) +
    '" ' +
    (['money', 'decimal'].includes(type) ? 'inputmode="decimal"' : '') +
    ' value="' +
    h(value) +
    '" ' +
    (required ? 'required' : '') +
    ' ' +
    (type === 'password' ? 'maxlength="256"' : '') +
    '></label>'
  );
}
export function form(contents, submit = 'Salvar') {
  return (
    '<form class="form"><div class="fields">' +
    contents +
    '</div><p class="formError" role="alert"></p><button type="submit" class="btn primary">' +
    h(submit) +
    '</button></form>'
  );
}
export function values(f) {
  const b = Object.fromEntries(new FormData(f));
  for (const el of f.querySelectorAll('input[type=checkbox]')) b[el.name] = el.checked;
  return b;
}
export async function api(path, b) {
  const res = await fetch('/api/' + path, {
    method: b === undefined ? 'GET' : 'POST',
    headers:
      b !== undefined && !(b instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: b === undefined ? undefined : b instanceof FormData ? b : JSON.stringify(b),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error('Falha de conexão. Tente novamente.');
  }
  if (!res.ok) throw Error(data.error || 'Não foi possível concluir.');
  return data;
}
export function bindForm(root, fn) {
  const f = root.matches?.('form') ? root : root.querySelector('form');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const button = f.querySelector('[type=submit]');
    button.disabled = true;
    f.querySelector('.formError').textContent = '';
    try {
      await fn(values(f), f);
    } catch (err) {
      f.querySelector('.formError').textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  return f;
}
export const dialog = document.querySelector('#dialog'),
  dialogBody = document.querySelector('#dialog-body');
document.querySelector('#close').onclick = () => dialog.close();
export function modal(title, body) {
  dialogBody.innerHTML = '<h2>' + h(title) + '</h2>' + body;
  if (!dialog.open) dialog.showModal();
  return dialogBody;
}
export function edit(title, body, cb, submit) {
  return bindForm(modal(title, form(body, submit)), cb);
}
export const empty = (title, description = '') =>
  '<div class="empty"><strong>' +
  h(title) +
  '</strong>' +
  (description ? '<p>' + h(description) + '</p>' : '') +
  '</div>';
export const title = (t, s = '') =>
  '<div class="pageTitle"><h1>' + h(t) + '</h1>' + (s ? '<p>' + h(s) + '</p>' : '') + '</div>';
export const act = {};
document.addEventListener('click', async (e) => {
  const node = e.target.closest('[data-act]');
  if (!node || !act[node.dataset.act]) return;
  try {
    await act[node.dataset.act](node);
  } catch (err) {
    notify(err.message);
  }
});
export const safePath = (v) =>
  typeof v === 'string' && /^\/(?!\/)/.test(v) && !v.includes('\\') ? v : '/app';
export const next = safePath(new URLSearchParams(location.search).get('seguir'));
export const mapUrl = (address, provider = 'google') =>
  provider === 'apple'
    ? 'https://maps.apple.com/?daddr=' + encodeURIComponent(address)
    : provider === 'waze'
      ? 'https://www.waze.com/live-map/directions?q=' + encodeURIComponent(address)
      : 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(address);
export const mapLink = (address, name = 'Como chegar') =>
  '<a class="textLink" target="_blank" rel="noreferrer" href="' +
  h(mapUrl(address)) +
  '">' +
  h(name) +
  '</a>';
export function listRow(t, s, actions = '') {
  return (
    '<article class="row"><div><strong>' +
    h(t) +
    '</strong><small>' +
    h(s) +
    '</small></div><div class="rowActions">' +
    actions +
    '</div></article>'
  );
}
export const idAttr = (id) => 'data-id="' + h(id) + '"';
export const signIn = (p) => '/signin-with-chatgpt?return_to=' + encodeURIComponent(p);
