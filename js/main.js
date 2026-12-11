// Interfaz de la app: cuadrilla (celular) y panel del supervisor.
import * as db from './db.js';
import {
  agruparPorCategoria, jornadasDeOT, jornadaDeFecha, hoyISO, fechaAR, fondoPrioridad,
  avanceOT, categoriaOT, textoInicialOT, compararPiquetes, CATEGORIAS_OT, MAX_JORNADAS,
  COLORES_DEFECTO, secuenciaDeNro, estadoMarca, MOTIVOS_PROCESO, privadoDe, activarPrivados,
  textoPiquete, excluidoDeOT, codigoDeLinea, textoRelevamiento, resumenPrivados, fechaRelevISO,
  PODA_PELIGROSA, podaPeligrosaDe, PERMISOS_PANEL, puedeVer, puedeVerPlanilla, ESTADOS_PODA, avancePorLinea,
  PRIORIDAD_TERMO, diasDesde, textoAntiguedad, pendientesTermo, CATEGORIA_VEHICULO, estadoRto, estadoItv,
  estadoRecordatorio, alertasRecordatorios, textoFechaRecordatorio, ordenarRecordatorios,
  estiloEstadoHta, htaAfuera, estadoEnsayo, partesUbicacion,
  PERMISOS_OPT_IN, TIPOS_REMITO, tipoRemito, proximoRemitoHta, avisosItemRemito, ESTADOS_REMITO, remitosSinFirmar
} from './logica.js';
import * as mapaMod from './mapa.js';
import { VERSION_APP, NRO_OT_PDF, URL_APP_PODA, URL_TABLERO_LICENCIAS, CORREO_ADMIN, TITULO_APP, FIRMA, ES_PRUEBA } from './config.js';

// ---------------- Estado y utilidades ----------------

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
  ['termo', 'termo'], ['vehiculos', 'vehiculos'],
  ['inv', 'inventario'], ['cargo', 'inventario'], ['afuera', 'inventario'], ['pertigas', 'pertigas'], ['panol', 'panol'], ['remito', 'remitos'], ['remitosp', 'remitos'], ['remitos', 'remitosHist'],
  ['planillas', 'planillasAdmin'], ['usuarios', 'usuarios'], ['colores', 'colores'], ['opciones', 'opciones']];
const permisoDeSeccion = s => (SECCIONES_PANEL.find(([k]) => k === s) || [s, s])[1];
const primeraSeccion = () => {
  const s = SECCIONES_PANEL.find(([k, p]) => puede(p) && (k !== 'privada' || S.config.tachadoPodaPrivada));
  return s ? s[0] : 'sin-acceso';
};

function limpiarSubs() { S.subs.forEach(u => { try { u(); } catch (_) { /* nada */ } }); S.subs = []; }

function toast(msg, tipo = 'info') {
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
  const r = ruta();
  if (r.a === 'ot' && r.b) return r.c === 'cierre' ? vistaCierre(r.b) : vistaOt(r.b);
  if (r.a === 'rec') return vistaRecordatorios();
  if (r.a === 'sup' && esSup()) return vistaSupervisor(r.b || primeraSeccion(), r.c ? decodeURIComponent(r.c) : '');
  if (esSup() && r.a === '') return navegar('#/sup/' + primeraSeccion());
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

// ---------------- Vistas: acceso ----------------

function vistaCargando(msg = 'Cargando…') {
  render(`<div class="centro"><div class="spinner" aria-hidden="true"></div><p>${esc(msg)}</p></div>`);
}

function vistaLogin(error = '') {
  render(`
  <div class="login">
    <div class="login-marca"><span class="marca-chica">EPEC · Redes de Alta Tensión</span><h1>${TITULO_APP}</h1><span class="firma">${FIRMA}</span></div>
    <form class="tarjeta login-form" data-form="login" novalidate>
      <label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="ej.: rojo.g"></label>
      <label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
      ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primario btn-grande" type="submit">Ingresar</button>
      <p class="nota">La primera vez necesitás señal para ingresar. Después la app funciona sin conexión.</p>
    </form>
    <p class="version">v${VERSION_APP}</p>
  </div>`);
}

function vistaInspector() {
  render(`
  <div class="centro">
    <h1>Usuario de inspección de poda</h1>
    <p>Este usuario es para la app de certificación de poda, no para las OT de cuadrillas.</p>
    <button class="btn" data-accion="salir">${icono.salir} Salir</button>
  </div>`);
}

function vistaSinPerfil(inactivo = false) {
  render(`
  <div class="centro">
    <h1>${inactivo ? 'Usuario desactivado' : 'Usuario sin permisos'}</h1>
    <p>${inactivo ? 'Tu usuario fue desactivado.' : 'Tu usuario todavía no tiene una cuadrilla asignada.'} Pedile al supervisor que lo revise.</p>
    <button class="btn" data-accion="salir">${icono.salir} Salir</button>
  </div>`);
}

// ---------------- Vistas: cuadrilla ----------------

function encabezado({ titulo, sub = '', volver = '', extra = '' }) {
  return `
  <header class="barra">
    ${volver ? `<a class="btn-icono" href="${volver}" aria-label="Volver">${icono.volver}</a>` : ''}
    <div class="barra-titulo">${sub ? `<span class="barra-sub">${esc(sub)}</span>` : ''}<strong>${esc(titulo)}</strong></div>
    ${extra}
    <button class="btn-icono" data-accion="tema" aria-label="${temaActual() === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}">${contenidoBotonTema(true)}</button>
  </header>`;
}

function chipsJornadas(ot) {
  const js = jornadasDeOT(ot.marcas, S.config.colores);
  const cuenta = {};
  Object.values(ot.marcas || {}).forEach(m => { const j = m && jornadaDeFecha(js, m.fecha); if (j) cuenta[j.n] = (cuenta[j.n] || 0) + 1; });
  return js.map(j => `<span class="chip-j"><span class="cuadro" style="background:${esc(j.color)}"></span>${esc(j.texto)} · ${cuenta[j.n] || 0}</span>`).join('');
}

/** Aviso al supervisor si la poda privada de la OT tiene más de una empresa o más de un mes. */
function avisoPrivados(ot) {
  const r = resumenPrivados(ot);
  if (!r.conflicto) return '';
  return `<div class="aviso aviso-rojo" role="alert"><div><strong>Poda privada de más de una empresa o mes en esta OT</strong><span>Empresas: ${esc(r.empresas.join(', '))} · Meses: ${esc(r.meses.join(', '))}. En el PDF sale una sola leyenda con todos; revisalo.</span></div></div>`;
}

function barraAvance(ot) {
  const { total } = avanceOT(ot);
  const js = jornadasDeOT(ot.marcas, S.config.colores);
  const cuenta = {};
  Object.values(ot.marcas || {}).forEach(m => { const j = m && estadoMarca(m) === 'realizado' && jornadaDeFecha(js, m.fecha); if (j) cuenta[j.n] = (cuenta[j.n] || 0) + 1; });
  return `<div class="avance" aria-hidden="true">${js.map(j => `<span style="width:${total ? (cuenta[j.n] || 0) / total * 100 : 0}%;background:${esc(j.color)}"></span>`).join('')}</div>`;
}

function vistaMisOts() {
  const p = S.perfil;
  const pintar = (ots, cargando = false) => {
    const abiertas = (ots || []).filter(o => o.estado !== 'cerrada');
    render(`
    <div class="pantalla">
      <div class="firma-barra">${FIRMA}</div>
      ${encabezado({
        titulo: 'Mis órdenes de trabajo',
        sub: p.cuadrilla ? `${p.cuadrilla} · ${p.nombre || ''}` : (p.nombre || ''),
        extra: `${esSup() ? '<a class="btn-icono texto" href="#/sup/ots">Panel</a>' : ''}${botonCampana()}<button class="btn-icono" data-accion="salir" aria-label="Salir">${icono.salir}</button>`
      })}
      <div data-avisos>${avisoConexion()}${avisoInstalar()}</div>
      <main class="scroll contenido">
        ${cargando ? '<p class="nota">Cargando órdenes…</p>' : ''}
        ${!cargando && !abiertas.length ? '<div class="vacio"><strong>No tenés órdenes asignadas</strong><span>Cuando el supervisor emita una OT para tu cuadrilla, aparece acá.</span></div>' : ''}
        ${abiertas.map(ot => {
          const a = avanceOT(ot);
          return `
          <a class="tarjeta tarjeta-ot" href="#/ot/${esc(ot.id)}">
            <div class="fila-esp"><span class="mono verde">OT ${esc(ot.nro)}</span><span class="estado ${a.hechos || a.enProceso || a.privados ? 'estado-curso' : ''}">${a.hechos || a.enProceso || a.privados ? 'En curso' : 'Sin empezar'}</span></div>
            <strong class="tarjeta-titulo">${esc(ot.linea)}</strong>
            <span class="gris">${ot.codigoLinea ? `Línea ${esc(ot.codigoLinea)} · ` : ''}Emitida ${fechaAR(ot.fechaEmision)}</span>
            <div class="fila-esp chico"><span>${a.hechos} de ${a.total} realizados${a.enProceso ? ` · ${a.enProceso} en proceso` : ''}${a.privados ? ` · ${a.privados} poda privada` : ''}</span><span class="gris">${a.pct}%</span></div>
            ${a.prioPendientes ? `<span class="marca-prio">${icono.bandera}${a.prioPendientes} prioritario${a.prioPendientes > 1 ? 's' : ''} sin terminar</span>` : ''}
            ${barraAvance(ot)}
            <div class="chips">${chipsJornadas(ot)}</div>
          </a>`;
        }).join('')}
      </main>
    </div>`);
  };
  pintar([], true);
  if (!p.cuadrilla && !esSup()) return;
  let llego = false;
  const recibir = ots => { llego = true; pintar(ots); };
  const un = esSup()
    ? db.escucharTodasLasOts(recibir, errorDeCarga)
    : db.escucharOtsDeCuadrilla(p.cuadrilla, recibir, errorDeCarga);
  S.subs.push(un);
  const t = setTimeout(() => {
    if (llego) return;
    const m = app.querySelector('main');
    if (m) m.insertAdjacentHTML('beforeend', `<div class="aviso aviso-ambar"><div><strong>Está tardando más de lo normal</strong><span>Si no carga, tocá Reintentar.</span></div><button class="btn btn-chico" data-accion="reiniciar">Reintentar</button></div>`);
  }, 10000);
  S.subs.push(() => clearTimeout(t));
}

function errorDeCarga(err) {
  console.error(err);
  const m = app.querySelector('main') || app;
  m.insertAdjacentHTML('afterbegin', `<div class="aviso aviso-rojo"><div><strong>No se pudieron cargar los datos</strong><span>${esc(err && err.message || err)}</span></div><button class="btn btn-chico" data-accion="reiniciar">Reintentar</button></div>`);
}

function vistaOt(id) {
  vistaCargando('Abriendo la OT…');
  const un = db.escucharOt(id, (ot, meta) => {
    if (!ot) { render(`<div class="centro"><h1>OT no encontrada</h1><a class="btn" href="#/">Volver</a></div>`); return; }
    S.ot = ot; S.otMeta = meta;
    if (!meta.pendiente && !meta.desdeCache) pend.limpiar(id);
    conservarScroll(pintarOt);
  }, err => {
    render(`<div class="centro"><h1>No se pudo abrir la OT</h1><p>${esc(err.message)}</p><a class="btn" href="#/">Volver</a></div>`);
  });
  S.subs.push(un);
}

function datosHoy(ot) {
  const hoy = hoyISO();
  const js = jornadasDeOT(ot.marcas, S.config.colores, hoy);
  return { hoy, js, jHoy: jornadaDeFecha(js, hoy) };
}

function pintarOt() {
  const ot = S.ot;
  const { hoy, jHoy } = datosHoy(ot);
  const jsReales = jornadasDeOT(ot.marcas, S.config.colores);
  const colorDe = Object.fromEntries(jsReales.map(j => [j.fecha, j.color]));
  const marcas = ot.marcas || {};
  const prio = ot.prioritarios || {};
  const cerrada = ot.estado === 'cerrada';
  const hechosHoy = Object.values(marcas).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'realizado').length;
  const procesoHoy = Object.values(marcas).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'proceso').length;
  const pendientes = pend.leer(ot.id).length;
  const av = avanceOT(ot);
  const f = S.filtro;
  const pasa = it => {
    const e = estadoMarca(marcas[it.rid]);
    const priv = !!privadoDe(ot, it.rid) && e !== 'realizado';
    return f === 'todos' || (f === 'prio' && prio[it.rid] && !priv) || (f === 'pend' && e === 'pendiente' && !priv) ||
      (f === 'proceso' && e === 'proceso' && !priv) || (f === 'hechos' && (e === 'realizado' || priv));
  };
  const grupos = agruparPorCategoria(ot.items).map(g => ({
    ...g,
    // dentro de cada categoría, los prioritarios primero
    items: g.items.filter(pasa).sort((x, y) => (prio[y.rid] ? 1 : 0) - (prio[x.rid] ? 1 : 0))
  })).filter(g => g.items.length);

  const filtros = [['todos', 'Todos'], ['prio', `Prioritarios${av.prioPendientes ? ' · ' + av.prioPendientes : ''}`], ['pend', 'Pendientes'], ['proceso', 'En proceso'], ['hechos', 'Realizados']];
  render(`
  <div class="pantalla">
    ${encabezado({ titulo: ot.linea, sub: `OT ${ot.nro}${ot.codigoLinea ? ' · ' + ot.codigoLinea : ''}`, volver: esSup() ? '#/sup/ots' : '#/' })}
    <div class="jornada-hoy">
      ${cerrada
        ? '<div class="aviso aviso-gris"><div><strong>OT cerrada</strong><span>Solo se puede consultar.</span></div></div>'
        : jHoy && !jHoy.excedida
          ? `<span class="cuadro grande" style="background:${esc(jHoy.color)}"></span><div><strong>Período ${jHoy.n} · ${esc(jHoy.texto)}</strong><span class="gris">Lo que marques hoy se tacha en este color${jHoy.fechas.length > 1 ? ' (sigue el período de los días anteriores)' : ''}</span></div>`
          : `<div class="aviso aviso-rojo"><div><strong>La OT ya completó sus ${MAX_JORNADAS} períodos de trabajo</strong><span>No entran más fechas en el formulario. Pedile al supervisor una OT nueva.</span></div></div>`}
    </div>
    ${esSup() ? avisoPrivados(ot) : ''}
    ${av.prioPendientes && !cerrada ? `<button class="aviso aviso-prio" data-accion="filtro" data-valor="prio">${icono.bandera}<div><strong>${av.prioPendientes} trabajo${av.prioPendientes > 1 ? 's' : ''} prioritario${av.prioPendientes > 1 ? 's' : ''} sin terminar</strong><span>Hacelos primero. Tocá para verlos.</span></div></button>` : ''}
    <div data-avisos>${avisoConexion()}</div>
    <nav class="filtros" aria-label="Filtro">
      ${filtros.map(([k, t]) => `<button class="pill ${f === k ? 'activo' : ''}" data-accion="filtro" data-valor="${k}" aria-pressed="${f === k}">${t}</button>`).join('')}
    </nav>
    <main class="scroll contenido">
      ${grupos.length ? '' : '<p class="nota">No hay trabajos en este filtro.</p>'}
      ${grupos.map(g => `
        <section class="grupo">
          <h2>${esc(g.nombre)} · ${g.items.length}</h2>
          <div class="grilla">
            ${g.items.map(it => {
              const m = marcas[it.rid];
              let e = estadoMarca(m);
              const pv = e !== 'realizado' ? privadoDe(ot, it.rid) : null;
              if (pv) e = 'privado';
              const color = pv ? '#7A8580' : m ? colorDe[m.fecha] : '';
              const esPrio = !!prio[it.rid] && !pv;
              const textoEstado = e === 'realizado' ? 'realizado el ' + fechaAR(m.fecha) : e === 'proceso' ? 'en proceso desde el ' + fechaAR(m.fecha)
                : e === 'privado' ? `poda hecha por ${pv.empresa || 'una empresa privada'}, certificada el ${fechaAR(pv.fecha)}` : 'pendiente';
              return `<button class="celda ${esPrio ? 'celda-prio' : ''} ${e === 'proceso' ? 'celda-proceso' : ''} ${pv ? 'celda-privada' : ''}" style="--fp:${pv ? '#EEF1F0' : fondoPrioridad(it.prio)};--c:${esc(color || 'transparent')}" data-accion="abrir" data-rid="${esc(it.rid)}"
                aria-label="${esc(textoPiquete(it.pq))}, ${esc(it.txt)}, ${esPrio ? 'prioritario, ' : ''}${textoEstado}">
                ${esPrio ? `<span class="marca-prio">${icono.bandera}Prioritario</span>` : ''}
                <strong>${esc(textoPiquete(it.pq))}</strong><span>${esc(it.txt)}</span>
                ${e === 'proceso' ? '<span class="marca-proceso">En proceso</span>' : ''}
                ${pv ? `<span class="marca-privada">Poda privada${pv.empresa ? ' · ' + esc(pv.empresa) : ''}</span>` : ''}
                ${e === 'realizado' || pv ? '<i class="tachado" aria-hidden="true"></i>' : ''}
                ${e === 'proceso' ? '<i class="tachado-medio" aria-hidden="true"></i>' : ''}
              </button>`;
            }).join('')}
          </div>
        </section>`).join('')}
    </main>
    <footer class="pie">
      <div class="pie-texto"><strong>${hechosHoy} realizado${hechosHoy === 1 ? '' : 's'} hoy${procesoHoy ? ` · ${procesoHoy} en proceso` : ''}</strong>
        <span class="${pendientes ? 'ambar' : 'verde'}">${pendientes ? `${pendientes} sin enviar · se envían al volver la señal` : (S.otMeta && S.otMeta.desdeCache && !navigator.onLine ? 'Sin señal · nada pendiente' : 'Todo enviado')}</span></div>
      <a class="btn btn-primario" href="#/ot/${esc(ot.id)}/cierre">Cerrar jornada</a>
    </footer>
    ${S.seleccion ? hojaDetalle(ot, S.seleccion, { hoy, jHoy, cerrada }) : ''}
  </div>`);
}

