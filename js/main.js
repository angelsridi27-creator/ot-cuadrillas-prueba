// Interfaz de la app: arranque y router. Las pantallas están en js/vistas/, las acciones en js/acciones.js.
import * as db from './db.js';
import { vigilarVersion } from './version.js';
import { activarPrivados, codigoDeLinea } from './logica.js';
import { ES_PRUEBA, VERSION_APP } from './config.js';
import { S, app, aplicarTema, esSup, esDueno, puede, primeraSeccion, limpiarSubs, conservarScroll, avisoConexion, avisoInstalar } from './nucleo.js';
import { vistaCargando, vistaLogin, vistaInspector, vistaEmpresa, vistaSinPerfil } from './vistas/acceso.js';
import { vistaMisOts, vistaOt, pintarOt, vistaCierre } from './vistas/cuadrilla.js';
import { vistaSupervisor } from './vistas/panel.js';
import { vistaRecordatorios, iniciarRecordatorios } from './vistas/recordatorios.js';
import { vistaNovedades, avisarNovedades } from './vistas/novedades.js';
import './acciones.js';
import { instalarRegistroDeErrores, enviarPendientes, navegador } from './errores.js'; // registra los clics, cambios y formularios

// ---------------- Router ----------------

function ruta() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b, c] = h.split('/');
  return { a: a || '', b: b || '', c: c || '' };
}

function navegar(h) { if (location.hash !== h) location.hash = h; else enrutar(); }

function enrutar() {
  limpiarSubs();
  S.seleccion = null;
  if (!S.user) return vistaLogin();
  if (!S.perfil) return vistaSinPerfil();
  if (S.perfil.activo === false) return vistaSinPerfil(true);
  if (S.perfil.rol === 'inspector') return vistaInspector();
  if (S.perfil.rol === 'empresa') return vistaEmpresa();
  const r = ruta();
  if (r.a === 'ot' && r.b) return r.c === 'cierre' ? vistaCierre(r.b) : vistaOt(r.b);
  if (r.a === 'rec') return vistaRecordatorios();
  if (r.a === 'novedades') return esSup() ? navegar('#/sup/novedades') : vistaNovedades();
  if (r.a === 'sup' && esSup()) return vistaSupervisor(r.b || 'inicio', r.c ? decodeURIComponent(r.c) : '');
  if (esSup() && r.a === '') return navegar('#/sup/inicio');
  if (esSup() && r.a === 'mis' && !puede('mis')) return navegar('#/sup/' + primeraSeccion());
  return vistaMisOts();
}

window.addEventListener('hashchange', enrutar);
// Recordar si la lista de recordatorios hechos quedó abierta
app.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('[data-rec-hechos]')) S.recVerHechos = e.target.open; }, true);

window.addEventListener('online', () => refrescarAvisos());
window.addEventListener('offline', () => refrescarAvisos());
function refrescarAvisos() {
  const el = app.querySelector('[data-avisos]');
  if (el) el.innerHTML = avisoConexion() + avisoInstalar();
}


// ---------------- Arranque ----------------

