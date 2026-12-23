// Aviso de versión vieja (desde 1.30.0): cada tanto se mira qué versión está publicada y, si es más nueva
// que la que tiene abierta el usuario, se le pide que actualice.
import { VERSION_APP } from './config.js';

const CADA_MS = 10 * 60 * 1000;
let ultima = 0, mostrada = '';

/** -1, 0 o 1 al comparar "1.29.0" con "1.30.0" */
export function compararVersiones(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}

async function revisar() {
  if (Date.now() - ultima < 60 * 1000) return;
  ultima = Date.now();
  try {
    const resp = await fetch(new URL('./config.js?v=' + Date.now(), import.meta.url), { cache: 'no-store' });
    if (!resp.ok) return;
    // El primero del archivo es AVISAR_VERSION_APP: la última versión que se les avisa a todos
    const m = /VERSION_APP\s*=\s*'([\d.]+)'/.exec(await resp.text());
    if (m && compararVersiones(m[1], VERSION_APP) > 0) mostrar(m[1]);
  } catch (_) { /* sin conexión: se vuelve a probar más tarde */ }
}

function mostrar(nueva) {
  if (mostrada === nueva) return;
  mostrada = nueva;
  document.querySelector('.aviso-version')?.remove();
  const el = document.createElement('div');
  el.className = 'aviso-version';
  el.setAttribute('role', 'alert');
  el.innerHTML = `<div><strong>Hay una versión nueva del portal (${nueva}).</strong>
      <span>Tenés la ${VERSION_APP}. Apretá <kbd>Ctrl</kbd> + <kbd>F5</kbd> para actualizar; en el celular, tocá "Actualizar".</span></div>
    <button type="button" class="btn btn-primario btn-chico" data-version-actualizar>Actualizar</button>`;
  el.querySelector('[data-version-actualizar]').addEventListener('click', async () => {
    try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (_) { /* igual se recarga */ }
    location.reload();
  });
  document.body.appendChild(el);
}

export function vigilarVersion() {
  revisar();
  setInterval(revisar, CADA_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisar(); });
}