function hojaDetalle(ot, rid, { hoy, jHoy, cerrada }) {
  const it = (ot.items || []).find(x => x.rid === rid);
  if (!it) return '';
  const m = (ot.marcas || {})[rid];
  const e = estadoMarca(m);
  const pv = e !== 'realizado' ? privadoDe(ot, rid) : null;
  const esPrio = !!(ot.prioritarios || {})[rid] && !pv;
  const hayJornada = jHoy && !jHoy.excedida;
  const puedeRealizar = !cerrada && hayJornada && e !== 'realizado' && !pv;
  const puedeProceso = !cerrada && hayJornada && e === 'pendiente' && !pv;
  const puedeDeshacer = !cerrada && m && (m.fecha === hoy || esSup());
  const coord = String(it.coord || '').replace(/\s/g, '');

  if (S.modoProceso && puedeProceso) {
    return `
    <div class="velo" data-accion="cerrar-hoja">
      <div class="hoja" role="dialog" aria-modal="true" aria-label="Marcar en proceso" data-accion="nada">
        <div><span class="etiqueta">Marcar en proceso</span><strong class="hoja-pq">${esc(textoPiquete(it.pq))}</strong></div>
        <p class="gris">¿Por qué no se pudo terminar?</p>
        <div class="chips-motivo">${MOTIVOS_PROCESO.map(mo => `<button class="pill" data-accion="motivo" data-valor="${esc(mo)}">${esc(mo)}</button>`).join('')}</div>
        <label>Motivo<textarea rows="2" data-motivo placeholder="Ej.: falta grúa alta para la copa del álamo">${esc(S.motivo || '')}</textarea></label>
        <button class="btn btn-proceso btn-grande" data-accion="confirmar-proceso" data-rid="${esc(rid)}">Guardar como en proceso</button>
        <button class="btn btn-secundario" data-accion="cancelar-proceso">Volver</button>
      </div>
    </div>`;
  }

  return `
  <div class="velo" data-accion="cerrar-hoja">
    <div class="hoja" role="dialog" aria-modal="true" aria-label="Detalle del trabajo" data-accion="nada">
      <div class="fila-esp arriba">
        <div><span class="etiqueta">${esc(it.fila || categoriaOT(it.categoria))} · piquete</span><strong class="hoja-pq">${esc(textoPiquete(it.pq))}</strong></div>
        <span class="prio" style="background:${fondoPrioridad(it.prio)}">${esc(it.prio && it.prio !== 'N/A' ? it.prio : 'Sin color')}</span>
      </div>
      ${esPrio ? `<p class="marca-prio grande">${icono.bandera}Trabajo prioritario</p>` : ''}
      <p class="hoja-texto">${esc(it.txt)}</p>
      ${pv ? `<div class="aviso aviso-privado"><div><strong>Poda hecha por ${esc(pv.empresa || 'una empresa privada')}</strong><span>Certificada por EPEC el ${fechaAR(pv.fecha)}${pv.porNombre ? ' (' + esc(pv.porNombre) + ')' : ''}${pv.vano ? ' · vano ' + esc(pv.vano) : ''}. No hace falta que la cuadrilla la haga.</span></div></div>` : ''}
      ${e === 'proceso' ? `<div class="aviso aviso-proceso"><div><strong>En proceso desde el ${fechaAR(m.fecha)}</strong><span>${esc(m.motivo || '')}${m.nombre ? ' · ' + esc(m.nombre) : ''}</span></div></div>` : ''}
      ${e === 'realizado' ? `<p class="${m.fecha === hoy ? 'verde' : 'gris'} negrita">Realizado el ${fechaAR(m.fecha)}${m.nombre ? ' · ' + esc(m.nombre) : ''}</p>${m.proceso ? `<p class="gris chico">Estuvo en proceso el ${fechaAR(m.proceso.fecha)}: ${esc(m.proceso.motivo || '')}</p>` : ''}` : ''}
      ${puedeRealizar ? `<button class="btn btn-primario btn-grande" data-accion="marcar" data-rid="${esc(rid)}"><span class="cuadro" style="background:${esc(jHoy.color)}"></span>${e === 'proceso' ? 'Terminado hoy' : 'Marcar realizado hoy'}</button>` : ''}
      ${puedeProceso ? `<button class="btn btn-proceso btn-grande" data-accion="proceso" data-rid="${esc(rid)}">Quedó en proceso (a medias)</button>` : ''}
      ${puedeDeshacer ? `<button class="btn btn-peligro btn-grande" data-accion="desmarcar" data-rid="${esc(rid)}">${m.fecha === hoy ? 'Deshacer' : 'Quitar marca (supervisor)'}</button>` : ''}
      ${m && !puedeDeshacer && !cerrada && e === 'realizado' ? '<p class="gris">Es de una jornada anterior. Solo el supervisor puede corregirlo.</p>' : ''}
      ${esSup() && !cerrada && !pv ? `<button class="btn btn-secundario" data-accion="prioritario" data-rid="${esc(rid)}" data-valor="${esPrio ? '0' : '1'}">${icono.bandera}${esPrio ? 'Quitar prioridad' : 'Marcar como prioritario'}</button>` : ''}
      ${coord ? `<a class="btn btn-secundario" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coord)}" target="_blank" rel="noopener">Ver ubicación del piquete</a>` : ''}
      <button class="btn btn-secundario" data-accion="cerrar-hoja">Cerrar</button>
    </div>
  </div>`;
}

function vistaCierre(id) {
  vistaCargando();
  const un = db.escucharOt(id, (ot, meta) => {
    if (!ot) return navegar('#/');
    S.ot = ot; S.otMeta = meta;
    if (!meta.pendiente && !meta.desdeCache) pend.limpiar(id);
    if (app.querySelector('[data-vista="cierre"]')) actualizarCierre();
    else pintarCierre();
  }, err => errorDeCarga(err));
  S.subs.push(un);
}

function zonaListaCierre(ot, hoy) {
  const marcas = ot.marcas || {};
  const deHoy = (ot.items || []).filter(it => marcas[it.rid] && marcas[it.rid].fecha === hoy);
  return `<ul class="lista">${deHoy.map(it => {
    const m = marcas[it.rid];
    return estadoMarca(m) === 'proceso'
      ? `<li class="li-proceso"><strong>${esc(textoPiquete(it.pq))}</strong><span><b>En proceso:</b> ${esc(m.motivo || '')}</span></li>`
      : `<li><strong>${esc(textoPiquete(it.pq))}</strong><span class="gris">${esc(it.txt)}</span></li>`;
  }).join('') || '<li class="gris">Todavía no marcaste trabajos hoy.</li>'}</ul>`;
}

function zonaEnvioCierre(ot) {
  const pendientes = pend.leer(ot.id).length;
  return pendientes
    ? `<div class="aviso aviso-ambar" role="status">${icono.sinSenal}<div><strong>${pendientes} cambio${pendientes > 1 ? 's' : ''} todavía sin enviar</strong><span>Están guardados en el teléfono. Mantené la app abierta en un lugar con señal y se envían solos.</span></div></div>`
    : `<div class="aviso aviso-verde" role="status">${icono.ok}<div><strong>Todo enviado</strong><span>La OT está actualizada para el supervisor.</span></div></div>`;
}

function actualizarCierre() {
  const ot = S.ot; const hoy = hoyISO();
  const l = app.querySelector('[data-zona="lista"]'); if (l) l.innerHTML = zonaListaCierre(ot, hoy);
  const e = app.querySelector('[data-zona="envio"]'); if (e) e.innerHTML = zonaEnvioCierre(ot);
}

function pintarCierre() {
  const ot = S.ot;
  const { hoy, jHoy } = datosHoy(ot);
  const nHoy = Object.values(ot.marcas || {}).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'realizado').length;
  render(`
  <div class="pantalla" data-vista="cierre">
    ${encabezado({ titulo: 'Cierre de jornada', sub: `OT ${ot.nro}`, volver: `#/ot/${esc(ot.id)}` })}
    <main class="scroll contenido">
      <section class="tarjeta">
        <div class="fila"><span class="cuadro grande" style="background:${esc(jHoy ? jHoy.color : '#999')}"></span>
          <div><strong class="tarjeta-titulo">Jornada del ${fechaAR(hoy)} · período ${jHoy ? jHoy.n : '-'}</strong><span class="gris">${nHoy} trabajo${nHoy === 1 ? '' : 's'} realizado${nHoy === 1 ? '' : 's'} hoy</span></div></div>
        <div data-zona="lista">${zonaListaCierre(ot, hoy)}</div>
        <label>Observaciones de la jornada (opcional)
          <textarea name="obs" rows="3" data-escribir="obs" placeholder="Ej.: 220RT-224 sin acceso por camino anegado">${esc((ot.obsJornadas || {})[hoy] || '')}</textarea>
        </label>
        <span class="nota" data-zona="obs-estado"></span>
      </section>
      <div data-zona="envio">${zonaEnvioCierre(ot)}</div>
      ${esSup() ? `<button class="btn btn-secundario btn-grande" data-accion="pdf" data-id="${esc(ot.id)}">Descargar PDF de la OT</button>` : ''}
      <a class="btn btn-primario btn-grande" href="#/">Terminar</a>
    </main>
  </div>`);
}

// ---------------- Vistas: supervisor ----------------

function vistaSupervisor(seccion, id = '') {
  asegurarRemitos();
  // Entrada por defecto (OT emitidas) sin permiso: se va a la primera sección que sí tenga
  if (seccion === 'ots' && !puede('ots') && primeraSeccion() !== 'sin-acceso') return navegar('#/sup/' + primeraSeccion());
  // Menú agrupado: Cuadrillas y Configuración se despliegan; el resto queda suelto
  const grupos = [
    { id: 'recordatorios', solo: ['recordatorios', `Recordatorios${globoRec()}`], items: [] },
    { id: 'cuadrillas', titulo: 'Cuadrillas', items: [
      ...(puede('ots') ? [['ots', 'OT emitidas']] : []), ...(puede('emitir') ? [['emitir', 'Emitir OT']] : []),
      ...(S.config.tachadoPodaPrivada && puede('privada') ? [['privada', `Poda privada${S.nRevisar ? ' · ' + S.nRevisar : ''}`]] : []),
      ...(puede('mis') ? [['#/mis', 'Vista cuadrilla']] : [])] },
    { id: 'planillas', titulo: 'Planillas', items: [
      ...planillasVisibles().map(p => [p.url, `${esc(p.nombre || 'Planilla')} ↗`]),
      ...(puede('planillasAdmin') ? [['planillas', S.config.planillas && S.config.planillas.length ? 'Administrar planillas' : '+ Agregar planillas']] : [])] },
    { id: 'reclamos', titulo: 'Reclamos', items: [
      ...(puede('mapa') ? [['mapa', 'Mapa de reclamos']] : []),
      ...(puede('peligrosa') || puede('avance') ? [{ sub: 'poda', titulo: 'Poda peligrosa', items: [
        ...(puede('peligrosa') ? [['peligrosa', 'Vanos peligrosos']] : []),
        ...(puede('avance') ? [['avance', 'Porcentaje de avance']] : [])] }] : []),
      ...(puede('termo') ? [['termo', 'Puntos calientes']] : [])] },
    ...(puede('vehiculos') ? [{ id: 'vehiculos', solo: ['vehiculos', 'Vehículos'], items: [] }] : []),
    { id: 'herramientas', titulo: 'Herramientas y pañol', items: [
      ...(puede('inventario') ? [['inv', 'Inventario'], ['cargo', 'A cargo de…'], ['afuera', 'Afuera y a reparar']] : []),
      ...(puede('pertigas') ? [['pertigas', 'Pértigas']] : []), ...(puede('panol') ? [['panol', 'Pañol']] : []),
      ...(puede('remitos') ? [['remito', 'Emitir remito'], ['remitosp', `Remitos${globoRem()}`]] : []),
      ...(puede('remitosHist') ? [['remitos', 'Remitos históricos']] : [])] },
    { id: 'config', titulo: 'Configuración', items: [
      ...(puede('usuarios') ? [['usuarios', 'Usuarios']] : []), ...(puede('colores') ? [['colores', 'Colores']] : []),
      ...(puede('opciones') ? [['opciones', 'Opciones']] : []),
      ...(ES_PRUEBA && esDueno() ? [['demo', 'Datos de demostración']] : [])] }
  ].filter(g => g.solo || g.items.length);
  const enlace = it => it.sub
    ? `<details class="menu-sub" ${it.items.some(([k]) => k === seccion) ? 'open' : ''}><summary>${it.titulo}</summary><div class="menu-items">${it.items.map(enlace).join('')}</div></details>`
    : enlaceSimple(it);
  const enlaceSimple = ([k, t]) => /^https?:/i.test(k)
    ? `<a href="${esc(k)}" target="_blank" rel="noopener">${t}</a>`
    : k.startsWith('#')
    ? `<a href="${k}">${t}</a>`
    : `<a href="#/sup/${k}" ${k === seccion ? 'aria-current="page"' : ''}>${t}</a>`;
  const abierto = g => (seccion === 'g-' + g.id && !matchMedia('(max-width: 760px)').matches) || g.items.some(it => it.sub ? it.items.some(([k]) => k === seccion) : it[0] === seccion); // se abre solo el grupo de la sección actual
  render(`
  <div class="panel">
    <nav class="panel-nav" aria-label="Secciones">
      <div class="panel-marca"><span class="marca-chica">EPEC · RAT</span><strong>${TITULO_APP}</strong><span class="firma-nav">${FIRMA}</span></div>
      ${grupos.map(g => g.solo ? enlaceSimple(g.solo) : `
        <details class="menu-grupo" data-grupo="${g.id}" ${abierto(g) ? 'open' : ''}>
          <summary>${g.titulo}${g.id === 'herramientas' && puede('remitos') ? globoRem() : ''}</summary>
          <div class="menu-items">${g.items.map(enlace).join('')}</div>
        </details>`).join('')}
      ${puede('appPoda') ? `<a href="${URL_APP_PODA}" target="_blank" rel="noopener">App de poda ↗</a>` : ''}
      ${puede('licencias') ? `<a href="${URL_TABLERO_LICENCIAS}" target="_blank" rel="noopener">Tablero de licencias ↗</a>` : ''}
      <button class="panel-tema" data-accion="tema" aria-label="${temaActual() === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}">${contenidoBotonTema(false)}</button>
      <button class="panel-salir" data-accion="salir">${icono.salir} Salir</button>
    </nav>
    <main class="panel-main" id="panel-main"><p class="nota">Cargando…</p></main>
  </div>`);
  // Tocar un grupo del menú abre su pantalla con todas sus opciones en tarjetas
  document.querySelectorAll('.menu-grupo > summary').forEach(sm => sm.addEventListener('click', e => {
    const gid = sm.parentElement.dataset.grupo;
    if (seccion === 'g-' + gid) return; // ya estás en esa pantalla: solo abre/cierra el menú
    e.preventDefault(); navegar('#/sup/g-' + gid);
  }));
  if (seccion.startsWith('g-')) {
    const g = grupos.find(x => 'g-' + x.id === seccion && !x.solo);
    return g ? supGrupo(g) : navegar('#/sup/' + primeraSeccion());
  }
  if (seccion === 'sin-acceso' || !puede(permisoDeSeccion(seccion))) {
    return panelMain(`<div class="vacio"><strong>Sin acceso</strong><span>${seccion === 'sin-acceso'
      ? 'Tu usuario todavía no tiene ninguna sección del panel habilitada.'
      : 'Tu usuario no tiene acceso a esta sección.'} Pedile al administrador que lo revise.</span></div>`);
  }
  if (seccion === 'recordatorios') return supRecordatorios();
  if (seccion === 'inv') return supInventario(id);
  if (seccion === 'cargo') return supCargo(id);
  if (seccion === 'afuera') return supAfuera();
  if (seccion === 'pertigas') return supPertigas();
  if (seccion === 'panol') return supPanol();
  if (seccion === 'remitos') return supRemitosHist();
  if (seccion === 'remito') return supRemitoNuevo();
  if (seccion === 'remitosp') return supRemitos(id);
  if (seccion === 'emitir') return supEmitir();
  if (seccion === 'usuarios') return supUsuarios();
  if (seccion === 'colores') return supColores();
  if (seccion === 'privada') return S.config.tachadoPodaPrivada ? supPrivada() : supOpciones();
  if (seccion === 'opciones') return supOpciones();
  if (seccion === 'demo') return ES_PRUEBA && esDueno() ? supDemo() : navegar('#/sup/' + primeraSeccion());
  if (seccion === 'peligrosa') return supPeligrosa();
  if (seccion === 'mapa') return supMapa();
  if (seccion === 'termo') return supTermo(id);
  if (seccion === 'vehiculos') return supVehiculos(id);
  if (seccion === 'avance') return supAvance();
  if (seccion === 'planillas') return supPlanillas();
  return supOts();
}

// Pantalla de un grupo del menú: sus opciones como tarjetas grandes
const DESC_SECCION = {
  ots: 'Las OT emitidas, su avance y lo que tacharon las cuadrillas.',
  emitir: 'Armar una OT nueva a partir de los reclamos pendientes.',
  privada: 'Reclamos de poda que pueden coincidir con un vano certificado.',
  '#/mis': 'Ver el portal como lo ve una cuadrilla en el celular.',
  planillas: 'Agregar, ordenar y dar permisos a los links de planillas.',
  mapa: 'Todos los reclamos en el mapa, con filtros por línea y estado.',
  peligrosa: 'Vanos con poda peligrosa por línea.',
  avance: 'Porcentaje de avance de la poda por línea.',
  termo: 'Puntos calientes de las termografías y su estado.',
  inv: 'Todas las herramientas, con su ficha, estado e historial.',
  cargo: 'Qué herramientas tiene cada persona, depósito o taller.',
  afuera: 'Herramientas fuera de RAT y las que esperan reparación.',
  pertigas: 'Vencimiento de los ensayos de las pértigas.',
  panol: 'Stock de insumos y herrajes, y los últimos movimientos.',
  remitos: 'Los remitos viejos de la planilla, con buscador.',
  remito: 'Remito nuevo: herramientas, pañol o lo que sea, con su PDF.',
  remitosp: 'Los remitos emitidos desde el portal: sin firmar, firmados y anulados.',
  usuarios: 'Altas, roles y permisos de cada usuario.',
  colores: 'Colores de los estados en las OT y el mapa.',
  opciones: 'Ajustes generales del portal.',
  demo: 'Cargar o vaciar los datos ficticios de la base de prueba.'
};
function supGrupo(g) {
  const tarjeta = ([k, t], etiqueta = '') => {
    const externo = /^https?:/i.test(k);
    const href = externo || k.startsWith('#') ? k : '#/sup/' + k;
    const desc = externo ? 'Abre la planilla en otra pestaña.' : (DESC_SECCION[k] || '');
    return `<a class="hub-tarjeta" href="${esc(href)}" ${externo ? 'target="_blank" rel="noopener"' : ''}>
      ${etiqueta ? `<span class="etiqueta">${esc(etiqueta)}</span>` : ''}
      <strong>${externo ? t.replace(/\s*↗$/, "") : t}</strong>${desc ? `<span class="gris">${desc}</span>` : ''}
      <span class="hub-flecha" aria-hidden="true">${externo ? '↗' : '→'}</span></a>`;
  };
  panelMain(`
    <div class="panel-cab"><div><h1>${esc(g.titulo)}</h1><p class="gris">Elegí una opción.</p></div></div>
    <div class="hub-grilla">${g.items.map(it => it.sub ? it.items.map(x => tarjeta(x, it.titulo)).join('') : tarjeta(it)).join('')}</div>`);
}

// Reclamos de poda que pueden coincidir con un vano certificado, pero no con seguridad
function supPrivada() {
  const pintar = lista => {
    S.revisar = lista;
    panelMain(`
      <div class="panel-cab"><div><h1>Poda privada · Para revisar</h1>
        <p class="gris">Reclamos de poda que pueden corresponder a un vano que ya certificó un inspector. Si es el mismo trabajo, elegí el vano: el reclamo se cierra como "${esc(ESTADO_PRIVADO_UI)}" y se tacha en negro en la OT.</p></div></div>
      ${lista.length ? '' : '<div class="vacio"><strong>No hay nada para revisar</strong><span>Los reclamos que coinciden con seguridad con un vano certificado se tachan solos.</span></div>'}
      ${lista.map(r => `
        <section class="tarjeta revisar">
          <div class="fila-esp arriba"><div><span class="etiqueta">${esc(r.lineaReclamo)}</span><strong class="tarjeta-titulo">Piquete ${esc(textoPiquete(r.piquete))}</strong></div>
            ${r.otNro ? `<span class="etiqueta-ot">En OT ${esc(r.otNro)}</span>` : ''}</div>
          ${r.observacion ? `<p class="hoja-texto chico">${esc(r.observacion)}</p>` : ''}
          <p class="gris chico">Relevado el ${esc(r.fechaReclamo)} · ${esc(r.motivo)}</p>
          <div class="candidatos">
            ${(r.candidatos || []).map((c, i) => `<button class="btn btn-secundario" data-accion="confirmar-privado" data-rid="${esc(r.id)}" data-i="${i}">
              Es el vano <b>${esc(c.vano)}</b> · certificado ${fechaAR(c.fecha)}${c.empresa ? ' · ' + esc(c.empresa) : ''}</button>`).join('')}
          </div>
          <button class="btn btn-chico btn-peligro" data-accion="descartar-privado" data-rid="${esc(r.id)}">No corresponde (lo hace la cuadrilla)</button>
        </section>`).join('')}`);
  };
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharRevisar(pintar, err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}
const ESTADO_PRIVADO_UI = 'Realizado (privado)';

// Porcentaje de avance de la certificación de poda, línea por línea (de la app de poda)
function supAvance() {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPodaTramos(pintarAvance, err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

function pintarAvance(tramos) {
  if (!document.getElementById('panel-main')) return;
  const orden = S.avanceOrden || 'pct';
  {
    S.avanceTramos = tramos;
    const q = (S.avanceBuscar || '').toLowerCase();
    let lista = avancePorLinea(tramos);
    const tot = lista.reduce((a, l) => ({ total: a.total + l.total, cert: a.cert + l.cert }), { total: 0, cert: 0 });
    const pctTot = tot.total ? Math.round(tot.cert / tot.total * 100) : 0;
    if (q) lista = lista.filter(l => (l.linea + ' ' + l.zonas.join(' ')).toLowerCase().includes(q));
    lista.sort(orden === 'nombre' ? (a, b) => a.linea.localeCompare(b.linea, 'es')
      : orden === 'zona' ? (a, b) => (a.zonas[0] || '').localeCompare(b.zonas[0] || '', 'es') || a.linea.localeCompare(b.linea, 'es')
      : (a, b) => a.pct - b.pct || b.total - a.total);
    // solo lo certificado; el resto de la barra queda gris
    const barra = l => `<div class="av-barra" role="img" aria-label="${l.pct}% certificado"><span style="width:${l.cert / l.total * 100}%;background:#1D4ED8"></span></div>`;
    panelMain(`
      <div class="panel-cab"><div><h1>Porcentaje de avance</h1>
        <p class="gris">Vanos certificados sobre el total de vanos de poda de cada línea, según la app de poda. Se actualiza en vivo.</p></div></div>
      <section class="tarjeta av-total">
        <div class="fila-esp"><strong>Total · ${tot.cert} de ${tot.total} vanos certificados</strong><span class="av-pct">${pctTot}%</span></div>
        <div class="av-barra"><span style="width:${pctTot}%;background:#1D4ED8"></span></div>
      </section>
      <div class="av-controles">
        <input type="search" data-avance-buscar placeholder="Buscar línea o zona" value="${esc(S.avanceBuscar || '')}">
        <label>Ordenar por <select data-avance-orden>
          <option value="pct" ${orden === 'pct' ? 'selected' : ''}>Menor avance primero</option>
          <option value="nombre" ${orden === 'nombre' ? 'selected' : ''}>Nombre de la línea</option>
          <option value="zona" ${orden === 'zona' ? 'selected' : ''}>Zona</option>
        </select></label>
      </div>
      ${lista.length ? `<div class="tabla-caja"><table class="tabla av-tabla">
        <thead><tr><th>Línea</th><th>Zona</th><th>Tramos</th><th class="num">Certificados</th><th class="av-col-barra">Avance</th><th class="num">%</th></tr></thead>
        <tbody>${lista.map(l => `<tr>
          <td class="negrita">${esc(l.linea)}</td>
          <td>${esc(l.zonas.join(', '))}</td>
          <td class="chico">${esc(l.tramos.join(', '))}</td>
          <td class="num">${l.cert} / ${l.total}</td>
          <td class="av-col-barra">${barra(l)}${l.ultima ? `<span class="chico gris">Último cambio ${fechaAR(l.ultima)}</span>` : ''}</td>
          <td class="num av-pct ${l.pct === 100 ? 'av-completa' : ''}">${l.pct}%</td>
        </tr>`).join('')}</tbody></table></div>`
      : `<div class="vacio"><strong>${q ? 'Ninguna línea coincide con la búsqueda' : 'No hay vanos de poda cargados'}</strong></div>`}`);
  }
}

// ================= Portal: puntos calientes, vehículos y mapa de reclamos =================

const fechaActualizado = d => {
  const t = d && d.actualizado && (d.actualizado.toDate ? d.actualizado.toDate() : new Date(d.actualizado));
  return t && !isNaN(t) ? t.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
};
const linkHoja = (planilla, gid) => planilla ? `https://docs.google.com/spreadsheets/d/${planilla}/edit${gid != null ? '#gid=' + gid : ''}` : '';
const chip = (txt, color, fondo) => `<span class="chip-portal" style="--c:${color};--f:${fondo}">${esc(txt)}</span>`;
const sinDatosPortal = (que) => `<div class="vacio"><strong>Todavía no hay datos de ${que}</strong><span>Los trae el Apps Script de la planilla APP_Poda (PortalDatos.gs) cada 3 horas. Si recién lo instalaste, ejecutá portalActivar() una vez.</span></div>`;

// ---------------- Puntos calientes (termografía) ----------------

