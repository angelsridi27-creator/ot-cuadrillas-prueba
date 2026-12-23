// Estado compartido, utilidades, tema claro/oscuro, íconos y avisos.
import { COLORES_DEFECTO, puedeVer, puedeVerPlanilla } from './logica.js';
import { CORREO_ADMIN } from './config.js';

// ---------------- Estado y utilidades ----------------

/** @type {EstadoPortal} */
const S = {
  user: null, perfil: null, config: { colores: COLORES_DEFECTO, ultimaSecuencia: 0, codigosLinea: {}, codigosOT: {}, tachadoPodaPrivada: true },
  subs: [], filtro: 'todos', seleccion: null, ot: null, otMeta: null,
  reclamos: null, lineaElegida: '', usuarios: null, instalar: null,
  rec: [], recEditando: null
};
const app = document.getElementById('app');

// ---------------- Tema claro / oscuro ----------------
// La primera vez sigue la configuración del equipo; si el usuario lo cambia, queda recordado.
const temaGuardado = () => { try { return localStorage.getItem('tema'); } catch (_) { return null; } };
const temaActual = () => temaGuardado() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro');
function aplicarTema() {
  const t = temaActual();
  document.documentElement.dataset.tema = t;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = t === 'oscuro' ? '#0F2A20' : '#0B5D44';
  document.querySelectorAll('[data-accion=tema]').forEach(b => { b.innerHTML = contenidoBotonTema(b.classList.contains('btn-icono')); b.setAttribute('aria-label', t === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'); });
}
const contenidoBotonTema = soloIcono => temaActual() === 'oscuro' ? icono.sol + (soloIcono ? '' : ' Modo claro') : icono.luna + (soloIcono ? '' : ' Modo oscuro');
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!temaGuardado()) aplicarTema(); }); } catch (_) { /* navegador viejo */ }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const esSup = () => S.perfil && S.perfil.rol === 'supervisor';
// Dueño de la app (cuenta de administrador): ve todo y es el único que cambia permisos
const esDueno = () => !!(S.user && String(S.user.email || '').toLowerCase() === CORREO_ADMIN);
const puede = clave => puedeVer(S.perfil, clave, esDueno());
const planillasVisibles = () => (S.config.planillas || []).filter(p => puedeVerPlanilla(S.perfil, p, esDueno()));
// Secciones del panel en orden (para elegir a dónde entra un supervisor) y su permiso
const SECCIONES_PANEL = [['ots', 'ots'], ['emitir', 'emitir'], ['privada', 'privada'], ['mapa', 'mapa'], ['peligrosa', 'peligrosa'], ['avance', 'avance'],
  ['termo', 'termo'], ['tct', 'tct'], ['vehiculos', 'vehiculos'], ['francos', 'francos'],
  ['inv', 'inventario'], ['cargo', 'inventario'], ['afuera', 'inventario'], ['pertigas', 'pertigas'], ['panol', 'panol'], ['remito', 'remitos'], ['remitosp', 'remitos'], ['destinatarios', 'remitos'], ['remitos', 'remitosHist'],
  ['planillas', 'planillasAdmin'], ['usuarios', 'usuarios'], ['colores', 'colores'], ['opciones', 'opciones'], ['registro', 'registro'], ['calidad', 'registro'], ['flujo', 'flujo'], ['ubicacion', 'ubicacion'], ['clima', 'clima'], ['calendario', 'calendario'], ['perfilado', 'perfilado'], ['maquetas', 'maquetas']];
const permisoDeSeccion = s => (SECCIONES_PANEL.find(([k]) => k === s) || [s, s])[1];
const primeraSeccion = () => {
  const s = SECCIONES_PANEL.find(([k, p]) => puede(p) && (k !== 'privada' || S.config.tachadoPodaPrivada));
  return s ? s[0] : 'sin-acceso';
};

function limpiarSubs() { S.subs.forEach(u => { try { u(); } catch (_) { /* nada */ } }); S.subs = []; }

// Los avisos de falla ("No se pudo …") también van al registro de errores (lo engancha js/errores.js)
let alAvisarFalla = null;
function alMostrarFalla(fn) { alAvisarFalla = fn; }
function toast(msg, tipo = 'info') {
  if (tipo === 'error' && alAvisarFalla && /^No se pud/.test(String(msg))) { try { alAvisarFalla(String(msg)); } catch (e) { /* nada */ } }
  const t = document.createElement('div');
  t.className = `toast toast-${tipo}`;
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('fuera'), 3200);
  setTimeout(() => t.remove(), 3700);
}

function render(html) {
  app.innerHTML = html;
}

function conservarScroll(fn) {
  const m = app.querySelector('.scroll');
  const top = m ? m.scrollTop : 0;
  fn();
  const m2 = app.querySelector('.scroll');
  if (m2) m2.scrollTop = top;
}

// Marcas guardadas en el teléfono que todavía no llegaron al servidor
const pend = {
  clave: id => 'pend:' + id,
  leer(id) { try { return JSON.parse(localStorage.getItem(this.clave(id)) || '[]'); } catch (_) { return []; } },
  agregar(id, rid) { const s = new Set(this.leer(id)); s.add(rid); try { localStorage.setItem(this.clave(id), JSON.stringify([...s])); } catch (_) { /* nada */ } },
  limpiar(id) { try { localStorage.removeItem(this.clave(id)); } catch (_) { /* nada */ } },
  total() {
    let n = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('pend:')) n += JSON.parse(localStorage.getItem(k) || '[]').length; } } catch (_) { /* nada */ }
    return n;
  }
};

const icono = {
  volver: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  salir: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  sinSenal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-9.6-3.6M5 12.6a10 10 0 0 1 3-1.8M19 12.6a10 10 0 0 0-4.3-2.2M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/></svg>',
  bandera: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>',
  sol: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  luna: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>',
  campana: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  ok: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>'
};

function avisoConexion() {
  const n = pend.total();
  if (!navigator.onLine) {
    return `<div class="aviso aviso-ambar" role="status">${icono.sinSenal}<div><strong>Sin señal</strong><span>${n ? `${n} cambio${n > 1 ? 's' : ''} guardado${n > 1 ? 's' : ''} en el teléfono. ` : ''}Se envían solos al volver la conexión con la app abierta.</span></div></div>`;
  }
  if (n) {
    return `<div class="aviso aviso-ambar" role="status">${icono.sinSenal}<div><strong>Enviando cambios…</strong><span>${n} pendiente${n > 1 ? 's' : ''}. Mantené la app abierta.</span></div></div>`;
  }
  return '';
}

function avisoInstalar() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) {
    return `<div class="aviso aviso-azul"><div><strong>Instalá la app en el iPhone</strong><span>En Safari tocá Compartir y después "Agregar a pantalla de inicio". Instalada funciona sin señal y no pierde los datos.</span></div></div>`;
  }
  if (S.instalar) {
    return `<div class="aviso aviso-azul"><div><strong>Instalá la app</strong><span>Así funciona sin señal y se abre desde la pantalla de inicio.</span></div><button class="btn btn-chico" data-accion="instalar">Instalar</button></div>`;
  }
  return '';
}

export { app, esc, render, icono, S, temaActual, contenidoBotonTema, esSup, puede, conservarScroll, pend, avisoConexion, avisoInstalar, esDueno, planillasVisibles, permisoDeSeccion, primeraSeccion, toast, aplicarTema, limpiarSubs, alMostrarFalla };
