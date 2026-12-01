import { unlock, clearOffline } from './offline.js';
const f = document.querySelector('form'),
  out = document.querySelector('#files');
let urls = [];
function reset() {
  for (const s of urls) URL.revokeObjectURL(s);
  urls = [];
  out.replaceChildren();
}
f.onsubmit = async (e) => {
  e.preventDefault();
  reset();
  try {
    const files = await unlock(f.pass.value);
    f.reset();
    if (!files.length) out.textContent = 'Nenhum documento foi desbloqueado com esta senha.';
    for (const file of files) {
      urls.push(file.url);
      const a = document.createElement('a');
      a.href = file.url;
      a.download = file.name;
      a.textContent = 'Abrir original · ' + file.name;
      a.className = 'btn outline';
      out.append(a);
    }
  } catch {
    out.textContent = 'Não foi possível abrir a carteira neste dispositivo.';
  }
};
document.querySelector('#clear').onclick = async () => {
  if (confirm('Apagar todas as cópias offline deste dispositivo?')) {
    await clearOffline();
    reset();
    out.textContent = 'Cópias apagadas.';
  }
};
window.addEventListener('pagehide', reset);