function supTermo(id) {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPortal('termografia', d => { S.termo = d; id ? fichaTermo(id) : pintarTermo(); },
    err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

function pintarTermo() {
  if (!document.getElementById('panel-main')) return;
  const d = S.termo;
  if (!d) return panelMain(sinDatosPortal('termografía'));
  const f = S.termoFiltro || (S.termoFiltro = { q: '', pri: '', tipo: '', resp: '', orden: 'prioridad' });
  const todos = pendientesTermo(d);
  const cuenta = k => todos.filter(x => (x.p.p || '') === k).length;
  const resps = [...new Set(d.activos.map(a => a.resp).filter(Boolean))].sort();
  let lista = todos.filter(x => (!f.pri || (x.p.p || '') === f.pri) && (!f.tipo || x.a.tipo === f.tipo) && (!f.resp || x.a.resp === f.resp)
    && (!f.q || (x.a.nombre + ' ' + x.p.r + ' ' + x.p.a).toLowerCase().includes(f.q.toLowerCase())));
  const ord = { prioridad: (a, b) => PRIORIDAD_TERMO[b.p.p || ''].orden - PRIORIDAD_TERMO[a.p.p || ''].orden || (b.dias ?? -1) - (a.dias ?? -1),
    antiguo: (a, b) => (b.dias ?? -1) - (a.dias ?? -1), dt: (a, b) => (b.p.dt ?? -99) - (a.p.dt ?? -99),
    nombre: (a, b) => a.a.nombre.localeCompare(b.a.nombre, 'es') };
  lista.sort(ord[f.orden] || ord.prioridad);
  const tarjeta = (k) => { const pr = PRIORIDAD_TERMO[k]; return `<button class="kpi-portal ${f.pri === k ? 'activo' : ''}" data-accion="termo-pri" data-valor="${k}" style="--c:${pr.color};--f:${pr.fondo}"><span>${pr.nombre}</span><strong>${cuenta(k)}</strong></button>`; };
  panelMain(`
    <div class="panel-cab"><div><h1>Puntos calientes</h1>
      <p class="gris">Reclamos de termografía pendientes en líneas y E.T., según la planilla RAT - Termografía.${fechaActualizado(d) ? '<br><span class="chico">Actualizado ' + fechaActualizado(d) + '</span>' : ''}</p></div></div>
    <div class="kpis-portal">${['inmediato', 'programado', 'preventivo'].map(tarjeta).join('')}${cuenta('') ? tarjeta('') : ''}</div>
    <div class="av-controles">
      <input type="search" data-filtro-termo="q" placeholder="Buscar línea, E.T. o reclamo" value="${esc(f.q)}">
      <select data-filtro-termo="tipo"><option value="">Líneas y E.T.</option><option value="linea" ${f.tipo === 'linea' ? 'selected' : ''}>Solo líneas</option><option value="et" ${f.tipo === 'et' ? 'selected' : ''}>Solo E.T.</option></select>
      <select data-filtro-termo="resp"><option value="">Todas las zonas</option>${resps.map(r => `<option ${f.resp === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <select data-filtro-termo="orden">
        <option value="prioridad" ${f.orden === 'prioridad' ? 'selected' : ''}>Más urgentes primero</option>
        <option value="antiguo" ${f.orden === 'antiguo' ? 'selected' : ''}>Más antiguos primero</option>
        <option value="dt" ${f.orden === 'dt' ? 'selected' : ''}>Mayor ΔT primero</option>
        <option value="nombre" ${f.orden === 'nombre' ? 'selected' : ''}>Por nombre</option>
      </select>
    </div>
    ${lista.length ? `<div class="lista-portal">${lista.map(({ a, p, dias }) => {
      const pr = PRIORIDAD_TERMO[p.p || ''];
      return `<a class="fila-portal" href="#/sup/termo/${esc(a.id)}">
        ${chip(pr.corto, pr.color, pr.fondo)}
        <div class="fila-portal-txt"><strong>${esc(a.nombre)}</strong>
          <span>${a.tipo === 'linea' && p.a ? 'Apoyo/vano ' + esc(p.a) + ' · ' : ''}${esc(p.r)}</span>
          <span class="chico gris">${[a.resp, p.inf].filter(Boolean).map(esc).join(' · ')}</span></div>
        <div class="fila-portal-num"><strong>${p.dt != null ? 'ΔT ' + String(p.dt).replace('.', ',') + '°' : ''}</strong>
          <span class="chico ${dias != null && dias > 180 ? 'texto-rojo' : 'gris'}">${p.f ? fechaAR(p.f) : 's/fecha'}<br>${textoAntiguedad(dias)}</span></div>
      </a>`; }).join('')}</div>`
    : `<div class="vacio"><strong>${todos.length ? 'Ningún punto caliente coincide con los filtros' : 'No hay puntos calientes pendientes'}</strong></div>`}`);
}

async function fichaTermo(id) {
  if (!document.getElementById('panel-main')) return;
  const d = S.termo;
  const a = d && d.activos.find(x => x.id === id);
  if (S.termoHist && S.termoHist.id === id) return pintarFichaTermo(a, S.termoHist.datos);
  panelMain('<p class="nota">Cargando el historial…</p>');
  try {
    const h = await db.leerHistorial('termo_hist', id);
    S.termoHist = { id, datos: h };
    pintarFichaTermo(a, h);
  } catch (err) { panelMain(`<p class="error">${esc(err.message)}</p>`); }
}

function pintarFichaTermo(a, h) {
  if (!a && !h) return panelMain('<div class="vacio"><strong>No se encontró esa línea o E.T.</strong></div>');
  const nombre = (a && a.nombre) || h.nombre;
  const filas = ((h && h.filas) || []).slice().reverse();
  const pend = filas.filter(x => x.pend);
  const viejo = pend.map(x => diasDesde(x.f)).filter(x => x != null).sort((x, y) => y - x)[0];
  const ult = a && a.ultima;
  panelMain(`
    <a class="volver-portal" href="#/sup/termo">‹ Puntos calientes</a>
    <div class="panel-cab"><div><span class="etiqueta">${(a ? a.tipo : h.tipo) === 'et' ? 'Estación transformadora' : 'Línea'}</span><h1>${esc(nombre)}</h1>
      ${a && (a.mat || a.km || a.resp) ? `<p class="gris">${[a.mat && 'Material ' + a.mat, a.km && a.km + ' km', a.resp && 'Zona ' + a.resp].filter(Boolean).map(esc).join(' · ')}</p>` : ''}</div>
      ${d0(S.termo) ? `<a class="btn btn-secundario" href="${linkHoja(S.termo.planilla, a ? a.gid : h.gid)}" target="_blank" rel="noopener">Abrir hoja en la planilla ↗</a>` : ''}</div>
    <div class="kpis-portal">
      <div class="kpi-portal kpi-fijo"><span>Última inspección</span><strong>${ult ? fechaAR(ult) : 's/fecha'}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Pendientes</span><strong>${pend.length}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Pendiente más antiguo</span><strong class="${viejo > 180 ? 'texto-rojo' : ''}">${viejo != null ? textoAntiguedad(viejo).replace('hace ', '') : '—'}</strong></div>
    </div>
    <section class="tarjeta"><h2 class="sub-portal">Historial de relevamientos</h2>
      ${filas.length ? `<ol class="linea-tiempo">${filas.map(x => {
        const pr = PRIORIDAD_TERMO[x.p || ''];
        const estado = x.sn ? '' : x.pend ? chip(pr.corto + ' · pendiente', pr.color, pr.fondo) : chip((x.e || 'Resuelto') + (x.fr ? ' ' + (/^\d{4}-/.test(x.fr) ? fechaAR(x.fr) : x.fr) : ''), '#1E7B4F', '#E3F3EA');
        return `<li class="${x.sn ? 'lt-sn' : ''}"><div class="lt-cab"><strong>${x.f && /^\d{4}-/.test(x.f) ? fechaAR(x.f) : esc(x.f || 's/fecha')}</strong>${estado}</div>
          <div>${x.sn ? 'Sin novedad' : `${x.a ? 'Apoyo/vano ' + esc(x.a) + ' · ' : ''}${esc(x.r)}${x.tr != null && x.tp != null ? ` · ${String(x.tr).replace('.', ',')}° / ${String(x.tp).replace('.', ',')}° (ΔT ${String(x.dt).replace('.', ',')}°)` : ''}`}</div>
          ${x.inf ? `<div class="chico gris">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.inf)} ↗</a>` : esc(x.inf)}</div>` : ''}</li>`; }).join('')}</ol>`
      : '<p class="nota">Sin relevamientos cargados.</p>'}
    </section>`);
}
const d0 = x => !!(x && x.planilla);

// ---------------- Vehículos ----------------

function supVehiculos(id) {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPortal('vehiculos', d => { S.veh = d; id ? fichaVehiculo(id) : pintarVehiculos(); },
    err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

function pintarVehiculos() {
  if (!document.getElementById('panel-main')) return;
  const d = S.veh;
  if (!d) return panelMain(sinDatosPortal('vehículos'));
  const f = S.vehFiltro || (S.vehFiltro = { q: '', cat: '', tipo: '', grupo: '', rto: '', bajas: false });
  const flota = d.flota.map(v => ({ ...v, r: estadoItv(v) }));
  const activos = flota.filter(v => v.cat !== 'baja');
  const cuenta = c => flota.filter(v => v.cat === c).length;
  const tipos = [...new Set(flota.map(v => v.tipo).filter(Boolean))].sort();
  const grupos = [...new Set(flota.map(v => v.grupo).filter(Boolean))];
  const rtoMal = activos.filter(v => v.r.cat === 'vencida' || v.r.cat === 'no_apto').length;
  const rtoPronto = activos.filter(v => v.r.cat === 'por_vencer').length;
  let lista = flota.filter(v => (f.bajas || f.cat === 'baja' || v.cat !== 'baja') && (!f.cat || v.cat === f.cat) && (!f.tipo || v.tipo === f.tipo)
    && (!f.grupo || v.grupo === f.grupo)
    && (!f.rto || (f.rto === 'mal' ? (v.r.cat === 'vencida' || v.r.cat === 'no_apto') : v.r.cat === f.rto))
    && (!f.q || [v.interno, v.patente, v.modelo, v.asignada, v.ubicacion].join(' ').toLowerCase().includes(f.q.toLowerCase())));
  const kpi = (clave, valor, nombre, color, fondo, accion = 'veh-cat') => `<button class="kpi-portal ${(accion === 'veh-cat' ? f.cat : f.rto) === clave ? 'activo' : ''}" data-accion="${accion}" data-valor="${clave}" style="--c:${color};--f:${fondo}"><span>${nombre}</span><strong>${valor}</strong></button>`;
  const C = CATEGORIA_VEHICULO;
  panelMain(`
    <div class="panel-cab"><div><h1>Vehículos</h1>
      <p class="gris">Estado de la flota según la planilla LISTADO DE VEHÍCULO RAT NUEVO.${fechaActualizado(d) ? '<br><span class="chico">Actualizado ' + fechaActualizado(d) + '</span>' : ''}</p></div>
      <a class="btn btn-secundario" href="${linkHoja(d.planilla)}" target="_blank" rel="noopener">Abrir planilla ↗</a></div>
    <div class="kpis-portal">
      ${kpi('operativo', cuenta('operativo'), C.operativo.nombre, C.operativo.color, C.operativo.fondo)}
      ${kpi('no_operativo', cuenta('no_operativo'), C.no_operativo.nombre, C.no_operativo.color, C.no_operativo.fondo)}
      ${kpi('turno', cuenta('turno'), C.turno.nombre, C.turno.color, C.turno.fondo)}
      ${kpi('mal', rtoMal, 'ITV vencida o no apto', '#C62828', '#FDECEC', 'veh-rto')}
      ${kpi('por_vencer', rtoPronto, 'ITV vence en 30 días', '#B45309', '#FFF3DC', 'veh-rto')}
    </div>
    <div class="av-controles">
      <input type="search" data-filtro-veh="q" placeholder="Buscar interno, patente, modelo o asignado" value="${esc(f.q)}">
      <select data-filtro-veh="tipo"><option value="">Todos los tipos</option>${tipos.map(t => `<option ${f.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select data-filtro-veh="grupo"><option value="">Todos los sectores</option>${grupos.map(t => `<option ${f.grupo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <label class="casilla-chica"><input type="checkbox" data-filtro-veh="bajas" ${f.bajas ? 'checked' : ''}> Mostrar bajas (${cuenta('baja')})</label>
    </div>
    ${lista.length ? `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Interno</th><th>Vehículo</th><th>Asignado / ubicación</th><th>Estado</th><th>ITV</th><th>Última intervención</th></tr></thead>
      <tbody>${lista.map(v => { const c = C[v.cat] || C.sin_dato; return `<tr class="fila-click" data-accion="veh-abrir" data-id="${esc(v.id)}">
        <td class="negrita mono">${esc(v.interno)}<br><span class="chico gris">${esc(v.patente)}</span></td>
        <td>${esc(v.tipo)}<br><span class="chico gris">${esc([v.modelo, v.anio].filter(Boolean).join(' · '))}${v.equipo ? ' · ' + esc(v.equipo) : ''}</span></td>
        <td>${esc(v.asignada || '—')}<br><span class="chico gris">${esc(v.ubicacion)}</span></td>
        <td>${chip(v.estado || c.nombre, c.color, c.fondo)}</td>
        <td>${chip(v.r.texto, v.r.color, v.r.fondo)}${v.r.vto ? `<br><span class="chico gris">${fechaAR(v.r.vto)}</span>` : ''}</td>
        <td class="chico">${v.ultimaInterv ? esc(v.ultimaInterv.motivo) + '<br><span class="gris">' + (/^\d{4}-/.test(v.ultimaInterv.es) ? 'Entregado ' + fechaAR(v.ultimaInterv.es) : /^\d{4}-/.test(v.ultimaInterv.fs) ? 'Fuera de servicio desde ' + fechaAR(v.ultimaInterv.fs) : '') + '</span>' : '<span class="gris">—</span>'}</td>
      </tr>`; }).join('')}</tbody></table></div>`
    : '<div class="vacio"><strong>Ningún vehículo coincide con los filtros</strong></div>'}`);
}

async function fichaVehiculo(id) {
  if (!document.getElementById('panel-main')) return;
  const v = S.veh && S.veh.flota.find(x => x.id === id);
  if (S.vehHist && S.vehHist.id === id) return pintarFichaVehiculo(v, S.vehHist.datos);
  panelMain('<p class="nota">Cargando el historial…</p>');
  try {
    const h = await db.leerHistorial('veh_hist', id);
    S.vehHist = { id, datos: h };
    pintarFichaVehiculo(v, h);
  } catch (err) { panelMain(`<p class="error">${esc(err.message)}</p>`); }
}

function pintarFichaVehiculo(v, h) {
  if (!v) return panelMain('<a class="volver-portal" href="#/sup/vehiculos">‹ Vehículos</a><div class="vacio"><strong>No se encontró ese vehículo</strong></div>');
  const c = CATEGORIA_VEHICULO[v.cat] || CATEGORIA_VEHICULO.sin_dato;
  const r = estadoItv(v);
  const filas = ((h && h.filas) || []).slice().reverse();
  const anio = String(new Date().getFullYear());
  const diasAnio = filas.filter(x => String(x.fs || x.es).startsWith(anio)).reduce((s, x) => s + (x.dias || 0), 0);
  const diasTot = filas.reduce((s, x) => s + (x.dias || 0), 0);
  const dato = (t, x) => x ? `<div><span class="chico gris">${t}</span><strong>${esc(x)}</strong></div>` : '';
  panelMain(`
    <a class="volver-portal" href="#/sup/vehiculos">‹ Vehículos</a>
    <div class="panel-cab"><div><span class="etiqueta">${esc(v.tipo)}</span><h1>${esc(v.interno)} · ${esc(v.patente)}</h1>
      <p>${chip(v.estado || c.nombre, c.color, c.fondo)} ${chip('ITV: ' + r.texto, r.color, r.fondo)}</p></div>
      ${S.veh.planilla ? `<a class="btn btn-secundario" href="${linkHoja(S.veh.planilla, v.gid)}" target="_blank" rel="noopener">Abrir hoja del vehículo ↗</a>` : ''}</div>
    <section class="tarjeta datos-veh">
      ${dato('Modelo', [v.marca, v.modelo].filter(Boolean).join(' '))}${dato('Año', v.anio)}${dato('Km / horas', v.km)}
      ${dato('Asignado', v.asignada)}${dato('Ubicación', v.ubicacion)}${dato('Sector', v.grupo)}
      ${dato('Equipo', [v.equipo, v.eqMarca, v.capacidad].filter(Boolean).join(' · '))}${dato('Vence la ITV', v.itvVto ? fechaAR(v.itvVto) : (r.cat === 'no_apto' ? 'Sin fecha cargada en la planilla' : ''))}${dato('Formulario', v.form)}
    </section>
    <div class="kpis-portal">
      <div class="kpi-portal kpi-fijo"><span>Intervenciones</span><strong>${filas.length}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Días fuera de servicio en ${anio}</span><strong>${diasAnio}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Días fuera de servicio en total</span><strong>${diasTot}</strong></div>
    </div>
    <section class="tarjeta"><h2 class="sub-portal">Historial de reparaciones</h2>
      ${filas.length ? `<ol class="linea-tiempo">${filas.map(x => `<li>
        <div class="lt-cab"><strong>${esc(x.motivo || 'Intervención')}</strong>${x.dias != null ? chip(x.dias + ' días F/S', '#5F6B66', '#EEF1EF') : ''}</div>
        <div class="chico">${[x.turno && /^\d{4}-/.test(x.turno) ? 'Turno ' + fechaAR(x.turno) : '', x.fs && /^\d{4}-/.test(x.fs) ? 'Fuera de servicio ' + fechaAR(x.fs) : '', x.es && /^\d{4}-/.test(x.es) ? 'Entregado ' + fechaAR(x.es) : 'Sin fecha de entrega'].filter(Boolean).join(' · ')}</div>
        <div class="chico gris">${[x.taller, x.remito && x.remito !== '-' ? 'Remito ' + x.remito : '', 'Intervención ' + x.n].filter(Boolean).map(esc).join(' · ')}</div>
      </li>`).join('')}</ol>` : '<p class="nota">Este vehículo no tiene historial de reparaciones cargado.</p>'}
    </section>`);
}

// ---------------- Mapa de reclamos ----------------

function supMapa() {
  const f = S.mapaFiltro || (S.mapaFiltro = { poda: true, termo: true, sev: { 3: true, 2: true, 1: true }, calles: false });
  panelMain(`
    <div class="panel-cab"><div><h1>Mapa de reclamos</h1>
      <p class="gris">Líneas y estaciones de Córdoba con sus reclamos. Tocá una línea, una E.T. o un punto para ver el detalle.</p></div></div>
    <div class="mapa-filtros">
      ${Object.entries(mapaMod.TIPOS).map(([k, t]) => `<label class="casilla-chica"><input type="checkbox" data-mapa-tipo="${k}" ${f[k] ? 'checked' : ''}> <i class="mapa-icono mapa-${t.forma}"></i>${t.nombre}</label>`).join('')}
      <span class="mapa-sep"></span>
      ${[3, 2, 1].map(s => `<label class="casilla-chica"><input type="checkbox" data-mapa-sev="${s}" ${f.sev[s] ? 'checked' : ''}> <i class="mapa-color" style="background:${mapaMod.SEVERIDAD[s].color}"></i>${mapaMod.SEVERIDAD[s].nombre}</label>`).join('')}
      <span class="mapa-sep"></span>
      <label class="casilla-chica"><input type="checkbox" data-mapa-calles ${f.calles ? 'checked' : ''}> Calles</label>
    </div>
    <div class="mapa-cuerpo"><div id="mapa-reclamos" class="mapa-reclamos"><p class="nota">Cargando el mapa…</p></div><aside id="mapa-panel" class="mapa-panel"></aside></div>
    <p class="chico gris">Severidad: ${[3, 2, 1].map(s => `<b style="color:${mapaMod.SEVERIDAD[s].color}">${mapaMod.SEVERIDAD[s].nombre}</b> ${mapaMod.SEVERIDAD[s].detalle}`).join(' · ')}. Los reclamos se ubican en el piquete exacto cuando está en RelevamientoCBA; si no, figuran en la lista de su línea.</p>`);
  const fuentes = { tramos: null, termo: null, piquetes: null };
  let ctl = null, geo = null;
  const recalcular = () => {
    if (!geo || !ctl || fuentes.tramos == null) return;
    const todos = mapaMod.ubicar(mapaMod.reclamosDe({ tramos: fuentes.tramos, termo: fuentes.termo }), geo, (fuentes.piquetes && fuentes.piquetes.lista) || []);
    S.mapaTodos = todos;
    S.mapaVisibles = todos.filter(r => f[r.tipo] && f.sev[r.sev]);
    ctl.actualizar(S.mapaVisibles);
    if (!S.mapaSel) panelMapaResumen();
  };
  S.mapaRecalcular = recalcular;
  S.mapaSel = null;
  mapaMod.cargarRecursos().then(g => {
    geo = g;
    const cont = document.getElementById('mapa-reclamos');
    if (!cont) return;
    cont.innerHTML = '';
    ctl = mapaMod.crearMapa(cont, geo, { onSeleccion: sel => { S.mapaSel = sel; sel ? panelMapaSeleccion(sel) : panelMapaResumen(); } });
    S.mapaCtl = ctl;
    ctl.calles(f.calles);
    S.subs.push(() => { try { ctl.destruir(); } catch (_) { /* ya no está */ } S.mapaCtl = null; });
    recalcular();
  }).catch(err => { const c = document.getElementById('mapa-reclamos'); if (c) c.innerHTML = `<p class="error">${esc(err.message)}</p>`; });
  const fallo = err => console.warn('mapa', err);
  S.subs.push(db.escucharPodaTramos(t => { fuentes.tramos = puede('peligrosa') || puede('avance') || puede('mapa') ? t : []; recalcular(); }, err => { fuentes.tramos = []; fallo(err); recalcular(); }));
  S.subs.push(db.escucharPortal('termografia', d => { fuentes.termo = d; recalcular(); }, fallo));
  S.subs.push(db.escucharPortal('piquetes', d => { fuentes.piquetes = d; recalcular(); }, fallo));
}

function reclamoHtml(r) {
  const sv = mapaMod.SEVERIDAD[r.sev];
  const accion = r.tipo === 'termo' && r.extra.activoId
    ? `<a href="#/sup/termo/${esc(r.extra.activoId)}">Ver ficha ›</a>`
    : r.tipo === 'poda' && puede('appPoda') ? `<a href="${URL_APP_PODA}#/t/${encodeURIComponent(r.extra.tramoId)}/peligrosa" target="_blank" rel="noopener">Ver en la app de poda ↗</a>` : '';
  return `<li class="mapa-rec" style="--c:${sv.color}">
    <div class="mapa-rec-cab"><i class="mapa-icono mapa-${mapaMod.TIPOS[r.tipo].forma}" style="--c:${sv.color}"></i><strong>${esc(r.titulo)}</strong></div>
    <span class="chico">${esc(r.detalle)}${r.fecha ? ' · ' + fechaAR(r.fecha) : ''}</span>
    <span class="chico gris">${r.pos ? 'Ubicado por ' + esc(r.como) : 'Sin ubicación exacta (el piquete no está en RelevamientoCBA)'}</span>
    ${accion ? `<span class="chico">${accion}</span>` : ''}</li>`;
}

function panelMapaSeleccion(sel) {
  const p = document.getElementById('mapa-panel');
  if (!p) return;
  const porTipo = Object.keys(mapaMod.TIPOS).map(k => [k, sel.reclamos.filter(r => r.tipo === k).sort((a, b) => b.sev - a.sev)]).filter(([, l]) => l.length);
  p.innerHTML = `
    <button class="enlace" data-accion="mapa-cerrar">‹ Volver al resumen</button>
    <span class="etiqueta">${sel.tipo === 'linea' ? 'Línea' + (sel.kv ? ' ' + sel.kv + ' kV' : '') : 'Estación transformadora'}</span>
    <h2 class="sub-portal">${esc(sel.nombre)}</h2>
    ${porTipo.length ? porTipo.map(([k, l]) => `<h3 class="mapa-h3">${mapaMod.TIPOS[k].nombre} · ${l.length}</h3><ul class="mapa-lista">${l.map(reclamoHtml).join('')}</ul>`).join('')
      : '<p class="nota">Sin reclamos con los filtros elegidos.</p>'}`;
}

function panelMapaResumen() {
  const p = document.getElementById('mapa-panel');
  if (!p) return;
  const vis = S.mapaVisibles || [];
  const geo = S.mapaCtl ? true : false;
  if (!geo) { p.innerHTML = ''; return; }
  const ubic = vis.filter(r => r.pos).length;
  const sinLinea = vis.filter(r => r.et ? r.etIdx < 0 : !(r.lineas && r.lineas.length));
  const porLinea = new Map();
  vis.forEach(r => { const k = r.et || r.linea; if (!porLinea.has(k)) porLinea.set(k, { nombre: k, l: [], sel: r.et ? (r.etIdx >= 0 ? { tipo: 'et', idx: r.etIdx } : null) : (r.lineas && r.lineas.length ? { tipo: 'linea', idx: r.lineas[0] } : null) }); porLinea.get(k).l.push(r); });
  const top = [...porLinea.values()].filter(x => x.sel).sort((a, b) => Math.max(...b.l.map(r => r.sev)) - Math.max(...a.l.map(r => r.sev)) || b.l.length - a.l.length).slice(0, 12);
  S.mapaTop = top;
  p.innerHTML = `
    <h2 class="sub-portal">Resumen</h2>
    <div class="mapa-resumen">${Object.entries(mapaMod.TIPOS).map(([k, t]) => `<div><span class="chico gris">${t.nombre}</span><strong>${vis.filter(r => r.tipo === k).length}</strong></div>`).join('')}
      <div><span class="chico gris">En el punto exacto</span><strong>${ubic}</strong></div></div>
    <h3 class="mapa-h3">Líneas y E.T. con reclamos</h3>
    ${top.length ? `<ul class="mapa-top">${top.map((x, i) => { const s = Math.max(...x.l.map(r => r.sev)); return `<li><button class="enlace-fila" data-accion="mapa-ir" data-i="${i}"><i class="mapa-color" style="background:${mapaMod.SEVERIDAD[s].color}"></i><span>${esc(x.nombre)}</span><b>${x.l.length}</b></button></li>`; }).join('')}</ul>` : '<p class="nota">Sin reclamos con los filtros elegidos.</p>'}
    ${sinLinea.length ? `<details class="mapa-sin"><summary>${sinLinea.length} reclamo${sinLinea.length === 1 ? '' : 's'} de líneas que no están en el mapa</summary><ul class="mapa-lista">${sinLinea.map(r => `<li class="chico"><strong>${esc(r.et || r.linea)}</strong><br>${esc(r.titulo)}</li>`).join('')}</ul></details>` : ''}`;
}


// ---------------- Recordatorios personales ----------------
// Cada usuario ve y maneja solo los suyos. El globito rojo cuenta los vencidos y los de hoy.

const globoRec = () => { const n = alertasRecordatorios(S.rec); return `<span class="globo" data-globo-rec ${n ? '' : 'hidden'}>${n}</span>`; };
const botonCampana = () => `<a class="btn-icono campana" href="#/rec" aria-label="Recordatorios">${icono.campana}${globoRec()}</a>`;

function actualizarGlobos() {
  const n = alertasRecordatorios(S.rec);
  document.querySelectorAll('[data-globo-rec]').forEach(g => { g.textContent = n; g.hidden = !n; });
  // Número en el ícono de la app instalada (en los teléfonos y computadoras que lo permiten)
  try { if ('setAppBadge' in navigator) { n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } } catch (_) { /* no disponible */ }
}

function formRecordatorio(r = null) {
  const id = r ? r.id : '';
  return `
  <form class="rec-form ${r ? 'rec-form-editar' : 'tarjeta'}" data-form="${r ? 'rec-editar' : 'rec-nuevo'}" ${id ? `data-id="${esc(id)}"` : ''} novalidate>
    ${r ? '' : '<strong class="rec-form-titulo">Nuevo recordatorio</strong>'}
    <input name="texto" maxlength="200" required placeholder="¿Qué tenés que recordar?" value="${esc(r ? r.texto : '')}" aria-label="Recordatorio">
    <div class="rec-form-fila">
      <label>Fecha<input type="date" name="fecha" required value="${esc(r ? r.fecha : hoyISO())}"></label>
      <label>Hora <span class="gris">(opcional)</span><input type="time" name="hora" value="${esc(r ? r.hora || '' : '')}"></label>
    </div>
    <textarea name="nota" maxlength="1000" rows="2" placeholder="Nota (opcional)" aria-label="Nota">${esc(r ? r.nota || '' : '')}</textarea>
    <div class="rec-form-botones">
      ${r ? '<button type="button" class="btn" data-accion="rec-cancelar">Cancelar</button>' : ''}
      <button type="submit" class="btn btn-primario">${r ? 'Guardar' : 'Agregar'}</button>
    </div>
  </form>`;
}

function itemRecordatorio(r, ahora) {
  if (S.recEditando === r.id) return `<li class="rec-item rec-editando">${formRecordatorio(r)}</li>`;
  const e = estadoRecordatorio(r, ahora);
  return `
  <li class="rec-item rec-${e}">
    <button class="rec-check" data-accion="rec-hecho" data-id="${esc(r.id)}" aria-pressed="${r.hecho ? 'true' : 'false'}" aria-label="${r.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}">${r.hecho ? icono.ok : ''}</button>
    <div class="rec-cuerpo">
      <strong>${esc(r.texto)}</strong>
      <span class="rec-fecha">${e === 'vencido' ? 'Vencido · ' : ''}${esc(textoFechaRecordatorio(r, ahora))}</span>
      ${r.nota ? `<p class="rec-nota">${esc(r.nota)}</p>` : ''}
    </div>
    <div class="rec-acciones">
      <button class="enlace" data-accion="rec-editar" data-id="${esc(r.id)}">Editar</button>
      <button class="enlace texto-rojo" data-accion="rec-borrar" data-id="${esc(r.id)}">Borrar</button>
    </div>
  </li>`;
}

function listaRecordatorios() {
  const ahora = new Date();
  const lista = (S.rec || []).slice().sort(ordenarRecordatorios);
  const de = e => lista.filter(r => estadoRecordatorio(r, ahora) === e);
  const hechos = de('hecho').sort((a, b) => (b.hechoEn || '').localeCompare(a.hechoEn || '')).slice(0, 30);
  const grupo = (titulo, items, clase) => items.length ? `<section class="rec-grupo ${clase}"><h2>${titulo} <span>${items.length}</span></h2><ul>${items.map(r => itemRecordatorio(r, ahora)).join('')}</ul></section>` : '';
  const pendientes = de('vencido').length + de('hoy').length + de('proximo').length;
  return `
    ${!pendientes ? '<div class="vacio"><strong>No tenés recordatorios pendientes</strong><span>Agregá uno arriba: te va a aparecer un aviso rojo cuando llegue el día.</span></div>' : ''}
    ${grupo('Vencidos', de('vencido').reverse(), 'rec-g-vencido')}
    ${grupo('Hoy', de('hoy'), 'rec-g-hoy')}
    ${grupo('Próximos', de('proximo'), 'rec-g-proximo')}
    ${hechos.length ? `<details class="rec-grupo rec-g-hecho" ${S.recVerHechos ? 'open' : ''} data-rec-hechos><summary>Hechos <span>${de('hecho').length}</span></summary><ul>${hechos.map(r => itemRecordatorio(r, ahora)).join('')}</ul></details>` : ''}`;
}

/** Vuelve a dibujar solo la lista (el formulario de arriba no se toca, así no se pierde lo que se está escribiendo). */
function pintarRecordatorios() {
  const l = document.querySelector('[data-rec-lista]');
  if (l) l.innerHTML = listaRecordatorios();
}

function supRecordatorios() {
  S.recEditando = null;
  panelMain(`
    <div class="panel-cab"><div><h1>Recordatorios</h1><p class="gris">Son personales: solo los ves vos.</p></div></div>
    <div class="rec-pagina">${formRecordatorio()}<div data-rec-lista>${listaRecordatorios()}</div></div>`);
}

function vistaRecordatorios() {
  S.recEditando = null;
  render(`
  <div class="pantalla">
    <div class="firma-barra">${FIRMA}</div>
    ${encabezado({ titulo: 'Recordatorios', sub: 'Solo los ves vos', volver: esSup() && !puede('mis') ? '#/sup/recordatorios' : '#/mis' })}
    <main class="scroll contenido rec-pagina">${formRecordatorio()}<div data-rec-lista>${listaRecordatorios()}</div></main>
  </div>`);
}

function iniciarRecordatorios(uid) {
  if (S.recSub) { S.recSub(); S.recSub = null; }
  S.rec = [];
  if (!uid) return actualizarGlobos();
  S.recSub = db.escucharRecordatorios(uid, lista => { S.rec = lista; actualizarGlobos(); pintarRecordatorios(); },
    err => console.warn('recordatorios', err));
  // Al pasar la hora o el día, un recordatorio "próximo" pasa a "hoy" o "vencido"
  if (!S.recReloj) S.recReloj = setInterval(() => { actualizarGlobos(); if (!document.querySelector('.rec-editando, .rec-form :focus')) pintarRecordatorios(); }, 60000);
}

// ================= Herramientas, pértigas, pañol y remitos históricos =================
// Datos de solo lectura: los copia el Apps Script InventarioDatos.gs desde las planillas (por ahora, las copias de prueba).

const sinDatosInv = que => `<div class="vacio"><strong>Todavía no hay datos de ${que}</strong><span>Los trae el Apps Script de APP_Poda (InventarioDatos.gs) cada 15 minutos. Si recién lo instalaste, ejecutá invActivar() una vez.</span></div>`;
const chipEstadoHta = e => { const s = estiloEstadoHta(e); return chip(e ? e.charAt(0) + e.slice(1).toLowerCase().replace('reparacion', 'reparación') : 'Sin estado', s.color, s.fondo); };
const idHta = c => String(c || '').replace(/\s+/g, '').replace(/[\/#?\[\]]/g, '_');
const linkPdf = (url, texto) => url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(texto)} ↗</a>` : '';
const nombreUbic = u => { const p = partesUbicacion(u); return p.lugar ? `${p.lugar} <span class="gris">· ${esc(p.grupo)}</span>` : esc(p.grupo); };

/** Herramientas (equipos + pértigas) en vivo; llama a pintar() cuando cambian. */
function cargarHerramientas(pintar) {
  S.subs.push(db.escucharEquipos((lista, res) => { S.invEq = lista; S.invRes = res; pintar(); },
    err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
  S.subs.push(db.escucharInv('pertigas', d => { S.invPt = d ? (d.lista || []).map(x => ({ ...x, tipo: 'PÉRTIGAS', pertiga: true })) : []; pintar(); }));
}
const todasHtas = () => (S.invEq || []).concat(S.invPt || []);
const listoHtas = () => S.invEq !== undefined && S.invPt !== undefined;

// ---------- Inventario ----------
function supInventario(id) {
  panelMain('<p class="nota">Cargando el inventario…</p>');
  cargarHerramientas(() => id ? fichaHerramienta(id) : pintarInventario());
}

function pintarInventario() {
  if (!document.getElementById('panel-main') || !listoHtas()) return;
  if (!S.invEq) return panelMain(sinDatosInv('herramientas'));
  const f = S.invFiltro || (S.invFiltro = { q: '', tipo: '', e: '', bajas: false });
  const todas = todasHtas();
  const tipos = [...new Set(todas.map(h => h.tipo).filter(Boolean))].sort();
  const cuenta = e => todas.filter(h => h.e === e).length;
  const q = f.q.trim().toLowerCase();
  const lista = todas.filter(h => (f.bajas || f.e === 'BAJA' || h.e !== 'BAJA') && (!f.tipo || h.tipo === f.tipo) && (!f.e || h.e === f.e)
    && (!q || [h.c, h.d, h.det, h.u, h.o].join(' ').toLowerCase().includes(q)));
  const MAX = 300;
  const kpi = (e, t) => { const s = estiloEstadoHta(e); return `<button class="kpi-portal ${f.e === e ? 'activo' : ''}" data-accion="inv-estado" data-valor="${e}" style="--c:${s.color};--f:${s.fondo}"><span>${t}</span><strong>${cuenta(e)}</strong></button>`; };
  panelMain(`
    <div class="panel-cab"><div><h1>Inventario de herramientas</h1>
      <p class="gris">${todas.length} herramientas y pértigas según la planilla Inventario Htas${S.invRes && S.invRes.planilla === '1EjuJg0qeFVc0LOYW96xBKTP5d8T_ntYs9szfl7gisyw' ? ' <b class="texto-naranja">(copia de prueba)</b>' : ''}.${fechaActualizado(S.invRes) ? '<br><span class="chico">Actualizado ' + fechaActualizado(S.invRes) + '</span>' : ''}</p></div>
      ${S.invRes ? `<a class="btn btn-secundario" href="${linkHoja(S.invRes.planilla)}" target="_blank" rel="noopener">Abrir planilla ↗</a>` : ''}</div>
    <div class="kpis-portal">${kpi('OPERATIVO', 'Operativas')}${kpi('A REPARAR', 'A reparar')}${kpi('EN REPARACION', 'En reparación')}${cuenta('EN LABORATORIO') ? kpi('EN LABORATORIO', 'En laboratorio') : ''}${kpi('BAJA', 'De baja')}</div>
    <div class="av-controles">
      <input type="search" data-filtro-inv="q" placeholder="Buscar código, descripción, ubicación…" value="${esc(f.q)}">
      <select data-filtro-inv="tipo"><option value="">Todos los tipos</option>${tipos.map(t => `<option ${f.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <label class="casilla-chica"><input type="checkbox" data-filtro-inv="bajas" ${f.bajas ? 'checked' : ''}> Mostrar bajas</label>
    </div>
    ${lista.length ? `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Código</th><th>Herramienta</th><th>Dónde está</th><th>Estado</th><th>Último movimiento</th></tr></thead><tbody>
      ${lista.slice(0, MAX).map(h => `<tr class="fila-click" data-accion="inv-abrir" data-id="${esc(h.id)}">
        <td class="negrita mono">${esc(h.c)}</td>
        <td>${esc(h.d)}<br><span class="chico gris">${esc(h.tipo)}</span></td>
        <td>${nombreUbic(h.u)}</td>
        <td>${chipEstadoHta(h.e)}</td>
        <td class="chico">${h.um ? `${esc(h.um.t)}<br><span class="gris">${h.um.f ? fechaAR(h.um.f) : ''} · mov. ${esc(h.um.n)}</span>` : '<span class="gris">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>${lista.length > MAX ? `<p class="nota">Se muestran ${MAX} de ${lista.length}. Usá el buscador para encontrar el resto.</p>` : ''}`
    : '<div class="vacio"><strong>Ninguna herramienta coincide con la búsqueda</strong></div>'}`);
}

async function fichaHerramienta(id) {
  if (!document.getElementById('panel-main') || !listoHtas()) return;
  const h = todasHtas().find(x => x.id === id);
  if (!h) return panelMain('<a class="volver-portal" href="#/sup/inv">‹ Inventario</a><div class="vacio"><strong>No se encontró esa herramienta</strong></div>');
  if (!(S.invHist && S.invHist.id === id)) {
    panelMain('<p class="nota">Cargando el historial…</p>');
    try { S.invHist = { id, datos: await db.leerHistorial('inv_hist', id) }; } catch (err) { return panelMain(`<p class="error">${esc(err.message)}</p>`); }
    if (!document.getElementById('panel-main')) return;
  }
  const movs = ((S.invHist.datos && S.invHist.datos.movs) || []).slice().reverse();
  const ens = h.pertiga ? estadoEnsayo(h.vto) : null;
  const dato = (t, x) => x ? `<div><span class="chico gris">${t}</span><strong>${x}</strong></div>` : '';
  const delPortal = puede('remitos') ? (S.remitos || []).filter(r => (r.items || []).some(i => i.k === 'hta' && i.id === h.id)) : [];
  const remPortal = delPortal.length ? `<section class="tarjeta"><h2 class="sub-portal">Remitos del portal</h2><ul class="rem-lista">${delPortal.map(r => `<li><a href="#/sup/remitosp/${esc(r.id)}">
    <div class="rem-l-cab"><b class="mono">${esc((r.items.find(i => i.id === h.id) || {}).nr || r.nro)}</b>${chipEstadoRem(r.estado)}</div>
    <span>${esc(r.tipoNombre)} · ${r.fecha ? fechaAR(r.fecha) : ''} · ${esc(r.destino.nombre || r.destino.senor)}</span></a></li>`).join('')}</ul></section>` : '';
  const histRem = puede('remitosHist') ? `<section class="tarjeta"><h2 class="sub-portal">En remitos históricos</h2><div data-inv-remitos><p class="nota">Buscando…</p></div></section>` : '';
  panelMain(`
    <a class="volver-portal" href="#/sup/${h.pertiga ? 'pertigas' : 'inv'}">‹ ${h.pertiga ? 'Pértigas' : 'Inventario'}</a>
    <div class="panel-cab"><div><span class="etiqueta">${esc(h.tipo)}</span><h1>${esc(h.c)}</h1>
      <p>${esc(h.d)}</p><p>${chipEstadoHta(h.e)} ${ens ? chip(ens.texto, ens.color, ens.fondo) : ''}</p></div></div>
    <section class="tarjeta datos-veh">
      ${dato('Dónde está', nombreUbic(h.u))}${dato('Detalle', esc(h.det))}${dato('Alta', h.alta ? fechaAR(h.alta) : '')}
      ${dato('Movimientos', esc(h.nm))}${h.pertiga ? dato('Último ensayo', h.fe ? fechaAR(h.fe) : '') : ''}
      ${dato('Último remito', linkPdf(h.rem, 'Ver PDF'))}${h.pertiga ? dato('Informe de ensayo', linkPdf(h.ens, 'Ver PDF')) : ''}
    </section>
    <section class="tarjeta"><h2 class="sub-portal">Historial de movimientos</h2>
      ${movs.length ? `<ol class="linea-tiempo">${movs.map(m => `<li>
        <div class="lt-cab"><strong>${esc(m.t || 'Movimiento')}</strong>${m.e ? chipEstadoHta(m.e.toUpperCase()) : ''}</div>
        <div class="chico">${m.f ? fechaAR(m.f) : 's/fecha'} · mov. ${esc(m.n)} · ${nombreUbic(m.u)}</div>
        ${m.o ? `<div class="chico gris">${esc(m.o)}</div>` : ''}
        <div class="chico">${[linkPdf(m.rem, 'Remito ' + (m.nr || '')), linkPdf(m.ens, 'Ensayo' + (m.vto && /^\d{4}-/.test(m.vto) ? ' (vence ' + fechaAR(m.vto) + ')' : ''))].filter(Boolean).join(' · ')}</div>
      </li>`).join('')}</ol>` : '<p class="nota">Sin movimientos registrados.</p>'}
    </section>${remPortal}${histRem}`);
  if (puede('remitosHist')) {
    const unsub = db.escucharRemitosHist(lista => {
      unsub && unsub();
      const el = document.querySelector('[data-inv-remitos]'); if (!el) return;
      const r = lista.filter(x => x.i.some(i => (i.c || []).includes(h.c) || (i.d || '').includes(h.c))).sort((a, b) => (b.f || '').localeCompare(a.f || ''));
      el.innerHTML = r.length ? `<ul class="rh-lista">${r.map(itemRemitoHist).join('')}</ul>` : '<p class="nota">No aparece en los remitos de la planilla vieja.</p>';
    });
  }
}

// ================= Remitos del portal (etapa 2) =================
// Se emiten desde acá; el Apps Script (RemitosPortal.gs) numera, escribe en las planillas y guarda el remito en Firebase.

const globoRem = () => { const n = remitosSinFirmar(S.remitos); return `<span class="globo" data-globo-rem ${n ? '' : 'hidden'}>${n}</span>`; };
function actualizarGlobosRem() {
  const n = remitosSinFirmar(S.remitos);
  document.querySelectorAll('[data-globo-rem]').forEach(g => { g.textContent = n; g.hidden = !n; });
}
/** Los remitos se escuchan siempre que el usuario los pueda emitir (para el globito de "sin firmar"). */
function asegurarRemitos() {
  const quiere = !!(S.user && S.perfil && esSup() && puede('remitos'));
  if (quiere && !S.remSub) {
    S.remSub = db.escucharRemitos(lista => {
      S.remitos = lista; actualizarGlobosRem();
      if (document.querySelector('[data-pantalla-remitos]')) pintarRemitos();
    }, err => console.warn('remitos', err));
  }
  if (!quiere && S.remSub) { S.remSub(); S.remSub = null; S.remitos = []; }
}
const chipEstadoRem = e => { const s = ESTADOS_REMITO[e] || ESTADOS_REMITO.emitido; return chip(s.texto, s.color, s.fondo); };
const nuevoIdRemito = () => 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

async function descargarPdfRemito(r) {
  try {
    const { generarPdfRemito } = await import('./pdf-remito.js');
    const bytes = await generarPdfRemito(r);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${r.nro}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (err) { toast('No se pudo armar el PDF: ' + err.message, 'error'); }
}

// ---------- Emitir ----------
function remitoVacio() {
  return { id: nuevoIdRemito(), tipo: 'entrega', fecha: hoyISO(), estado: 'OPERATIVO', obs: '', q: '', items: [],
    destino: { senor: '', nombre: '', tel: '', localidad: '', domicilio: '', cp: '', provincia: '', cuit: '', ubic: '', div: '' } };
}
function supRemitoNuevo() {
  if (!S.rn) S.rn = remitoVacio();
  panelMain('<p class="nota">Cargando herramientas y pañol…</p>');
  cargarHerramientas(pintarRemitoNuevo);
  S.subs.push(db.escucharInv('panol', d => { S.panol = d; pintarRemitoNuevo(); }));
}
const htaDe = id => todasHtas().find(h => h.id === id);
const stockDe = m => ((S.panol && S.panol.stock) || []).find(x => x.m === m);
function itemsRN() {
  return S.rn.items.map(it => it.k === 'hta' ? { ...it, h: htaDe(it.id) || {} } : it.k === 'panol' ? { ...it, s: stockDe(it.m), st: (stockDe(it.m) || {}).st } : it);
}
function pintarRemitoNuevo() {
  if (!S.rn || !document.getElementById('panel-main') || !listoHtas() || S.panol === undefined) return;
  if (document.querySelector('[data-form=remito-nuevo]')) { pintarItemsRN(); return; } // ya está el formulario: no se pierde lo escrito
  const r = S.rn, d = r.destino;
  const ubics = (S.invRes && S.invRes.ubicaciones) || [];
  const estados = (S.invRes && S.invRes.estados) || ['OPERATIVO'];
  const divs = [...new Set(((S.panol && S.panol.divisiones) || []).filter(Boolean))];
  const previos = (S.remitos || []).filter(x => x.destino);
  const nombres = [...new Set(previos.map(x => x.destino.nombre).filter(Boolean))];
  const senores = [...new Set(previos.map(x => x.destino.senor).filter(Boolean))];
  const campo = (t, k, extra = '') => `<label>${t}<input data-rn="destino.${k}" value="${esc(d[k])}" ${extra}></label>`;
  const prueba = S.invRes && S.invRes.planilla === '1EjuJg0qeFVc0LOYW96xBKTP5d8T_ntYs9szfl7gisyw';
  panelMain(`
    <div class="panel-cab"><div><h1>Emitir remito</h1>
      <p class="gris">Se registra en ${prueba ? '<b class="texto-naranja">las planillas de prueba</b>' : 'Inventario Htas y Gestión de Stock - Pañol'} y queda <b>sin firmar</b> hasta que lo marques como firmado.</p></div>
      <a class="btn btn-secundario" href="#/sup/remitosp">Ver remitos</a></div>
    <form class="rem-form" data-form="remito-nuevo" novalidate>
      <section class="tarjeta">
        <h2 class="sub-portal">1 · Tipo</h2>
        <div class="segmentado rem-tipos">${TIPOS_REMITO.map(t => `<button type="button" class="${r.tipo === t.id ? 'activo' : ''}" data-accion="rn-tipo" data-valor="${t.id}">${t.nombre}</button>`).join('')}</div>
        <p class="chico gris" data-rn-ayuda>${esc(tipoRemito(r.tipo).ayuda)}</p>
        <label class="rem-fecha">Fecha<input type="date" data-rn="fecha" value="${esc(r.fecha)}" required></label>
      </section>
      <section class="tarjeta">
        <h2 class="sub-portal">2 · Para quién</h2>
        <div class="rem-campos">
          <label>Nombre <span class="gris">(quien recibe)</span><input data-rn="destino.nombre" list="rn-nombres" value="${esc(d.nombre)}" placeholder="ej.: Leonardo Petitti S.4401"></label>
          <label>Señor/es <span class="gris">(sector o cuadrilla)</span><input data-rn="destino.senor" list="rn-senores" value="${esc(d.senor)}" placeholder="ej.: TcT Córdoba"></label>
          ${campo('Teléfono', 'tel', 'inputmode="tel"')}${campo('Localidad', 'localidad')}
        </div>
        <datalist id="rn-nombres">${nombres.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <datalist id="rn-senores">${senores.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <details class="rem-mas"><summary>Más datos (domicilio, C.P., provincia, CUIT)</summary>
          <div class="rem-campos">${campo('Domicilio', 'domicilio')}${campo('C.P.', 'cp')}${campo('Provincia', 'provincia')}${campo('CUIT', 'cuit')}</div></details>
        <div class="rem-campos">
          <label>Dónde quedan las herramientas<select data-rn="destino.ubic"><option value="">Elegí la ubicación…</option>${ubics.map(u => `<option ${d.ubic === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
          <label>Estado de las herramientas<select data-rn="estado">${estados.filter(e => e !== 'BAJA').map(e => `<option ${r.estado === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
          ${divs.length ? `<label>División <span class="gris">(para el pañol)</span><select data-rn="destino.div"><option value="">—</option>${divs.map(x => `<option ${d.div === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        </div>
      </section>
      <section class="tarjeta">
        <h2 class="sub-portal">3 · Qué se entrega</h2>
        <div class="rem-buscar"><input type="search" data-rn-buscar value="${esc(r.q)}" placeholder="Buscá por código interno, matrícula o descripción…" autocomplete="off" aria-label="Buscar artículo"></div>
        <div data-rn-res></div>
        <div data-rn-items></div>
      </section>
      <section class="tarjeta">
        <label>Observaciones <span class="gris">(opcional, salen en el remito)</span><textarea data-rn="obs" rows="2" maxlength="500">${esc(r.obs)}</textarea></label>
      </section>
      <div data-rn-pie></div>
    </form>`);
  pintarResultadosRN();
  pintarItemsRN();
}
function pintarResultadosRN() {
  if (!S.rn) return;
  const el = document.querySelector('[data-rn-res]'); if (!el) return;
  const q = (S.rn.q || '').trim().toLowerCase();
  if (q.length < 2) { el.innerHTML = ''; return; }
  // "tst21", "TsT - 21" y "tst-21" encuentran lo mismo: se compara también sin espacios ni guiones
  const sin = t => t.toLowerCase().replace(/[\s\-_.]+/g, '');
  const qs = sin(q);
  const coincide = (...campos) => { const t = campos.join(' ').toLowerCase(); return t.includes(q) || (qs.length > 1 && sin(t).includes(qs)); };
  const ya = new Set(S.rn.items.map(it => it.k === 'hta' ? 'h' + it.id : it.k === 'panol' ? 'p' + it.m : ''));
  const empieza = h => sin(h.c).startsWith(qs) ? -1 : 0;
  const htas = todasHtas().filter(h => !ya.has('h' + h.id) && coincide(h.c, h.d, h.det))
    .sort((a, b) => (a.e === 'BAJA') - (b.e === 'BAJA') || empieza(a) - empieza(b) || a.c.localeCompare(b.c)).slice(0, 8);
  const pan = ((S.panol && S.panol.stock) || []).filter(x => !ya.has('p' + x.m) && coincide(x.m, x.d)).slice(0, 6);
  el.innerHTML = `<ul class="rem-res">
    ${htas.map(h => `<li><button type="button" data-accion="rn-add" data-k="hta" data-v="${esc(h.id)}" ${h.e === 'BAJA' ? 'disabled' : ''}>
      <b class="mono">${esc(h.c)}</b><span>${esc(h.d)}<br><span class="chico gris">${esc(h.u)}${h.e !== 'OPERATIVO' ? ' · ' + esc(h.e) : ''}</span></span><i>Herramienta</i></button></li>`).join('')}
    ${pan.map(x => `<li><button type="button" data-accion="rn-add" data-k="panol" data-v="${esc(x.m)}">
      <b class="mono">${esc(x.m)}</b><span>${esc(x.d)}<br><span class="chico gris">Stock: ${esc(x.st ?? '—')} ${esc(x.un || '')}</span></span><i>Pañol</i></button></li>`).join('')}
    <li><button type="button" data-accion="rn-add" data-k="libre" data-v="${esc(S.rn.q.trim())}"><b>+</b><span>Agregar «${esc(S.rn.q.trim())}» como artículo sin código</span><i>Otro</i></button></li>
  </ul>`;
}
function pintarItemsRN() {
  if (!S.rn) return;
  const el = document.querySelector('[data-rn-items]'); if (!el) return;
  const items = itemsRN();
  const r = S.rn;
  const avisos = items.map(it => avisosItemRemito(it, r.tipo, r.destino.ubic));
  el.innerHTML = items.length ? `<div class="tabla-caja"><table class="tabla rem-items"><thead><tr><th>#</th><th>Artículo</th><th>Cant.</th><th></th></tr></thead><tbody>
    ${items.map((it, i) => {
      const av = avisos[i].map(a => `<span class="rem-aviso ${a.bloquea ? 'bloquea' : ''}">${esc(a.t)}</span>`).join('');
      let art, cant;
      if (it.k === 'hta') {
        art = `<b class="mono">${esc(it.h.c || it.id)}</b> ${esc(it.h.d || 'No está en el inventario')}<br><span class="chico gris">${esc(it.h.u || '')} → se archiva como <b class="mono">${esc(proximoRemitoHta(it.h))}</b></span>`;
        cant = '1';
      } else if (it.k === 'panol') {
        art = `<b class="mono">${esc(it.m)}</b> ${esc(it.s ? it.s.d : '')}<br><span class="chico gris">Pañol · stock ${esc(it.st ?? '—')} ${esc(it.s ? it.s.un : '')}</span>`;
        cant = `<input type="number" min="1" step="any" data-rn-q="${i}" value="${esc(it.q)}" aria-label="Cantidad">`;
      } else {
        art = `<input data-rn-d="${i}" value="${esc(it.d)}" maxlength="300" placeholder="Descripción" aria-label="Descripción">`;
        cant = `<input type="number" min="1" step="any" data-rn-q="${i}" value="${esc(it.q)}" aria-label="Cantidad">`;
      }
      return `<tr><td class="chico gris">${i + 1}</td><td>${art}${av ? `<div class="rem-avisos">${av}</div>` : ''}</td><td class="rem-cant">${cant}</td>
        <td><button type="button" class="enlace texto-rojo" data-accion="rn-quitar" data-i="${i}" aria-label="Quitar">Quitar</button></td></tr>`;
    }).join('')}</tbody></table></div>`
    : '<p class="nota">Todavía no agregaste artículos. Buscalos arriba: herramientas por código interno, insumos del pañol por matrícula, o escribí cualquier cosa para agregarla sin código.</p>';
  pintarPieRN(items, avisos);
}
function problemasRN(items, avisos) {
  const r = S.rn, p = [];
  if (!items.length) p.push('Agregá al menos un artículo.');
  if (!r.destino.nombre.trim() && !r.destino.senor.trim()) p.push('Completá a quién se entrega.');
  if (items.some(it => it.k === 'hta') && !r.destino.ubic) p.push('Elegí dónde quedan las herramientas.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) p.push('Elegí la fecha.');
  if (avisos.some(a => a.some(x => x.bloquea))) p.push('Corregí los artículos marcados en rojo.');
  return p;
}
function pintarPieRN(items, avisos) {
  if (!S.rn) return;
  items = items || itemsRN();
  avisos = avisos || items.map(it => avisosItemRemito(it, S.rn.tipo, S.rn.destino.ubic));
  const el = document.querySelector('[data-rn-pie]'); if (!el) return;
  const p = problemasRN(items, avisos);
  const nH = items.filter(it => it.k === 'hta').length;
  el.innerHTML = `<div class="rem-pie tarjeta">
    <div>${p.length ? `<ul class="rem-faltan">${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
      : `<strong>${items.length} artículo${items.length === 1 ? '' : 's'}</strong><span class="chico gris">${nH ? `Número: ${esc(proximoRemitoHta(items.find(it => it.k === 'hta').h))}${nH > 1 ? ` (y se archiva ${nH} veces, una por herramienta)` : ''}` : 'Número: REM-' + S.rn.fecha.slice(2, 4) + '-… (sin herramientas)'}. El número definitivo lo confirma la planilla.</span>`}</div>
    <button type="button" class="btn btn-primario btn-grande" data-accion="rn-emitir" ${p.length || S.rnEnviando ? 'disabled' : ''}>${S.rnEnviando ? 'Registrando…' : 'Emitir remito'}</button>
  </div>`;
}
async function emitirRN() {
  const items = itemsRN();
  const avisos = items.map(it => avisosItemRemito(it, S.rn.tipo, S.rn.destino.ubic));
  if (problemasRN(items, avisos).length || S.rnEnviando) return;
  const r = S.rn;
  const htas = items.filter(it => it.k === 'hta');
  if (!confirm(`¿Emitir el remito (${tipoRemito(r.tipo).nombre}) para ${r.destino.nombre || r.destino.senor}?\n\n${items.length} artículo${items.length === 1 ? '' : 's'}${htas.length ? `; ${htas.length} herramienta${htas.length === 1 ? '' : 's'} pasa${htas.length === 1 ? '' : 'n'} a "${r.destino.ubic}"` : ''}. Se registra en las planillas al instante.`)) return;
  const payload = { tipo: r.tipo, fecha: r.fecha, estado: r.estado, obs: r.obs.trim(), destino: { ...r.destino },
    items: items.map(it => it.k === 'hta' ? { k: 'hta', c: it.h.c || it.id } : it.k === 'panol' ? { k: 'panol', m: it.m, q: Number(it.q) } : { k: 'libre', d: it.d.trim(), q: Number(it.q) || 1 }) };
  S.rnEnviando = true; pintarPieRN();
  try {
    const rem = await db.emitirRemito(r.id, payload);
    S.rn = null; S.rnEnviando = false;
    toast(`Remito ${rem.nro} registrado`, 'ok');
    navegar('#/sup/remitosp/' + (rem.id || r.id));
    descargarPdfRemito(rem);
  } catch (err) {
    S.rnEnviando = false;
    if (!err.conexion) r.id = nuevoIdRemito(); // lo rechazó el servidor: el próximo intento es un pedido nuevo
    toast(err.message, 'error');
    pintarPieRN();
  }
}

// ---------- Lista y detalle ----------
function supRemitos(id) {
  S.remVer = id || '';
  S.remAnular = null;
  pintarRemitos();
}
function pintarRemitos() {
  if (!document.getElementById('panel-main')) return;
  if (S.remVer) return fichaRemito(S.remVer);
  const todos = S.remitos || [];
  const f = S.remFiltro || (S.remFiltro = { q: '', vista: 'todos' });
  const n = e => todos.filter(r => r.estado === e).length;
  const q = f.q.trim().toLowerCase();
  const lista = todos.filter(r => (f.vista === 'todos' || r.estado === f.vista) &&
    (!q || [r.nro, ...(r.nros || []), r.tipoNombre, r.destino && r.destino.nombre, r.destino && r.destino.senor, r.destino && r.destino.ubic,
      ...(r.items || []).map(i => [i.c, i.m, i.d].join(' '))].join(' ').toLowerCase().includes(q)));
  const k = (v, t, e) => { const s = ESTADOS_REMITO[e] || {}; return `<button class="kpi-portal ${f.vista === v ? 'activo' : ''}" data-accion="rem-vista" data-valor="${v}" ${s.color ? `style="--c:${s.color};--f:${s.fondo}"` : ''}><span>${t}</span><strong>${v === 'todos' ? todos.length : n(e)}</strong></button>`; };
  panelMain(`<div data-pantalla-remitos>
    <div class="panel-cab"><div><h1>Remitos</h1><p class="gris">Emitidos desde el portal. Un remito queda <b>sin firmar</b> hasta que se marca como firmado.</p></div>
      <a class="btn btn-primario" href="#/sup/remito">+ Emitir remito</a></div>
    <div class="kpis-portal">${k('todos', 'Todos')}${k('emitido', 'Sin firmar', 'emitido')}${k('firmado', 'Firmados', 'firmado')}${n('anulado') ? k('anulado', 'Anulados', 'anulado') : ''}</div>
    <div class="av-controles"><input type="search" data-filtro-rem="q" placeholder="Buscar número, persona, código…" value="${esc(f.q)}"></div>
    ${lista.length ? `<ul class="rem-lista">${lista.map(r => `<li><a href="#/sup/remitosp/${esc(r.id)}">
      <div class="rem-l-cab"><b class="mono">${esc(r.nro)}</b>${chipEstadoRem(r.estado)}</div>
      <span>${esc(r.tipoNombre || '')} · ${r.fecha ? fechaAR(r.fecha) : ''} · <b>${esc((r.destino && (r.destino.nombre || r.destino.senor)) || '')}</b>${r.destino && r.destino.nombre && r.destino.senor ? ' <span class="gris">(' + esc(r.destino.senor) + ')</span>' : ''}</span>
      <span class="chico gris">${(r.items || []).length} artículo${(r.items || []).length === 1 ? '' : 's'}: ${esc((r.items || []).slice(0, 4).map(i => i.c || i.m || i.d).join(', '))}${(r.items || []).length > 4 ? '…' : ''} · por ${esc(r.emisor ? r.emisor.nombre : '')}</span>
    </a></li>`).join('')}</ul>`
      : `<div class="vacio"><strong>${todos.length ? 'Ningún remito coincide' : 'Todavía no se emitió ningún remito desde el portal'}</strong><span>${todos.length ? '' : 'Los remitos viejos están en "Remitos históricos".'}</span></div>`}
  </div>`);
}
function fichaRemito(id) {
  const r = (S.remitos || []).find(x => x.id === id);
  if (!r) return panelMain(`<div data-pantalla-remitos><a class="volver-portal" href="#/sup/remitosp">‹ Remitos</a><p class="nota">${S.remSub ? 'Buscando el remito…' : 'No se encontró el remito.'}</p></div>`);
  const d = r.destino || {};
  const dato = (t, x) => x ? `<div><span class="chico gris">${t}</span><strong>${esc(x)}</strong></div>` : '';
  panelMain(`<div data-pantalla-remitos>
    <a class="volver-portal" href="#/sup/remitosp">‹ Remitos</a>
    <div class="panel-cab"><div><span class="etiqueta">${esc(r.tipoNombre || '')}</span><h1 class="mono">${esc(r.nro)}</h1>
      <p>${chipEstadoRem(r.estado)} <span class="gris chico">Emitido por ${esc(r.emisor ? r.emisor.nombre : '')}${r.firmadoPor ? ' · firmado, marcado por ' + esc(r.firmadoPor.nombre) : ''}</span></p></div>
      <div class="rem-acciones">
        <button class="btn btn-secundario" data-accion="rem-pdf" data-id="${esc(r.id)}">Descargar PDF</button>
        ${r.estado === 'emitido' ? `<button class="btn btn-primario" data-accion="rem-firmado" data-id="${esc(r.id)}">Marcar firmado</button>` : ''}
      </div></div>
    ${r.estado === 'anulado' && r.anulado ? `<p class="aviso-portal">Anulado por ${esc(r.anulado.por ? r.anulado.por.nombre : '')}: ${esc(r.anulado.motivo)}. Las herramientas volvieron a donde estaban y el pañol recuperó el stock.</p>` : ''}
    ${r.estado === 'error' ? `<p class="aviso-portal">No se pudo registrar: ${esc(r.error || '')}. Revisá las planillas antes de volver a emitirlo.</p>` : ''}
    <section class="tarjeta datos-veh">${dato('Fecha', r.fecha ? fechaAR(r.fecha) : '')}${dato('Nombre', d.nombre)}${dato('Señor/es', d.senor)}${dato('Teléfono', d.tel)}
      ${dato('Localidad', d.localidad)}${dato('Domicilio', d.domicilio)}${dato('Destino de las herramientas', d.ubic)}${dato('Estado', r.estadoHta)}${dato('División', d.div)}${dato('Observaciones', r.obs)}</section>
    <section class="tarjeta"><h2 class="sub-portal">Artículos</h2>
      <div class="tabla-caja"><table class="tabla rem-items"><thead><tr><th>#</th><th>Artículo</th><th>Cant.</th></tr></thead><tbody>
      ${(r.items || []).map((i, n) => `<tr><td class="chico gris">${n + 1}</td><td>${i.k === 'hta'
        ? `<a href="#/sup/inv/${encodeURIComponent(i.id)}"><b class="mono">${esc(i.c)}</b></a> ${esc(i.d)}<br><span class="chico gris">Remito ${esc(i.nr)} · antes en ${esc(i.uPrev)}</span>`
        : i.k === 'panol' ? `<b class="mono">${esc(i.m)}</b> ${esc(i.d)}<br><span class="chico gris">Pañol</span>` : esc(i.d)}</td><td>${esc(i.q)} ${esc(i.un || '')}</td></tr>`).join('')}
      </tbody></table></div></section>
    ${r.estado === 'emitido' ? (S.remAnular === r.id ? `<section class="tarjeta rem-anular">
        <h2 class="sub-portal">Anular remito</h2>
        <p class="chico">Las herramientas vuelven a donde estaban y el pañol recupera lo que salió (se agregan movimientos de anulación; nada se borra).</p>
        <textarea data-rem-motivo rows="2" maxlength="300" placeholder="Motivo de la anulación"></textarea>
        <div class="fila-esp"><button class="btn" data-accion="rem-anular-cancelar">Cancelar</button><button class="btn btn-peligro" data-accion="rem-anular-ok" data-id="${esc(r.id)}">Anular remito</button></div></section>`
      : `<p><button class="enlace texto-rojo" data-accion="rem-anular" data-id="${esc(r.id)}">Anular este remito…</button></p>`) : ''}
  </div>`);
}

// ---------- Datos de demostración (solo entorno de prueba) ----------
async function supDemo() {
  panelMain(`<div class="panel-cab"><div><h1>Datos de demostración</h1>
      <p class="gris">Solo existe en el entorno de prueba. Escribe en la base <b>ot-cuadrillas-prueba</b>, nunca en la real.</p></div></div>
    <section class="tarjeta">
      <p>Carga un juego de datos <b>ficticio</b> para probar todas las pantallas: cuadrillas y OT en distintos estados, reclamos en el mapa,
        termografía, vehículos con la ITV en distintas situaciones, una muestra de herramientas, pértigas y pañol, y algunos remitos.
        Los nombres de personas, patentes y teléfonos son inventados.</p>
      <p class="chico gris">Volver a cargar pisa los datos de demostración con los originales. Vaciar borra todo lo que haya en la base de prueba
        (incluido lo que hayas creado probando), menos tu usuario y los usuarios que no sean de demostración.</p>
      <div class="fila-esp" style="justify-content:flex-start;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primario" data-accion="demo-cargar">Cargar datos de demostración</button>
        <button class="btn btn-peligro" data-accion="demo-vaciar">Vaciar la base de prueba</button>
      </div>
      <p class="chico" data-demo-estado>Contando lo que hay en la base…</p>
    </section>`);
  pintarEstadoDemo();
}
async function pintarEstadoDemo(texto) {
  const el = document.querySelector('[data-demo-estado]'); if (!el) return;
  if (texto) { el.textContent = texto; return; }
  try {
    const n = await db.contarDemo();
    const total = Object.values(n).reduce((a, b) => a + b, 0);
    el.textContent = total ? 'En la base hay: ' + Object.entries(n).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · ') : 'La base de prueba está vacía.';
  } catch (err) { el.textContent = 'No se pudo leer la base de prueba: ' + err.message; }
}
async function accionDemo(cargar, boton) {
  if (!confirm(cargar ? '¿Cargar los datos de demostración en la base de prueba?' : '¿Vaciar la base de prueba? Se borra todo lo que hay, menos los usuarios reales.')) return;
  document.querySelectorAll('[data-accion^=demo-]').forEach(b => { b.disabled = true; });
  const original = boton.textContent;
  boton.textContent = cargar ? 'Cargando…' : 'Vaciando…';
  try {
    const n = await (cargar ? db.cargarDemo : db.vaciarDemo)((h, t) => pintarEstadoDemo(`${cargar ? 'Cargando' : 'Borrando'}… ${h} de ${t}`));
    toast(cargar ? `Datos de demostración cargados (${n} documentos)` : `Base de prueba vaciada (${n} documentos)`, 'ok');
  } catch (err) { toast(err.message, 'error'); }
  document.querySelectorAll('[data-accion^=demo-]').forEach(b => { b.disabled = false; });
  boton.textContent = original;
  pintarEstadoDemo();
}

// ---------- A cargo de ----------
function supCargo(ubic) {
  panelMain('<p class="nota">Cargando…</p>');
  cargarHerramientas(() => ubic ? pintarCargoDe(ubic) : pintarCargo());
}
function pintarCargo() {
  if (!document.getElementById('panel-main') || !listoHtas()) return;
  if (!S.invEq) return panelMain(sinDatosInv('herramientas'));
  const activas = todasHtas().filter(h => h.e !== 'BAJA');
  const por = new Map();
  activas.forEach(h => { const k = h.u || 'Sin ubicación'; por.set(k, (por.get(k) || 0) + 1); });
  const grupos = new Map();
  [...por.entries()].forEach(([u, n]) => { const g = partesUbicacion(u).grupo; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push([u, n]); });
  panelMain(`
    <div class="panel-cab"><div><h1>A cargo de…</h1><p class="gris">Qué herramientas tiene cada persona, depósito o taller (sin contar las bajas).</p></div></div>
    ${[...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([g, l]) => `
      <section class="tarjeta"><h2 class="sub-portal">${esc(g)}</h2><div class="cargo-grilla">
        ${l.sort((a, b) => b[1] - a[1]).map(([u, n]) => `<a class="cargo-item" href="#/sup/cargo/${encodeURIComponent(u)}"><span>${esc(partesUbicacion(u).lugar || g)}</span><b>${n}</b></a>`).join('')}
      </div></section>`).join('')}`);
}
function pintarCargoDe(ubic) {
  if (!document.getElementById('panel-main') || !listoHtas()) return;
  const lista = todasHtas().filter(h => h.u === ubic && h.e !== 'BAJA').sort((a, b) => (a.tipo || '').localeCompare(b.tipo || '') || a.c.localeCompare(b.c));
  const porTipo = new Map(); lista.forEach(h => { if (!porTipo.has(h.tipo)) porTipo.set(h.tipo, []); porTipo.get(h.tipo).push(h); });
  panelMain(`
    <a class="volver-portal" href="#/sup/cargo">‹ A cargo de…</a>
    <div class="panel-cab"><div><span class="etiqueta">${esc(partesUbicacion(ubic).grupo)}</span><h1>${esc(partesUbicacion(ubic).lugar || ubic)}</h1>
      <p class="gris">${lista.length} herramienta${lista.length === 1 ? '' : 's'} a cargo</p></div></div>
    ${[...porTipo.entries()].map(([t, l]) => `<section class="tarjeta"><h2 class="sub-portal">${esc(t)} · ${l.length}</h2>
      <ul class="cargo-lista">${l.map(h => `<li><a href="#/sup/inv/${encodeURIComponent(h.id)}"><b class="mono">${esc(h.c)}</b> ${esc(h.d)}</a> ${h.e !== 'OPERATIVO' ? chipEstadoHta(h.e) : ''}<span class="chico gris">${h.um && h.um.f ? 'desde ' + fechaAR(h.um.f) : ''}</span></li>`).join('')}</ul></section>`).join('')
      || '<div class="vacio"><strong>No tiene herramientas a cargo</strong></div>'}`);
}

// ---------- Afuera ----------
function supAfuera() {
  panelMain('<p class="nota">Cargando…</p>');
  cargarHerramientas(pintarAfuera);
}
function pintarAfuera() {
  if (!document.getElementById('panel-main') || !listoHtas()) return;
  if (!S.invEq) return panelMain(sinDatosInv('herramientas'));
  const lista = todasHtas().filter(htaAfuera).map(h => ({ ...h, dias: h.um && h.um.f ? diasDesde(h.um.f) : null }))
    .sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));
  const enRatRe = /^(RAT\s*-|Dpto\.? Redes)/i;
  const fuera = lista.filter(h => !enRatRe.test(h.u || '')), enRat = lista.filter(h => enRatRe.test(h.u || ''));
  const filas = l => `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Código</th><th>Herramienta</th><th>Dónde está</th><th>Estado</th><th>Desde</th></tr></thead><tbody>
    ${l.map(h => `<tr class="fila-click" data-accion="inv-abrir" data-id="${esc(h.id)}"><td class="negrita mono">${esc(h.c)}</td><td>${esc(h.d)}<br><span class="chico gris">${esc(h.um ? h.um.o || h.um.t : '')}</span></td>
      <td>${nombreUbic(h.u)}</td><td>${chipEstadoHta(h.e)}</td><td class="chico ${h.dias > 60 ? 'texto-rojo' : ''}">${h.um && h.um.f ? fechaAR(h.um.f) + '<br>' + textoAntiguedad(h.dias) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  panelMain(`
    <div class="panel-cab"><div><h1>Afuera y a reparar</h1><p class="gris">Herramientas en talleres, laboratorio u otras áreas, y las que esperan reparación. Las que llevan más de 60 días, en rojo.</p></div></div>
    <div class="kpis-portal"><div class="kpi-portal kpi-fijo"><span>Fuera de RAT</span><strong>${fuera.length}</strong></div><div class="kpi-portal kpi-fijo"><span>En RAT esperando reparación</span><strong>${enRat.length}</strong></div></div>
    <section><h2 class="sub-portal">Fuera de RAT</h2>${fuera.length ? filas(fuera) : '<p class="nota">No hay herramientas afuera.</p>'}</section>
    <section><h2 class="sub-portal">En RAT, a reparar</h2>${enRat.length ? filas(enRat) : '<p class="nota">No hay herramientas esperando reparación.</p>'}</section>`);
}

// ---------- Pértigas ----------
function supPertigas() {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharInv('pertigas', d => { S.invPt = d ? (d.lista || []).map(x => ({ ...x, tipo: 'PÉRTIGAS', pertiga: true })) : null; S.invPtAct = d; pintarPertigas(); }));
}
function pintarPertigas() {
  if (!document.getElementById('panel-main')) return;
  if (!S.invPt) return panelMain(sinDatosInv('pértigas'));
  const lista = S.invPt.filter(p => p.e !== 'BAJA').map(p => ({ ...p, ens: estadoEnsayo(p.vto) }));
  const orden = { vencida: 0, por_vencer: 1, sin_ensayo: 2, vigente: 3 };
  lista.sort((a, b) => orden[a.ens.cat] - orden[b.ens.cat] || (a.ens.dias ?? 9999) - (b.ens.dias ?? 9999));
  const n = c => lista.filter(p => p.ens.cat === c).length;
  const k = (c, t, col, fon) => `<div class="kpi-portal kpi-fijo" style="--c:${col};--f:${fon}"><span>${t}</span><strong style="color:${col}">${n(c)}</strong></div>`;
  panelMain(`
    <div class="panel-cab"><div><h1>Pértigas</h1><p class="gris">Ensayos del laboratorio de la UNC y su vencimiento (un año).${fechaActualizado(S.invPtAct) ? '<br><span class="chico">Actualizado ' + fechaActualizado(S.invPtAct) + '</span>' : ''}</p></div></div>
    <div class="kpis-portal">${k('vencida', 'Ensayo vencido', '#C62828', '#FDECEC')}${k('por_vencer', 'Vence en 30 días', '#B45309', '#FFF3DC')}${k('vigente', 'Vigentes', '#1E7B4F', '#E3F3EA')}${k('sin_ensayo', 'Sin ensayo', '#5F6B66', '#EEF1EF')}</div>
    <div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Código</th><th>Pértiga</th><th>Dónde está</th><th>Estado</th><th>Ensayo</th></tr></thead><tbody>
      ${lista.map(p => `<tr class="fila-click" data-accion="inv-abrir" data-id="${esc(p.id)}"><td class="negrita mono">${esc(p.c)}</td><td>${esc(p.d)}<br><span class="chico gris">${esc(p.det)}</span></td>
        <td>${nombreUbic(p.u)}</td><td>${chipEstadoHta(p.e)}</td><td>${chip(p.ens.texto, p.ens.color, p.ens.fondo)}${p.fe ? `<br><span class="chico gris">Ensayada ${fechaAR(p.fe)}</span>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`);
}

// ---------- Pañol ----------
function supPanol() {
  panelMain('<p class="nota">Cargando el pañol…</p>');
  S.subs.push(db.escucharInv('panol', d => { S.panol = d; pintarPanol(); }));
}
function pintarPanol() {
  if (!document.getElementById('panel-main')) return;
  const d = S.panol;
  if (!d) return panelMain(sinDatosInv('stock del pañol'));
  const f = S.panolFiltro || (S.panolFiltro = { q: '', cat: '', bajos: false, vista: 'stock' });
  const cats = [...new Set(d.stock.map(x => x.cat).filter(Boolean))].sort();
  const bajo = x => x.min != null && x.st != null && x.st < x.min;
  const q = f.q.trim().toLowerCase();
  const stock = d.stock.filter(x => (!f.cat || x.cat === f.cat) && (!f.bajos || bajo(x)) && (!q || [x.m, x.d, x.ub].join(' ').toLowerCase().includes(q)));
  const movs = (d.movs || []).filter(m => !q || [m.m, m.d, m.a, m.div, m.o].join(' ').toLowerCase().includes(q));
  const nBajos = d.stock.filter(bajo).length;
  panelMain(`
    <div class="panel-cab"><div><h1>Pañol</h1><p class="gris">Stock de insumos y herrajes según Gestión de Stock - Pañol${d.planilla === '1P_Q1Ubhf9WvXBo3vyZRi30zeAoe8aNgFRu6Jb2X860U' ? ' <b class="texto-naranja">(copia de prueba)</b>' : ''}. Las entradas y salidas las carga el encargado de pañol.${fechaActualizado(d) ? '<br><span class="chico">Actualizado ' + fechaActualizado(d) + '</span>' : ''}</p></div>
      <a class="btn btn-secundario" href="${linkHoja(d.planilla)}" target="_blank" rel="noopener">Abrir planilla ↗</a></div>
    <div class="kpis-portal"><div class="kpi-portal kpi-fijo"><span>Artículos</span><strong>${d.stock.length}</strong></div>
      <button class="kpi-portal ${f.bajos ? 'activo' : ''}" data-accion="panol-bajos" style="--c:#C62828;--f:#FDECEC"><span>Bajo el mínimo</span><strong>${nBajos}</strong></button>
      <div class="kpi-portal kpi-fijo"><span>Movimientos registrados</span><strong>${d.nMovs || 0}</strong></div></div>
    <div class="av-controles">
      <div class="segmentado"><button class="${f.vista === 'stock' ? 'activo' : ''}" data-accion="panol-vista" data-valor="stock">Stock</button><button class="${f.vista === 'movs' ? 'activo' : ''}" data-accion="panol-vista" data-valor="movs">Últimos movimientos</button></div>
      <input type="search" data-filtro-panol="q" placeholder="Buscar matrícula, artículo, persona…" value="${esc(f.q)}">
      ${f.vista === 'stock' ? `<select data-filtro-panol="cat"><option value="">Todos los rubros</option>${cats.map(c => `<option ${f.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
    </div>
    ${f.vista === 'stock' ? `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Matrícula</th><th>Artículo</th><th>Rubro</th><th class="num">Stock</th><th class="num">Mínimo</th><th>Ubicación</th></tr></thead><tbody>
      ${stock.map(x => `<tr class="${bajo(x) ? 'fila-alerta' : ''}"><td class="mono">${esc(x.m)}</td><td>${esc(x.d)}</td><td class="chico">${esc(x.cat)}</td>
        <td class="num negrita ${bajo(x) ? 'texto-rojo' : ''}">${x.st ?? '—'} <span class="chico gris">${esc(x.un)}</span></td><td class="num chico">${x.min ?? '—'}</td><td class="chico">${esc(x.ub)}</td></tr>`).join('')
        || '<tr><td colspan="6" class="nota">Nada coincide con el filtro.</td></tr>'}</tbody></table></div>`
    : `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Fecha</th><th>Artículo</th><th>Tipo</th><th class="num">Cantidad</th><th>Entregado a</th><th>Observaciones</th></tr></thead><tbody>
      ${movs.map(m => `<tr><td class="chico">${m.f ? fechaAR(m.f) : ''} ${esc(m.h)}</td><td><span class="mono chico">${esc(m.m)}</span><br>${esc(m.d)}</td>
        <td>${chip(m.t || '—', /entrada/i.test(m.t) ? '#1E7B4F' : '#B45309', /entrada/i.test(m.t) ? '#E3F3EA' : '#FFF3DC')}</td><td class="num negrita">${m.q ?? ''}</td>
        <td class="chico">${esc([m.a, m.div].filter(Boolean).join(' · '))}</td><td class="chico gris">${esc([m.rem && 'Remito ' + m.rem, m.o].filter(Boolean).join(' · '))}</td></tr>`).join('')
        || '<tr><td colspan="6" class="nota">Sin movimientos.</td></tr>'}</tbody></table></div>`}`);
}

// ---------- Remitos históricos ----------
function itemRemitoHist(r) {
  return `<li class="rh-item"><div class="rh-cab"><strong>${esc(r.dest || r.hoja)}</strong><span class="chico gris">${r.f ? fechaAR(r.f) : 'sin fecha'} · ${esc(r.hoja)}</span></div>
    ${r.nom ? `<div class="chico">${esc(r.nom)}</div>` : ''}
    <ul class="rh-arts">${r.i.map(i => `<li><b>${esc(i.q || '')}</b> ${esc(i.d)} ${(i.c || []).map(c => `<a class="chip-portal" style="--c:#0B5D44;--f:#E3F3EA" href="#/sup/inv/${encodeURIComponent(idHta(c))}">${esc(c)}</a>`).join(' ')}</li>`).join('')}</ul>
    ${r.n ? `<div class="chico gris">${esc(r.n)}</div>` : ''}</li>`;
}
function supRemitosHist() {
  panelMain('<p class="nota">Cargando los remitos…</p>');
  S.subs.push(db.escucharRemitosHist(l => { S.remHist = l; pintarRemitosHist(); }, err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}
function pintarRemitosHist() {
  if (!document.getElementById('panel-main') || !S.remHist) return;
  const f = S.rhFiltro || (S.rhFiltro = { q: '', anio: '' });
  const todos = S.remHist.slice().sort((a, b) => (b.f || '').localeCompare(a.f || ''));
  const anios = [...new Set(todos.map(r => r.anio))].sort().reverse();
  const q = f.q.trim().toLowerCase();
  const lista = todos.filter(r => (!f.anio || r.anio === f.anio) && (!q || [r.dest, r.nom, r.hoja, r.n, ...r.i.map(i => i.d)].join(' ').toLowerCase().includes(q)));
  const MAX = 150;
  const importar = esDueno() ? `<label class="btn btn-secundario">Importar archivo de remitos…<input type="file" accept=".json,application/json" data-importar-remitos hidden></label>` : '';
  panelMain(`
    <div class="panel-cab"><div><h1>Remitos históricos</h1><p class="gris">${todos.length} remitos de la planilla "Remito Tipo Materiales" (solo consulta).</p></div>${importar}</div>
    ${todos.length ? `<div class="av-controles">
      <input type="search" data-filtro-rh="q" placeholder="Buscar persona, destino, artículo, código…" value="${esc(f.q)}">
      <select data-filtro-rh="anio"><option value="">Todos los años</option>${anios.map(a => `<option value="${a}" ${f.anio === a ? 'selected' : ''}>${a === 'sin-fecha' ? 'Sin fecha' : a}</option>`).join('')}</select></div>
      <p class="chico gris">${lista.length} remito${lista.length === 1 ? '' : 's'}${lista.length > MAX ? `; se muestran los ${MAX} más recientes` : ''}.</p>
      <ul class="rh-lista">${lista.slice(0, MAX).map(itemRemitoHist).join('')}</ul>`
    : `<div class="vacio"><strong>Todavía no se importaron los remitos históricos</strong><span>${esDueno() ? 'Tocá "Importar archivo de remitos…" y elegí el archivo remitos-historicos.json.' : 'Los importa el administrador.'}</span></div>`}`);
}

// Poda peligrosa de todas las zonas, leída de la app de poda (solo lectura)
function supPeligrosa() {
  const pintar = tramos => {
    const lista = podaPeligrosaDe(tramos);
    const n = lista.reduce((a, x) => a + x.vanos.length, 0);
    const porEstado = PODA_PELIGROSA.map(e => ({ ...e, n: lista.reduce((a, x) => a + x.vanos.filter(v => v.estado === e.id).length, 0) }));
    const zonas = [...new Set(lista.map(x => x.t.zona || 'Sin zona'))];
    panelMain(`
      <div class="panel-cab"><div><h1>Poda peligrosa${n ? ' · ' + n + ' vano' + (n === 1 ? '' : 's') : ''}</h1>
        <p class="gris">Vanos en poda cerca, muy cerca y en altura de todas las zonas, según la app de poda.${puede('appPoda') ? ' Tocá un tramo para verlo en la app de poda.' : ''}</p></div></div>
      ${n ? `<div class="pel-resumen">${porEstado.map(e => `<span class="pel-chip" style="--c:${e.color}"><b>${e.n}</b> ${esc(e.corto)}</span>`).join('')}</div>`
        : '<div class="vacio"><strong>No hay poda peligrosa</strong><span>Ningún vano de poda está en cerca, muy cerca o en altura.</span></div>'}
      ${zonas.map(z => {
        const deZona = lista.filter(x => (x.t.zona || 'Sin zona') === z);
        return `
        <section class="pel-zona">
          <h2>${esc(z)} · ${deZona.reduce((a, x) => a + x.vanos.length, 0)} vano${deZona.reduce((a, x) => a + x.vanos.length, 0) === 1 ? '' : 's'}</h2>
          <div class="pel-grilla">
          ${deZona.map(({ t, vanos }) => `
            ${puede('appPoda')
              ? `<a class="tarjeta pel-tramo" href="${URL_APP_PODA}#/t/${encodeURIComponent(t.id)}/peligrosa" target="_blank" rel="noopener">`
              : '<div class="tarjeta pel-tramo pel-sin-link">'}
              <div class="fila-esp"><strong>Tramo ${esc(t.tramoTxt || t.tramo)}</strong><span class="chico gris">${vanos.length} vano${vanos.length === 1 ? '' : 's'}${puede('appPoda') ? ' ↗' : ''}</span></div>
              <span class="chico">${esc(t.linea)}</span>
              <span class="pel-vanos">${vanos.map(v => {
                const e = PODA_PELIGROSA.find(x => x.id === v.estado);
                return `<span class="pel-chip" style="--c:${e.color}"><b>${esc(v.v)}</b> ${esc(e.corto)}${v.fecha ? ' · ' + fechaAR(v.fecha).slice(0, 5) : ''}${v.empresa ? ' · ' + esc(v.empresa) : ''}</span>`;
              }).join('')}</span>
            ${puede('appPoda') ? '</a>' : '</div>'}`).join('')}
          </div>
        </section>`;
      }).join('')}`);
  };
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPodaTramos(pintar, err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

const panelMain = html => { const m = document.getElementById('panel-main'); if (m) m.innerHTML = html; };

function supOts() {
  const un = db.escucharTodasLasOts(ots => {
    const abiertas = ots.filter(o => o.estado !== 'cerrada');
    const cerradas = ots.filter(o => o.estado === 'cerrada');
    const fila = ot => {
      const a = avanceOT(ot);
      return `<tr>
        <td class="mono negrita">${esc(ot.nro)}${resumenPrivados(ot).conflicto ? '<br><span class="etiqueta-proceso" title="Poda privada de más de una empresa o mes">⚠ Poda privada</span>' : ''}</td>
        <td>${esc(ot.linea)}</td>
        <td>${esc(ot.cuadrilla)}</td>
        <td>${fechaAR(ot.fechaEmision)}</td>
        <td><div class="fila-chica">${a.hechos}/${a.total} ${barraAvance(ot)}</div><div class="chips">${chipsJornadas(ot)}</div></td>
        <td class="acciones">
          <a class="btn btn-chico" href="#/ot/${esc(ot.id)}">Abrir</a>
          <button class="btn btn-chico" data-accion="pdf" data-id="${esc(ot.id)}">PDF</button>
          ${ot.estado === 'cerrada'
            ? `<button class="btn btn-chico" data-accion="estado-ot" data-id="${esc(ot.id)}" data-valor="abierta">Reabrir</button>`
            : `<button class="btn btn-chico" data-accion="estado-ot" data-id="${esc(ot.id)}" data-valor="cerrada">Cerrar</button>`}
        </td></tr>`;
    };
    const tabla = (lista) => `<div class="tabla-caja"><table class="tabla">
      <thead><tr><th>Nro.</th><th>Línea</th><th>Cuadrilla</th><th>Emitida</th><th>Avance</th><th><span class="sr">Acciones</span></th></tr></thead>
      <tbody>${lista.map(fila).join('')}</tbody></table></div>`;
    S.listaOts = ots;
    panelMain(`
      <div class="panel-cab"><h1>Órdenes de trabajo</h1><a class="btn btn-primario" href="#/sup/emitir">Emitir OT</a></div>
      <h2>Abiertas (${abiertas.length})</h2>
      ${abiertas.length ? tabla(abiertas) : '<p class="nota">No hay OT abiertas.</p>'}
      <h2>Cerradas (${cerradas.length})</h2>
      ${cerradas.length ? tabla(cerradas) : '<p class="nota">Todavía no hay OT cerradas.</p>'}`);
  }, err => panelMain(`<p class="error">No se pudieron leer las OT: ${esc(err.message)}</p>`));
  S.subs.push(un);
}

async function supEmitir(recargar = false) {
  if (!S.reclamos || recargar) {
    panelMain('<p class="nota">Leyendo reclamos pendientes…</p>');
    try {
      const todos = await db.reclamosPendientes();
      S.reclamos = todos.filter(r => !excluidoDeOT(r));
      S.excluidos = todos.length - S.reclamos.length;
    } catch (e) {
      panelMain(`<p class="error">No se pudieron leer los reclamos: ${esc(e.message)}</p>`);
      return;
    }
  }
  if (!S.usuarios) { try { S.usuarios = await db.listarUsuarios(); } catch (_) { S.usuarios = []; } }
  pintarEmitir();
}

function pintarEmitir() {
  const porLinea = {};
  for (const r of S.reclamos) (porLinea[r.linea] = porLinea[r.linea] || []).push(r);
  const lineas = Object.keys(porLinea).sort((a, b) => a.localeCompare(b, 'es'));
  if (!S.lineaElegida || !porLinea[S.lineaElegida]) S.lineaElegida = lineas[0] || '';
  const orden = Object.fromEntries(CATEGORIAS_OT.map((c, i) => [c, i]));
  const lista = (porLinea[S.lineaElegida] || []).slice().sort((a, b) =>
    (orden[categoriaOT(a.categoria)] - orden[categoriaOT(b.categoria)]) || compararPiquetes(a.piquete, b.piquete));
  if (!S.elegidos || S.elegidosLinea !== S.lineaElegida) {
    S.elegidos = new Set(lista.filter(r => !r.otNro).map(r => r.id));
    S.prioritarios = new Set();
    S.elegidosLinea = S.lineaElegida;
  }
  const cuadrillas = [...new Set((S.usuarios || []).map(u => u.cuadrilla).filter(Boolean))];
  const { nro, secuencia } = db.proximoNroOT(S.config.ultimaSecuencia);
  S.secuenciaSugerida = secuencia;
  const relevo = textoRelevamiento(lista.filter(r => S.elegidos.has(r.id)));

  panelMain(`
    <div class="panel-cab"><div><h1>Emitir orden de trabajo</h1><p class="gris">Elegí la línea, revisá los reclamos pendientes y ajustá el texto que va a la OT.</p></div>
      <button class="btn" data-accion="recargar-reclamos">Actualizar reclamos</button></div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        <label>Línea
          <select data-cambio="linea">${lineas.map(l => `<option ${l === S.lineaElegida ? 'selected' : ''} value="${esc(l)}">${esc(l)} (${porLinea[l].length})</option>`).join('')}</select>
        </label>
        ${lista.length ? `
        <div class="tabla-caja"><table class="tabla">
          <thead><tr><th><input type="checkbox" data-cambio="todos" aria-label="Incluir todos" ${lista.every(r => S.elegidos.has(r.id)) ? 'checked' : ''}></th><th>Piquete</th><th>Categoría</th><th>Prioridad</th><th title="La cuadrilla lo ve destacado para hacerlo primero">Prioritario</th><th>Observación del relevamiento</th><th>Texto en la OT</th></tr></thead>
          <tbody>${lista.map(r => `<tr>
            <td><input type="checkbox" data-cambio="elegir" data-rid="${esc(r.id)}" aria-label="Incluir ${esc(textoPiquete(r.piquete))}" ${S.elegidos.has(r.id) ? 'checked' : ''}></td>
            <td class="mono negrita">${esc(textoPiquete(r.piquete))}${r.otNro ? `<br><span class="etiqueta-ot">En OT ${esc(r.otNro)}</span>` : ''}${r.estado === 'En proceso' ? `<br><span class="etiqueta-proceso">En proceso</span>` : ''}</td>
            <td>${esc(r.categoria)}</td>
            <td><span class="prio" style="background:${fondoPrioridad(r.prioridad)}">${esc(r.prioridad || '-')}</span></td>
            <td class="centrado"><input type="checkbox" class="check-prio" data-cambio="prio" data-rid="${esc(r.id)}" aria-label="Prioritario ${esc(textoPiquete(r.piquete))}" ${S.prioritarios.has(r.id) ? 'checked' : ''}></td>
            <td class="gris">${esc(r.observacion)}<br><span class="chico">${esc(r.fecha)} · ${esc(r.responsable)}</span></td>
            <td><input class="texto-ot" data-cambio="texto" data-rid="${esc(r.id)}" value="${esc(r.textoOT || textoInicialOT(r.categoria, r.observacion))}" aria-label="Texto en la OT para ${esc(textoPiquete(r.piquete))}"></td>
          </tr>`).join('')}</tbody></table></div>
        <p class="nota">El texto editado se guarda solo. La observación original del relevamiento no se modifica.</p>
        ${S.excluidos ? `<p class="nota">No se muestran ${S.excluidos} reclamos (de todas las líneas) cuya observación es solo una ubicación o "Sin observaciones": no son trabajos para la OT.</p>` : ''}`
        : '<p class="nota">No hay reclamos pendientes.</p>'}
      </section>
      <form class="tarjeta lateral" data-form="emitir">
        <h2>Nueva OT</h2>
        <p class="fila-esp"><span class="gris">Trabajos incluidos</span><strong data-elegidos>${S.elegidos.size}</strong></p>
        <p class="fila-esp"><span class="gris">Prioritarios</span><strong data-prioritarios>${S.prioritarios.size}</strong></p>
        <label>Número de OT<input name="nro" required value="${esc(nro)}" class="mono"></label>
        <label>Código de línea<input name="codigo" value="${esc(codigoDeLinea(S.config, S.lineaElegida))}" placeholder="ej.: 66FP17" class="mono"></label>
        <label>Cuadrilla <span class="gris chico">(a quién se asigna; no se imprime en la OT)</span><input name="cuadrilla" required list="lista-cuadrillas" placeholder="ej.: RAT TcT/TsT"></label>
        <datalist id="lista-cuadrillas">${cuadrillas.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <label>Encargado 1<input name="enc1"></label>
        <label>Encargado 2<input name="enc2"></label>
        <label>Relevador (fecha del relevamiento)<input name="relevo" value="${esc(relevo)}" placeholder="ej.: Juarez P. (20/10/2026)"></label>
        <label>Observación / pendientes<textarea name="obs" rows="2"></textarea></label>
        <button class="btn btn-primario btn-grande" type="submit">Emitir y enviar a la cuadrilla</button>
      </form>
    </div>`);
}

async function supUsuarios() {
  try { S.usuarios = await db.listarUsuarios(); } catch (e) { panelMain(`<p class="error">${esc(e.message)}</p>`); return; }
  const cuadrillas = [...new Set(S.usuarios.map(u => u.cuadrilla).filter(Boolean))];
  panelMain(`
    <div class="panel-cab"><h1>Usuarios</h1></div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        ${S.usuarios.length ? `<div class="tabla-caja"><table class="tabla">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Cuadrilla</th><th>Acciones</th></tr></thead>
          <tbody>${S.usuarios.map(u => {
            const admin = esCuentaAdmin(u), yo = u.id === S.user.uid;
            return `<tr class="${u.activo === false ? 'fila-inactiva' : ''}">
            <td class="negrita">${esc(u.nombre)}${u.activo === false ? ' <span class="chico gris">(desactivado)</span>' : ''}${u.rol === 'supervisor' && !admin && permisosLimitados(u) ? ' <span class="etiqueta-limitado">Acceso limitado</span>' : ''}</td><td class="mono">${esc(u.usuario)}</td>
            <td>${u.rol === 'supervisor' ? 'Supervisor' : u.rol === 'inspector' ? 'Inspector de poda' : 'Operario'}</td><td>${esc(u.cuadrilla)}</td>
            <td><div class="acciones-usr">${admin ? '<span class="chico gris">Administrador</span>' : `
              <button class="btn btn-chico" data-accion="activo" data-uid="${esc(u.id)}" data-valor="${u.activo === false ? '1' : '0'}">${u.activo === false ? 'Reactivar' : 'Desactivar'}</button>
              <button class="btn btn-chico" data-accion="usr-clave" data-uid="${esc(u.id)}">Contraseña</button>
              ${esDueno() && u.rol === 'supervisor' ? `<button class="btn btn-chico" data-accion="usr-permisos" data-uid="${esc(u.id)}">Permisos</button>` : ''}
              ${yo ? '' : `<button class="btn btn-chico btn-peligro" data-accion="usr-eliminar" data-uid="${esc(u.id)}">Eliminar</button>`}`}
            </div></td>
          </tr>`; }).join('')}</tbody></table></div>` : '<p class="nota">Todavía no hay usuarios. Creá el primero con el formulario.</p>'}
      </section>
      ${S.usrClave ? hojaClave(S.usuarios.find(u => u.id === S.usrClave)) : ''}
      ${S.usrPermisos && esDueno() ? hojaPermisos(S.usuarios.find(u => u.id === S.usrPermisos)) : ''}
      <form class="tarjeta lateral" data-form="usuario">
        <h2>Nuevo usuario</h2>
        <label>Nombre y apellido<input name="nombre" required placeholder="ej.: Gustavo Rojo"></label>
        <label>Usuario (para ingresar)<input name="usuario" required autocapitalize="none" spellcheck="false" placeholder="ej.: rojo.g" pattern="[a-z0-9._-]+"></label>
        <label>Contraseña (mínimo 6 caracteres)<input name="clave" required minlength="6"></label>
        <label>Rol<select name="rol"><option value="operario">Operario</option><option value="supervisor">Supervisor</option><option value="inspector">Inspector de poda</option></select></label>
        <label>Cuadrilla<input name="cuadrilla" list="lista-cuadrillas2" placeholder="ej.: RAT TcT/TsT"></label>
        <datalist id="lista-cuadrillas2">${cuadrillas.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <button class="btn btn-primario btn-grande" type="submit">Crear usuario</button>
        <p class="nota">El operario ingresa con el usuario y la contraseña. Anotáselos: la contraseña no se puede volver a ver (si se la olvida, le ponés una nueva con "Contraseña").</p>
      </form>
    </div>`);
}

const esCuentaAdmin = u => String(u.usuario || '').toLowerCase() === CORREO_ADMIN ||
  (u.id === S.user.uid && String(S.user.email || '').toLowerCase() === CORREO_ADMIN);

const permisosLimitados = u => !!(u.permisos && ((u.permisos.ocultos || []).length || (u.permisos.planillasOcultas || []).length || (u.permisos.habilitados || []).length));

/** Permisos de un supervisor: qué partes del panel y qué planillas ve (solo la cuenta de administrador). */
function hojaPermisos(u) {
  if (!u) return '';
  const ocultos = (u.permisos && u.permisos.ocultos) || [];
  const plOcultas = (u.permisos && u.permisos.planillasOcultas) || [];
  const habilitados = (u.permisos && u.permisos.habilitados) || [];
  const casilla = (nombre, valor, texto, marcado) =>
    `<label class="casilla"><input type="checkbox" name="${nombre}" value="${esc(valor)}" ${marcado ? 'checked' : ''}><span>${texto}</span></label>`;
  const planillas = S.config.planillas || [];
  return `
  <div class="velo velo-fijo" data-accion="usr-permisos-cerrar">
    <form class="hoja hoja-permisos" role="dialog" aria-modal="true" aria-label="Permisos" data-form="usr-permisos" data-accion="nada">
      <div><span class="etiqueta">Permisos del panel</span><strong class="hoja-pq">${esc(u.nombre)}</strong><span class="chico gris">Tildado = lo ve. Lo que destildes desaparece de su menú.</span></div>
      <div class="grupos-permisos">
        ${PERMISOS_PANEL.map(g => `
          <fieldset><legend>${g.grupo}</legend>
            ${g.items.map(([k, t]) => casilla('ver', k, esc(t), PERMISOS_OPT_IN.includes(k) ? habilitados.includes(k) : !ocultos.includes(k))).join('')}
            ${g.grupo === 'Planillas' ? (planillas.length
              ? planillas.map(p => casilla('planilla', p.id || p.url, `${esc(p.nombre)} <span class="chico gris">(link)</span>`, !plOcultas.includes(p.id) && !plOcultas.includes(p.url))).join('')
              : '<span class="chico gris">Todavía no hay planillas cargadas.</span>') : ''}
          </fieldset>`).join('')}
      </div>
      <div class="fila-esp"><button class="enlace" type="button" data-accion="perm-todo">Marcar todo</button><button class="enlace" type="button" data-accion="perm-nada">Desmarcar todo</button></div>
      <p class="nota">Se aplica al instante, aunque esté usando la app. Las planillas igual dependen de los permisos de Google Drive.</p>
      <button class="btn btn-primario btn-grande" type="submit">Guardar permisos</button>
      <button class="btn btn-secundario" type="button" data-accion="usr-permisos-cerrar">Cancelar</button>
    </form>
  </div>`;
}

function hojaClave(u) {
  if (!u) return '';
  return `
  <div class="velo velo-fijo" data-accion="usr-clave-cerrar">
    <form class="hoja" role="dialog" aria-modal="true" aria-label="Cambiar contraseña" data-form="usr-clave" data-accion="nada">
      <div><span class="etiqueta">Cambiar contraseña</span><strong class="hoja-pq">${esc(u.nombre)}</strong><span class="chico gris mono">${esc(u.usuario)}</span></div>
      <label>Contraseña nueva (mínimo 6 caracteres)<input name="clave" required minlength="6" autocomplete="new-password" spellcheck="false"></label>
      <p class="nota">Pasásela a ${esc(u.nombre)}. Si tenía la app abierta en otro equipo, va a tener que ingresar de nuevo con la contraseña nueva.</p>
      <button class="btn btn-primario btn-grande" type="submit">Guardar contraseña</button>
      <button class="btn btn-secundario" type="button" data-accion="usr-clave-cerrar">Cancelar</button>
    </form>
  </div>`;
}

// Links a planillas: se ven en el menú "Planillas" del panel
function supPlanillas() {
  const lista = S.config.planillas || [];
  const ed = S.planillaEdit; // índice que se está editando (o null)
  const actual = ed != null ? lista[ed] : null;
  panelMain(`
    <div class="panel-cab"><div><h1>Planillas</h1>
      <p class="gris">Links que aparecen en el menú "Planillas" del panel. Se abren en una pestaña nueva. Solo los ve el administrador.</p></div></div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        ${lista.length ? `<div class="lista-planillas">${lista.map((p, i) => `
          <div class="fila-planilla ${ed === i ? 'editando' : ''}">
            <div class="fila-planilla-texto"><strong>${esc(p.nombre)}</strong><a class="chico" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></div>
            <div class="acciones-usr">
              <button class="btn btn-chico" data-accion="pl-subir" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
              <button class="btn btn-chico" data-accion="pl-bajar" data-i="${i}" ${i === lista.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
              <button class="btn btn-chico" data-accion="pl-editar" data-i="${i}">Editar</button>
              <button class="btn btn-chico btn-peligro" data-accion="pl-borrar" data-i="${i}">Borrar</button>
            </div>
          </div>`).join('')}</div>`
        : '<div class="vacio"><strong>Todavía no hay planillas</strong><span>Agregá la primera con el formulario.</span></div>'}
      </section>
      <form class="tarjeta lateral" data-form="planilla">
        <h2>${actual ? 'Editar planilla' : 'Agregar planilla'}</h2>
        <label>Nombre<input name="nombre" required maxlength="60" placeholder="ej.: OT Cuadrillas" value="${esc(actual ? actual.nombre : '')}"></label>
        <label>Link<input name="url" required inputmode="url" placeholder="https://docs.google.com/spreadsheets/…" value="${esc(actual ? actual.url : '')}"></label>
        <button class="btn btn-primario btn-grande" type="submit">${actual ? 'Guardar cambios' : 'Agregar'}</button>
        ${actual ? '<button class="btn btn-secundario" type="button" data-accion="pl-cancelar">Cancelar</button>' : ''}
        <p class="nota">Copiá el link desde la barra del navegador con la planilla abierta. Quien la abra necesita tener permiso en Google Drive.</p>
      </form>
    </div>`);
}

function supOpciones() {
  const on = S.config.tachadoPodaPrivada;
  const c = S.config.tachadoPodaPrivadaCambio;
  panelMain(`
    <div class="panel-cab"><h1>Opciones</h1></div>
    <div class="tarjeta angosta">
      <div class="fila-esp"><strong>Tachar en las OT la poda que certifican los inspectores</strong>
        <span class="estado ${on ? 'estado-cert' : ''}">${on ? 'Activado' : 'Desactivado'}</span></div>
      <p class="gris">${on
        ? 'Cuando un inspector certifica un vano en la app de poda, el reclamo de poda de ese vano se cierra como "Realizado (privado)" y en la OT de la cuadrilla aparece tachado en negro con la empresa.'
        : 'La certificación de los inspectores no toca las OT: la cuadrilla ve esos trabajos como pendientes y los marca ella. Los reclamos que estaban tachados vuelven a su estado anterior en la próxima sincronización de la planilla APP_Poda (hasta 15 minutos).'}</p>
      ${c && c.fecha ? `<p class="chico gris">Último cambio: ${fechaAR(c.fecha.slice(0, 10))}${c.porNombre ? ' · ' + esc(c.porNombre) : ''}</p>` : ''}
      ${on
        ? `<button class="btn btn-peligro" data-accion="tachado-off">Desactivar y destachar todo</button>`
        : `<button class="btn btn-secundario" disabled title="La forma de volver a activarlo se define más adelante">Volver a activar · todavía no disponible</button>`}
    </div>`);
}

function supColores() {
  const cs = S.config.colores;
  panelMain(`
    <div class="panel-cab"><h1>Colores por período</h1></div>
    <form class="tarjeta angosta" data-form="colores">
      <p class="gris">Cada período de trabajo de una OT se tacha con un color: el primero con el 1, el segundo con el 2, y así hasta 5. Los días con menos de 3 días libres entre sí son el mismo período. La poda hecha por empresas privadas se tacha siempre en negro, así que no conviene usar negro acá.</p>
      ${[0, 1, 2, 3, 4].map(i => `<label class="fila-color">Período ${i + 1}<input type="color" name="c${i}" value="${esc(cs[i] || COLORES_DEFECTO[i])}"></label>`).join('')}
      <button class="btn btn-primario" type="submit">Guardar colores</button>
      <p class="nota">Cambiar un color modifica también el tachado de las OT ya emitidas.</p>
    </form>`);
}

// ---------------- Acciones ----------------

async function descargarPdf(id) {
  if (!esSup()) return toast('El PDF solo lo puede descargar el supervisor.', 'error');
  const ot = (S.ot && S.ot.id === id) ? S.ot : (S.listaOts || []).find(o => o.id === id);
  if (!ot) return toast('No se encontró la OT', 'error');
  try {
    toast('Generando PDF…');
    const { generarPdfOT } = await import('./pdf.js');
    // OT viejas sin relevador: se toma de sus reclamos
    let relevo = ot.relevo || ((ot.relevamientos || [])[0] || {}).texto || '';
    if (!relevo) { try { relevo = textoRelevamiento(await db.leerReclamos((ot.items || []).map(i => i.rid))); } catch (_) { /* sin dato */ } }
    const bytes = await generarPdfOT(ot, S.config.colores, { codigoLinea: codigoDeLinea(S.config, ot.linea), relevo });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    // Mientras el número de OT no esté definido, el archivo se nombra por línea y fecha de emisión
    a.download = (NRO_OT_PDF ? `OT ${ot.linea} - ${fechaAR(ot.fechaEmision).replace(/\//g, '-')}.pdf` : `OT ${ot.nro} - ${ot.linea}.pdf`)
      .replace(/[\\/:*?"<>|]/g, '-');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    console.error(e);
    toast('No se pudo generar el PDF. Si no hay señal y es la primera vez, probá con conexión.', 'error');
  }
}

app.addEventListener('click', async e => {
  const el = e.target.closest('[data-accion]');
  if (!el) return;
  const acc = el.dataset.accion;
  if (acc === 'nada') { e.stopPropagation(); return; }
  if (acc === 'demo-cargar' || acc === 'demo-vaciar') { accionDemo(acc === 'demo-cargar', el); return; }
  if (acc === 'tema') {
    try { localStorage.setItem('tema', temaActual() === 'oscuro' ? 'claro' : 'oscuro'); } catch (_) { /* sin almacenamiento */ }
    aplicarTema(); return;
  }
  // ---- Remitos ----
  if (acc === 'rn-tipo') {
    const t = tipoRemito(el.dataset.valor);
    S.rn.tipo = t.id; S.rn.estado = t.estado;
    if (t.ubic) S.rn.destino.ubic = t.ubic;
    el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('activo', b === el));
    const ay = document.querySelector('[data-rn-ayuda]'); if (ay) ay.textContent = t.ayuda;
    const su = document.querySelector('[data-rn="destino.ubic"]'); if (su) su.value = S.rn.destino.ubic;
    const se = document.querySelector('[data-rn="estado"]'); if (se) se.value = S.rn.estado;
    pintarItemsRN(); return;
  }
  if (acc === 'rn-add') {
    const k = el.dataset.k, v = el.dataset.v;
    if (k === 'hta') S.rn.items.push({ k, id: v });
    else if (k === 'panol') S.rn.items.push({ k, m: v, q: 1 });
    else S.rn.items.push({ k: 'libre', d: v, q: 1 });
    S.rn.q = '';
    const b = document.querySelector('[data-rn-buscar]'); if (b) { b.value = ''; b.focus(); }
    pintarResultadosRN(); pintarItemsRN(); return;
  }
  if (acc === 'rn-quitar') { S.rn.items.splice(Number(el.dataset.i), 1); pintarResultadosRN(); pintarItemsRN(); return; }
  if (acc === 'rn-emitir') { emitirRN(); return; }
  if (acc === 'rem-vista') { S.remFiltro.vista = el.dataset.valor; pintarRemitos(); return; }
  if (acc === 'rem-pdf') { const r = (S.remitos || []).find(x => x.id === el.dataset.id); if (r) descargarPdfRemito(r); return; }
  if (acc === 'rem-firmado') {
    const r = (S.remitos || []).find(x => x.id === el.dataset.id); if (!r) return;
    if (!confirm(`¿Marcar el remito ${r.nro} como firmado?\n\nHacelo cuando tengas la copia firmada.`)) return;
    db.marcarRemitoFirmado(r.id, { uid: S.user.uid, nombre: (S.perfil && S.perfil.nombre) || S.user.email })
      .then(() => toast('Remito marcado como firmado', 'ok')).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'rem-anular') { S.remAnular = el.dataset.id; pintarRemitos(); const t = document.querySelector('[data-rem-motivo]'); if (t) t.focus(); return; }
  if (acc === 'rem-anular-cancelar') { S.remAnular = null; pintarRemitos(); return; }
  if (acc === 'rem-anular-ok') {
    const t = document.querySelector('[data-rem-motivo]'); const motivo = t ? t.value.trim() : '';
    if (!motivo) { toast('Escribí el motivo de la anulación.', 'error'); if (t) t.focus(); return; }
    el.disabled = true; el.textContent = 'Anulando…';
    try { const r = await db.anularRemito(el.dataset.id, motivo); S.remAnular = null; toast(`Remito ${r.nro} anulado`, 'ok'); pintarRemitos(); }
    catch (err) { toast(err.message, 'error'); el.disabled = false; el.textContent = 'Anular remito'; }
    return;
  }
  if (acc === 'cerrar-hoja') {
    if (e.target.closest('.hoja') && el.classList.contains('velo')) return;
    S.seleccion = null; S.modoProceso = false; conservarScroll(pintarOt); return;
  }
  if (acc === 'proceso') { S.modoProceso = true; S.motivo = ''; conservarScroll(pintarOt); return; }
  if (acc === 'cancelar-proceso') { S.modoProceso = false; conservarScroll(pintarOt); return; }
  if (acc === 'motivo') {
    const ta = app.querySelector('[data-motivo]');
    if (ta) { ta.value = el.dataset.valor; S.motivo = ta.value; ta.focus(); }
    return;
  }
  if (acc === 'confirmar-proceso') {
    const ta = app.querySelector('[data-motivo]');
    const motivo = (ta ? ta.value : S.motivo || '').trim();
    if (!motivo) { toast('Escribí o elegí el motivo.', 'error'); return; }
    const ot = S.ot; const it = ot.items.find(x => x.rid === el.dataset.rid);
    S.seleccion = null; S.modoProceso = false; S.motivo = '';
    pend.agregar(ot.id, it.rid);
    db.marcarEnProceso(ot, it, hoyISO(), motivo, S.perfil)
      .catch(err => { pend.limpiar(ot.id); toast('No se pudo guardar: ' + err.message, 'error'); });
    conservarScroll(pintarOt);
    return;
  }
  if (acc === 'prioritario') {
    const valor = el.dataset.valor === '1';
    db.cambiarPrioritario(S.ot.id, el.dataset.rid, valor)
      .then(() => toast(valor ? 'Marcado como prioritario' : 'Prioridad quitada', 'ok'))
      .catch(err => toast(err.message, 'error'));
    S.seleccion = null; conservarScroll(pintarOt);
    return;
  }
  if (acc === 'reiniciar') { location.reload(); return; }
  if (acc === 'tachado-off') {
    if (!esSup()) return;
    if (!confirm('¿Desactivar el tachado de la poda que certifican los inspectores?\n\nLos reclamos que ya estaban tachados vuelven a su estado anterior y las cuadrillas los ven como pendientes. La forma de volver a activarlo se define más adelante.')) return;
    db.guardarTachadoPrivado(false, S.perfil)
      .then(() => toast('Tachado de poda privada desactivado', 'ok'))
      .catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'salir') { limpiarSubs(); iniciarRecordatorios(null); if (S.remSub) { S.remSub(); S.remSub = null; S.remitos = []; } S.rn = null; await db.salir(); location.hash = '#/'; return; }
  if (acc === 'inv-abrir') { navegar('#/sup/inv/' + encodeURIComponent(el.dataset.id)); return; }
  if (acc === 'inv-estado') { S.invFiltro.e = S.invFiltro.e === el.dataset.valor ? '' : el.dataset.valor; pintarInventario(); return; }
  if (acc === 'panol-bajos') { S.panolFiltro.bajos = !S.panolFiltro.bajos; pintarPanol(); return; }
  if (acc === 'panol-vista') { S.panolFiltro.vista = el.dataset.valor; pintarPanol(); return; }
  if (acc === 'rec-hecho') {
    const r = S.rec.find(x => x.id === el.dataset.id); if (!r) return;
    const hecho = !r.hecho;
    r.hecho = hecho; actualizarGlobos(); pintarRecordatorios();
    db.guardarRecordatorio(S.user.uid, r.id, { hecho, hechoEn: hecho ? new Date().toISOString() : '' }).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'rec-editar') { S.recEditando = el.dataset.id; pintarRecordatorios(); const i = document.querySelector('.rec-editando input[name=texto]'); if (i) i.focus(); return; }
  if (acc === 'rec-cancelar') { S.recEditando = null; pintarRecordatorios(); return; }
  if (acc === 'rec-borrar') {
    const r = S.rec.find(x => x.id === el.dataset.id); if (!r) return;
    if (!confirm(`¿Borrar el recordatorio "${r.texto}"?`)) return;
    S.rec = S.rec.filter(x => x.id !== r.id); actualizarGlobos(); pintarRecordatorios();
    db.borrarRecordatorio(S.user.uid, r.id).catch(err => toast('No se pudo borrar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'instalar' && S.instalar) { S.instalar.prompt(); S.instalar = null; refrescarAvisos(); return; }
  if (acc === 'filtro') { S.filtro = el.dataset.valor; conservarScroll(pintarOt); return; }
  if (acc === 'abrir') { S.seleccion = el.dataset.rid; S.modoProceso = false; conservarScroll(pintarOt); return; }
  if (acc === 'marcar' || acc === 'desmarcar') {
    const ot = S.ot; const it = ot.items.find(x => x.rid === el.dataset.rid);
    const hoy = hoyISO();
    S.seleccion = null;
    pend.agregar(ot.id, it.rid);
    const p = acc === 'marcar' ? db.marcarRealizado(ot, it, hoy, S.perfil) : db.desmarcar(ot, it);
    p.then(() => { /* el listener actualiza la vista */ })
      .catch(err => { pend.limpiar(ot.id); toast('No se pudo guardar: ' + err.message, 'error'); });
    conservarScroll(pintarOt);
    if (acc === 'marcar' && navigator.vibrate) navigator.vibrate(30);
    return;
  }
  if (acc === 'pdf') return descargarPdf(el.dataset.id);
  if (acc === 'confirmar-privado' || acc === 'descartar-privado') {
    const r = (S.revisar || []).find(x => x.id === el.dataset.rid);
    if (!r) return;
    el.disabled = true;
    try {
      if (acc === 'confirmar-privado') {
        const msg = await db.confirmarPrivado(r, r.candidatos[Number(el.dataset.i)], S.perfil);
        toast(msg || 'Reclamo cerrado y tachado en la OT', 'ok');
      } else {
        await db.descartarRevisar(r, S.perfil);
        toast('Queda pendiente para la cuadrilla', 'ok');
      }
    } catch (err) { el.disabled = false; toast('No se pudo guardar: ' + err.message, 'error'); }
    return;
  }
  if (acc === 'estado-ot') {
    const cerrar = el.dataset.valor === 'cerrada';
    if (cerrar && !confirm('¿Cerrar la OT? La cuadrilla ya no podrá marcar trabajos.')) return;
    try { await db.cambiarEstadoOt(el.dataset.id, el.dataset.valor); toast(cerrar ? 'OT cerrada' : 'OT reabierta', 'ok'); }
    catch (err) { toast(err.message, 'error'); }
    return;
  }
  if (acc === 'recargar-reclamos') { S.elegidos = null; return supEmitir(true); }
  if (acc === 'termo-pri') { S.termoFiltro.pri = S.termoFiltro.pri === el.dataset.valor ? '' : el.dataset.valor; pintarTermo(); return; }
  if (acc === 'veh-cat') { S.vehFiltro.cat = S.vehFiltro.cat === el.dataset.valor ? '' : el.dataset.valor; S.vehFiltro.rto = ''; pintarVehiculos(); return; }
  if (acc === 'veh-rto') { S.vehFiltro.rto = S.vehFiltro.rto === el.dataset.valor ? '' : el.dataset.valor; S.vehFiltro.cat = ''; pintarVehiculos(); return; }
  if (acc === 'veh-abrir') { navegar('#/sup/vehiculos/' + encodeURIComponent(el.dataset.id)); return; }
  if (acc === 'mapa-cerrar') { if (S.mapaCtl) S.mapaCtl.seleccionar(null); return; }
  if (acc === 'mapa-ir') { const x = (S.mapaTop || [])[Number(el.dataset.i)]; if (x && S.mapaCtl) S.mapaCtl.seleccionar(x.sel); return; }
  if (acc === 'usr-permisos') { if (!esDueno()) return; S.usrPermisos = el.dataset.uid; supUsuarios(); return; }
  if (acc === 'usr-permisos-cerrar') { S.usrPermisos = null; supUsuarios(); return; }
  if (acc === 'perm-todo' || acc === 'perm-nada') {
    document.querySelectorAll('[data-form=usr-permisos] input[type=checkbox]').forEach(c => { c.checked = acc === 'perm-todo'; });
    return;
  }
  if (acc === 'usr-clave') { S.usrClave = el.dataset.uid; supUsuarios(); setTimeout(() => { const i = document.querySelector('[data-form=usr-clave] input'); if (i) i.focus(); }, 50); return; }
  if (acc === 'usr-clave-cerrar') { S.usrClave = null; supUsuarios(); return; }
  if (acc === 'usr-eliminar') {
    const u = (S.usuarios || []).find(x => x.id === el.dataset.uid);
    if (!u) return;
    if (!confirm(`¿Eliminar a ${u.nombre} (${u.usuario})?\n\nSe borra su cuenta y no va a poder ingresar más. No se puede deshacer. Lo que ya marcó en las OT y en la poda queda registrado.\n\nSi solo querés que no entre por un tiempo, usá "Desactivar".`)) return;
    el.disabled = true; el.textContent = 'Eliminando…';
    try { await db.adminUsuario('eliminar', u.id); toast(`${u.nombre} fue eliminado`, 'ok'); }
    catch (err) { toast(err.message, 'error'); }
    supUsuarios();
    return;
  }
  if (acc && acc.startsWith('pl-')) {
    const lista = [...(S.config.planillas || [])];
    const i = Number(el.dataset.i);
    if (acc === 'pl-editar') { S.planillaEdit = i; supPlanillas(); return; }
    if (acc === 'pl-cancelar') { S.planillaEdit = null; supPlanillas(); return; }
    if (acc === 'pl-borrar') {
      if (!confirm(`¿Borrar "${lista[i].nombre}" del menú Planillas?\n\nLa planilla en sí no se toca.`)) return;
      lista.splice(i, 1);
    }
    if (acc === 'pl-subir' && i > 0) [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]];
    if (acc === 'pl-bajar' && i < lista.length - 1) [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]];
    S.planillaEdit = null;
    try { await db.guardarPlanillas(lista); } catch (err) { toast(err.message, 'error'); }
    return;
  }
  if (acc === 'activo') {
    try { await db.actualizarUsuario(el.dataset.uid, { activo: el.dataset.valor === '1' }); supUsuarios(); }
    catch (err) { toast(err.message, 'error'); }
  }
});

app.addEventListener('input', e => {
  if (e.target.matches('[data-rn]') && S.rn) {
    const [a, b] = e.target.dataset.rn.split('.');
    if (b) S.rn[a][b] = e.target.value; else S.rn[a] = e.target.value;
    if (a === 'destino' || a === 'fecha') pintarItemsRN();
    return;
  }
  if (e.target.matches('[data-rn-buscar]') && S.rn) { S.rn.q = e.target.value; clearTimeout(S.rnReloj); S.rnReloj = setTimeout(pintarResultadosRN, 150); return; }
  if (e.target.matches('[data-rn-q]') && S.rn) { const it = S.rn.items[Number(e.target.dataset.rnQ)]; if (it) it.q = e.target.value; pintarPieRN(); return; }
  if (e.target.matches('[data-rn-d]') && S.rn) { const it = S.rn.items[Number(e.target.dataset.rnD)]; if (it) it.d = e.target.value; pintarPieRN(); return; }
  if (e.target.matches('[data-filtro-rem="q"]')) { S.remFiltro.q = e.target.value; repintarConFoco(pintarRemitos, '[data-filtro-rem="q"]'); return; }
  if (e.target.matches('[data-filtro-inv="q"]')) { S.invFiltro.q = e.target.value; repintarConFoco(pintarInventario, '[data-filtro-inv="q"]'); return; }
  if (e.target.matches('[data-filtro-panol="q"]')) { S.panolFiltro.q = e.target.value; repintarConFoco(pintarPanol, '[data-filtro-panol="q"]'); return; }
  if (e.target.matches('[data-filtro-rh="q"]')) { S.rhFiltro.q = e.target.value; repintarConFoco(pintarRemitosHist, '[data-filtro-rh="q"]'); return; }
  if (e.target.matches('[data-filtro-termo="q"]')) { S.termoFiltro.q = e.target.value; repintarConFoco(pintarTermo, '[data-filtro-termo="q"]'); return; }
  if (e.target.matches('[data-filtro-veh="q"]')) { S.vehFiltro.q = e.target.value; repintarConFoco(pintarVehiculos, '[data-filtro-veh="q"]'); return; }
  if (e.target.matches('[data-avance-buscar]')) {
    S.avanceBuscar = e.target.value;
    clearTimeout(S.avanceReloj);
    S.avanceReloj = setTimeout(() => { if (S.avanceTramos) supAvanceRepintar(); }, 200);
  }
});
function repintarConFoco(fn, sel) {
  clearTimeout(S.relojFiltro);
  S.relojFiltro = setTimeout(() => {
    const act = document.activeElement;
    const pos = act && act.matches && act.matches(sel) ? act.selectionStart : null;
    fn();
    if (pos != null) { const el = document.querySelector(sel); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
  }, 200);
}
function supAvanceRepintar() {
  // repinta con los datos ya leídos, conservando el foco y el cursor en el buscador
  const act = document.activeElement;
  const pos = act && act.matches && act.matches('[data-avance-buscar]') ? act.selectionStart : null;
  pintarAvance(S.avanceTramos);
  if (pos != null) { const el = document.querySelector('[data-avance-buscar]'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
}
app.addEventListener('change', async e => {
  // se repinta después del evento: si no, el campo que pierde el foco se borra mientras el navegador lo usa
  if (e.target.matches('[data-rn-q]') && S.rn) { setTimeout(pintarItemsRN, 0); return; }
  if (e.target.matches('[data-rn="destino.nombre"], [data-rn="destino.senor"]') && S.rn) {
    // Si ya se le hizo un remito a esa persona, se completan los datos que falten
    const campo = e.target.dataset.rn.split('.')[1];
    const prev = (S.remitos || []).find(r => r.destino && r.destino[campo] && r.destino[campo] === e.target.value);
    if (prev) {
      ['senor', 'nombre', 'tel', 'localidad', 'domicilio', 'cp', 'provincia', 'cuit', 'div'].forEach(k => {
        if (!S.rn.destino[k] && prev.destino[k]) { S.rn.destino[k] = prev.destino[k]; const i = document.querySelector(`[data-rn="destino.${k}"]`); if (i) i.value = prev.destino[k]; }
      });
    }
    return;
  }
  if (e.target.matches('[data-filtro-inv]') && e.target.dataset.filtroInv !== 'q') { S.invFiltro[e.target.dataset.filtroInv] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; pintarInventario(); return; }
  if (e.target.matches('[data-filtro-panol]') && e.target.dataset.filtroPanol !== 'q') { S.panolFiltro[e.target.dataset.filtroPanol] = e.target.value; pintarPanol(); return; }
  if (e.target.matches('[data-filtro-rh]') && e.target.dataset.filtroRh !== 'q') { S.rhFiltro[e.target.dataset.filtroRh] = e.target.value; pintarRemitosHist(); return; }
  if (e.target.matches('[data-importar-remitos]')) {
    const archivo = e.target.files && e.target.files[0]; if (!archivo) return;
    (async () => {
      try {
        const datos = JSON.parse(await archivo.text());
        const lista = Array.isArray(datos) ? datos : datos.remitos;
        if (!Array.isArray(lista) || !lista.length || !lista[0].hoja) throw new Error('El archivo no tiene el formato esperado.');
        if (!confirm(`¿Importar ${lista.length} remitos históricos? Reemplaza lo importado antes.`)) return;
        const n = await db.importarRemitosHist(lista);
        toast(`Listo: ${lista.length} remitos importados (${n} años).`);
      } catch (err) { toast('No se pudo importar: ' + err.message, 'error'); }
      e.target.value = '';
    })();
    return;
  }
  if (e.target.matches('[data-filtro-termo]') && e.target.dataset.filtroTermo !== 'q') { S.termoFiltro[e.target.dataset.filtroTermo] = e.target.value; pintarTermo(); return; }
  if (e.target.matches('[data-filtro-veh]') && e.target.dataset.filtroVeh !== 'q') { S.vehFiltro[e.target.dataset.filtroVeh] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; pintarVehiculos(); return; }
  if (e.target.matches('[data-mapa-tipo]')) { S.mapaFiltro[e.target.dataset.mapaTipo] = e.target.checked; S.mapaRecalcular && S.mapaRecalcular(); return; }
  if (e.target.matches('[data-mapa-sev]')) { S.mapaFiltro.sev[e.target.dataset.mapaSev] = e.target.checked; S.mapaRecalcular && S.mapaRecalcular(); return; }
  if (e.target.matches('[data-mapa-calles]')) { S.mapaFiltro.calles = e.target.checked; S.mapaCtl && S.mapaCtl.calles(e.target.checked); return; }
  if (e.target.matches('[data-avance-orden]')) { S.avanceOrden = e.target.value; if (S.avanceTramos) pintarAvance(S.avanceTramos); return; }
  const el = e.target.closest('[data-cambio]');
  if (!el) return;
  const c = el.dataset.cambio;
  if (c === 'linea') { S.lineaElegida = el.value; S.elegidos = null; pintarEmitir(); return; }
  if (c === 'elegir') {
    el.checked ? S.elegidos.add(el.dataset.rid) : S.elegidos.delete(el.dataset.rid);
    const n = app.querySelector('[data-elegidos]'); if (n) n.textContent = S.elegidos.size;
    return;
  }
  if (c === 'prio') {
    if (el.checked) {
      S.prioritarios.add(el.dataset.rid);
      // un prioritario siempre va incluido en la OT
      S.elegidos.add(el.dataset.rid);
      const cb = app.querySelector(`[data-cambio="elegir"][data-rid="${el.dataset.rid}"]`); if (cb) cb.checked = true;
    } else S.prioritarios.delete(el.dataset.rid);
    const n = app.querySelector('[data-prioritarios]'); if (n) n.textContent = S.prioritarios.size;
    const m = app.querySelector('[data-elegidos]'); if (m) m.textContent = S.elegidos.size;
    return;
  }
  if (c === 'todos') {
    app.querySelectorAll('[data-cambio="elegir"]').forEach(cb => {
      cb.checked = el.checked; el.checked ? S.elegidos.add(cb.dataset.rid) : S.elegidos.delete(cb.dataset.rid);
    });
    const n = app.querySelector('[data-elegidos]'); if (n) n.textContent = S.elegidos.size;
    return;
  }
  if (c === 'texto') {
    const r = S.reclamos.find(x => x.id === el.dataset.rid);
    const nuevo = el.value.trim();
    if (r && nuevo !== r.textoOT) {
      try { await db.guardarTextoOT(r.id, nuevo); r.textoOT = nuevo; el.classList.add('guardado'); setTimeout(() => el.classList.remove('guardado'), 1200); }
      catch (err) { toast('No se guardó el texto: ' + err.message, 'error'); }
    }
    return;
  }
});

let temporizadorObs = null;
app.addEventListener('input', e => {
  if (e.target.matches('[data-form=emitir] [name=codigo], [data-form=emitir] [name=nro]')) e.target.dataset.tocado = '1';
  if (e.target.matches('[data-motivo]')) { S.motivo = e.target.value; return; }
  const el = e.target.closest('[data-escribir="obs"]');
  if (!el || !S.ot) return;
  const otId = S.ot.id, fecha = hoyISO(), texto = el.value.trim();
  const estado = app.querySelector('[data-zona="obs-estado"]');
  if (estado) estado.textContent = 'Guardando…';
  clearTimeout(temporizadorObs);
  temporizadorObs = setTimeout(() => {
    pend.agregar(otId, 'obs');
    db.guardarObservacionJornada(otId, fecha, texto).catch(err => toast(err.message, 'error'));
    const est = app.querySelector('[data-zona="obs-estado"]');
    if (est) est.textContent = 'Observación guardada';
    const env = app.querySelector('[data-zona="envio"]');
    if (env && S.ot && S.ot.id === otId) env.innerHTML = zonaEnvioCierre(S.ot);
  }, 700);
});

app.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f).entries());
  const boton = f.querySelector('[type="submit"]');
  const ocupado = v => { if (boton) { boton.disabled = v; } };

  if (f.dataset.form === 'rec-nuevo' || f.dataset.form === 'rec-editar') {
    const texto = String(d.texto || '').trim();
    if (!texto) { toast('Escribí qué tenés que recordar.', 'error'); f.querySelector('[name=texto]').focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) { toast('Elegí una fecha.', 'error'); return; }
    const datos = { texto: texto.slice(0, 200), fecha: d.fecha, hora: d.hora || '', nota: String(d.nota || '').trim().slice(0, 1000) };
    const id = f.dataset.form === 'rec-editar' ? f.dataset.id : '';
    if (!id) Object.assign(datos, { hecho: false, hechoEn: '' });
    db.guardarRecordatorio(S.user.uid, id, datos).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    if (id) { S.recEditando = null; pintarRecordatorios(); }
    else { f.reset(); f.querySelector('[name=fecha]').value = hoyISO(); toast('Recordatorio agregado'); }
    return;
  }
  if (f.dataset.form === 'login') {
    if (!d.usuario || !d.clave) return vistaLogin('Completá usuario y contraseña.');
    ocupado(true);
    try { await db.ingresar(d.usuario, d.clave); }
    catch (err) {
      const msg = /network|offline/i.test(err.code || err.message) ? 'Sin conexión. La primera vez necesitás señal para ingresar.'
        : 'Usuario o contraseña incorrectos.';
      vistaLogin(msg);
    }
    return;
  }

  if (f.dataset.form === 'emitir') {
    const elegidos = S.reclamos.filter(r => S.elegidos.has(r.id));
    if (!elegidos.length) return toast('Elegí al menos un reclamo.', 'error');
    if (!d.cuadrilla.trim()) return toast('Indicá la cuadrilla.', 'error');
    ocupado(true);
    try {
      const sec = secuenciaDeNro(d.nro) || S.secuenciaSugerida;
      await db.emitirOt({
        nro: d.nro.trim(), secuencia: sec, linea: S.lineaElegida, codigoLinea: d.codigo.trim(),
        cuadrilla: d.cuadrilla.trim(), encargados: [d.enc1.trim(), d.enc2.trim()],
        relevo: d.relevo.trim(), observacion: d.obs.trim(),
        // fecha del relevamiento más nuevo incluido: los reclamos de relevamientos posteriores se suman solos a esta OT
        relevCorte: elegidos.map(r => fechaRelevISO(r.fecha)).filter(Boolean).sort().pop() || '',
        prioritarios: [...S.prioritarios].filter(rid => S.elegidos.has(rid))
      }, elegidos, S.perfil);
      toast(`OT ${d.nro} emitida`, 'ok');
      elegidos.forEach(r => { r.otNro = d.nro.trim(); });
      S.elegidos = null;
      navegar('#/sup/ots');
    } catch (err) { toast('No se pudo emitir: ' + err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'planilla') {
    const nombre = String(d.nombre || '').trim();
    let url = String(d.url || '').trim();
    if (!nombre) return toast('Poné un nombre para la planilla.', 'error');
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch (_) { return toast('El link no es válido.', 'error'); }
    const lista = [...(S.config.planillas || [])];
    if (S.planillaEdit != null && lista[S.planillaEdit]) lista[S.planillaEdit] = { nombre, url };
    else lista.push({ nombre, url });
    ocupado(true);
    try { await db.guardarPlanillas(lista); S.planillaEdit = null; toast('Planilla guardada', 'ok'); }
    catch (err) { toast(err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'usr-permisos') {
    if (!esDueno()) return;
    const u = (S.usuarios || []).find(x => x.id === S.usrPermisos);
    if (!u) return;
    const marcados = new Set([...f.querySelectorAll('input[name=ver]:checked')].map(c => c.value));
    const plMarcadas = new Set([...f.querySelectorAll('input[name=planilla]:checked')].map(c => c.value));
    const claves = PERMISOS_PANEL.flatMap(g => g.items.map(([k]) => k));
    const ocultos = claves.filter(k => !PERMISOS_OPT_IN.includes(k) && !marcados.has(k));
    const habilitados = claves.filter(k => PERMISOS_OPT_IN.includes(k) && marcados.has(k));
    const planillasOcultas = (S.config.planillas || []).map(p => p.id || p.url).filter(k => !plMarcadas.has(k));
    ocupado(true);
    try {
      await db.guardarPermisos(u.id, { ocultos, planillasOcultas, habilitados });
      S.usrPermisos = null; supUsuarios();
      toast(`Permisos de ${u.nombre} guardados`, 'ok');
    } catch (err) { toast(err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'usr-clave') {
    const u = (S.usuarios || []).find(x => x.id === S.usrClave);
    if (!u) return;
    if (String(d.clave || '').length < 6) return toast('La contraseña necesita al menos 6 caracteres.', 'error');
    ocupado(true); if (boton) boton.textContent = 'Guardando…';
    try {
      await db.adminUsuario('clave', u.id, d.clave);
      S.usrClave = null; supUsuarios();
      toast(`Contraseña de ${u.nombre} cambiada`, 'ok');
    } catch (err) { toast(err.message, 'error'); ocupado(false); if (boton) boton.textContent = 'Guardar contraseña'; }
    return;
  }

  if (f.dataset.form === 'usuario') {
    if (!/^[a-z0-9._-]+$/.test(d.usuario.trim().toLowerCase())) return toast('El usuario solo puede tener letras minúsculas, números, punto, guion y guion bajo.', 'error');
    if (String(d.clave).length < 6) return toast('La contraseña debe tener al menos 6 caracteres.', 'error');
    if (d.rol === 'operario' && !d.cuadrilla.trim()) return toast('Un operario necesita una cuadrilla.', 'error');
    ocupado(true);
    try {
      await db.crearUsuario({ usuario: d.usuario.trim().toLowerCase(), clave: d.clave, nombre: d.nombre.trim(), rol: d.rol, cuadrilla: d.cuadrilla.trim() });
      toast(`Usuario ${d.usuario} creado`, 'ok');
      supUsuarios();
    } catch (err) {
      toast(err.code === 'auth/email-already-in-use' ? 'Ese usuario ya existe.' : 'No se pudo crear: ' + err.message, 'error');
      ocupado(false);
    }
    return;
  }

  if (f.dataset.form === 'colores') {
    const colores = [0, 1, 2, 3, 4].map(i => d['c' + i]);
    try { await db.guardarColores(colores); toast('Colores guardados', 'ok'); } catch (err) { toast(err.message, 'error'); }
  }
});

// ---------------- Arranque ----------------

function avisoReinicio(msg) {
  if (!/INTERNAL ASSERTION|Firestore|IndexedDB/i.test(String(msg))) return;
  if (document.querySelector('.aviso-reinicio')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="aviso aviso-rojo aviso-reinicio" role="alert"><div><strong>Hay que reiniciar la app</strong><span>Lo marcado está guardado en el teléfono.</span></div><button class="btn btn-chico" onclick="location.reload()">Reiniciar</button></div>`);
}
window.addEventListener('error', e => avisoReinicio(e.message));
window.addEventListener('unhandledrejection', e => avisoReinicio(e.reason && (e.reason.message || e.reason)));

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; refrescarAvisos(); });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW', err)));
}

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
  if (!user) { S.perfil = null; iniciarRecordatorios(null); return enrutar(); }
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
  iniciarRecordatorios(S.perfil && S.perfil.rol !== 'inspector' ? user.uid : null);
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
    S.config = cfg;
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
    if ((cambioTachado || cambioPlanillas) && r.a === 'sup') enrutar();
  });
  enrutar();
  // Precarga el generador de PDF para que funcione después sin señal
  if (navigator.onLine) setTimeout(() => import('./pdf.js').catch(() => {}), 4000);
});
