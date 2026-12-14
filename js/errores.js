// Registro de errores de los usuarios: cuando algo falla en el navegador de alguien, queda anotado
// en la base (colección "errores") con la pantalla, el usuario, la versión y el navegador.
// Lo ve el administrador en Configuración → Errores registrados.
import * as db from './db.js';
import { VERSION_APP } from './config.js';
import { S, alMostrarFalla } from './nucleo.js';

const MAX_POR_SESION = 10;          // tope por pestaña abierta, para no llenar la base si algo falla en bucle
const IGNORAR = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:/i;
let enviados = 0;
const vistos = new Set();
const pendientes = [];

function textoDe(err) {
  if (!err) return 'Error sin detalle';
  if (typeof err === 'string') return err;
  return (err.code ? err.code + ': ' : '') + (err.message || String(err));
}

export function navegador() {
  const ua = navigator.userAgent || '';
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Otro';
  const m = ua.match(/(Edg|OPR|Chrome|Firefox|Version)\/(\d+)/);
  const nombre = !m ? '?' : { Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[m[1]] || m[1];
  return `${so} · ${nombre} ${m ? m[2] : ''}`.trim();
}

/** Anota un error. "origen" dice de dónde vino: página, promesa, base: …, aviso. */
export function reportarError(origen, err) {
  try {
    const mensaje = textoDe(err).slice(0, 500);
    const pila = String((err && err.stack) || '').slice(0, 2000);
    if (IGNORAR.test(mensaje) || IGNORAR.test(pila)) return;
    const clave = origen + '|' + mensaje;
    if (vistos.has(clave)) return;          // el mismo error se anota una sola vez por sesión
    vistos.add(clave);
    pendientes.push({
      origen: String(origen).slice(0, 80), mensaje, pila,
      pantalla: String(location.hash || '#/').slice(0, 120),
      enLinea: navigator.onLine, navegador: navegador()
    });
    enviarPendientes();
  } catch (e) { /* el registro nunca debe romper nada */ }
}

/** Los errores de antes de iniciar sesión esperan hasta que haya un usuario. */
export function enviarPendientes() {
  if (!S.user) return;
  while (pendientes.length && enviados < MAX_POR_SESION) {
    const e = pendientes.shift();
    enviados++;
    db.registrarError({
      ...e, uid: S.user.uid, version: VERSION_APP,
      nombre: String((S.perfil && S.perfil.nombre) || S.user.email || '').slice(0, 80),
      rol: String((S.perfil && S.perfil.rol) || (S.user.email ? 'sin perfil' : '')).slice(0, 20)
    }).catch(() => {});
  }
}

export function instalarRegistroDeErrores() {
  window.addEventListener('error', e => reportarError('página', e.error || e.message));
  window.addEventListener('unhandledrejection', e => reportarError('promesa', e.reason));
  db.alErrorDeEscucha((que, err) => reportarError(que, err));
  alMostrarFalla(msg => reportarError('aviso', msg));
}