function avisoReinicio(msg) {
  if (!/INTERNAL ASSERTION|Firestore|IndexedDB/i.test(String(msg))) return;
  if (document.querySelector('.aviso-reinicio')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="aviso aviso-rojo aviso-reinicio" role="alert"><div><strong>Hay que reiniciar la app</strong><span>Lo marcado está guardado en el teléfono.</span></div><button class="btn btn-chico" onclick="location.reload()">Reiniciar</button></div>`);
}
window.addEventListener('error', e => avisoReinicio(e.message));
window.addEventListener('unhandledrejection', e => avisoReinicio(e.reason && (e.reason.message || e.reason)));

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; refrescarAvisos(); });

vigilarVersion();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW', err)));
}

instalarRegistroDeErrores();
aplicarTema();
// Entorno de prueba: franja naranja arriba y "PRUEBA" en el título de la pestaña, para no confundirlo con el real
if (ES_PRUEBA) { document.documentElement.classList.add('es-prueba'); document.title = 'PRUEBA · ' + document.title; }
vistaCargando();
let configSub = null;
let perfilSub = null;
let revisarSub = null;
db.alCambiarSesion(async user => {
  S.user = user;
  if (configSub) { configSub(); configSub = null; }
  if (!user) { S.perfil = null; iniciarRecordatorios(null); document.querySelector('.aviso-novedades')?.remove(); return enrutar(); }
  vistaCargando('Cargando tu usuario…');
  S.perfil = await db.obtenerPerfil(user);
  // Permisos y estado del propio usuario en vivo: si el administrador los cambia, se aplican al instante
  if (perfilSub) { perfilSub(); perfilSub = null; }
  if (S.perfil && !esDueno()) {
    perfilSub = db.escucharMiPerfil(user.uid, d => {
      if (!d || !S.perfil) return;
      const antes = JSON.stringify([S.perfil.permisos || {}, S.perfil.activo, S.perfil.rol]);
      S.perfil = { ...S.perfil, permisos: d.permisos, activo: d.activo, rol: d.rol };
      if (JSON.stringify([S.perfil.permisos || {}, S.perfil.activo, S.perfil.rol]) !== antes) enrutar();
    });
  }
  enviarPendientes();   // errores de antes de iniciar sesión
  db.ponerAutor({ nombre: String((S.perfil && S.perfil.nombre) || user.email || ''), rol: String((S.perfil && S.perfil.rol) || '') });
  // Para el panel técnico: con qué versión y navegador entra cada uno
  db.registrarConexion(user.uid, { version: VERSION_APP, navegador: navegador(),
    nombre: String((S.perfil && S.perfil.nombre) || user.email || '').slice(0, 80),
    rol: String((S.perfil && S.perfil.rol) || 'sin perfil').slice(0, 20) }).catch(() => {});
  iniciarRecordatorios(S.perfil && !['inspector', 'empresa'].includes(S.perfil.rol) ? user.uid : null);
  if (revisarSub) { revisarSub(); revisarSub = null; }
  if (esSup()) {
    revisarSub = db.contarRevisar(n => {
      S.nRevisar = n;
      const a = document.querySelector('a[href="#/sup/privada"]');
      if (a) a.textContent = `Poda privada${n ? ' · ' + n : ''}`;
    });
  }
  configSub = db.escucharConfig(cfg => {
    const cambioColores = JSON.stringify(cfg.colores) !== JSON.stringify(S.config.colores);
    const cambioTachado = cfg.tachadoPodaPrivada !== S.config.tachadoPodaPrivada;
    const cambioPlanillas = JSON.stringify(cfg.planillas) !== JSON.stringify(S.config.planillas);
    const cambioRayos = JSON.stringify(cfg.rayos) !== JSON.stringify(S.config.rayos);
    S.config = cfg;
    if (cambioRayos) dispatchEvent(new Event('ajustes-rayos'));   // lo escucha el mapa del clima
    activarPrivados(cfg.tachadoPodaPrivada);
    const r = ruta();
    // Si la pantalla de emisión se dibujó antes de que llegara la configuración, completa
    // el código de línea y el número sugerido (solo si el supervisor no los tocó)
    const form = document.querySelector('[data-form=emitir]');
    if (form) {
      const cod = form.querySelector('[name=codigo]');
      if (cod && !cod.value && !cod.dataset.tocado) cod.value = codigoDeLinea(cfg, S.lineaElegida);
      const nro = form.querySelector('[name=nro]');
      if (nro && !nro.dataset.tocado) {
        const p = db.proximoNroOT(cfg.ultimaSecuencia);
        nro.value = p.nro; S.secuenciaSugerida = p.secuencia;
      }
    }
    if ((cambioColores || cambioTachado) && S.ot && r.a === 'ot' && r.b === S.ot.id && r.c !== 'cierre') conservarScroll(pintarOt);
    if ((cambioTachado || cambioPlanillas || (cambioRayos && r.b === 'opciones')) && r.a === 'sup') enrutar();
  });
  enrutar();
  // Después de una actualización, aviso de lo nuevo (una sola vez)
  if (S.perfil && S.perfil.activo !== false && !['inspector', 'empresa'].includes(S.perfil.rol)) avisarNovedades(esSup() ? '#/sup/novedades' : '#/novedades');
  // Precarga el generador de PDF para que funcione después sin señal
  if (navigator.onLine) setTimeout(() => import('./pdf.js').catch(() => {}), 4000);
});

export { navegar, refrescarAvisos };
