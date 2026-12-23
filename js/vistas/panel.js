// Panel del supervisor: menú, enrutado de secciones y pantallas de grupo.
import { supErrores } from './errores.js';
import { supTecnico } from './tecnico.js';
import { supNovedades, enlaceVersion } from './novedades.js';
import { supInicio } from './inicio.js';
import { ponerBotonesExcel } from '../excel.js';
import { supBuscar } from './buscar.js';
import { supRegistro } from './registro.js';
import * as db from '../db.js';
import { fechaAR, textoPiquete, avancePorLinea } from '../logica.js';
import { URL_APP_PODA, URL_APP_PERFILADO, URL_TABLERO_LICENCIAS, TITULO_APP, FIRMA, ES_PRUEBA } from '../config.js';
import { S, temaActual, contenidoBotonTema, esc, esDueno, puede, planillasVisibles, permisoDeSeccion, primeraSeccion, render, icono } from '../nucleo.js';
import { supTermo, supVehiculos, supMapa } from './portal.js';
import { globoRec, supRecordatorios } from './recordatorios.js';
import { supCalendario } from './calendario.js';
import { supInventario, supCargo, supAfuera, supPertigas, supPanol, supRemitosHist } from './herramientas.js';
import { globoRem, asegurarRemitos, supRemitoNuevo, supRemitos } from './remitos.js';
import { supDestinatarios } from './destinatarios.js';
import { ponerActualizado } from './actualizado.js';
import { ponerAyuda } from './ayuda.js';
import { supCalidad } from './calidad.js';
import { supDemo } from './demo.js';
import { supFrancos } from './francos.js';
import { supTct } from './tct.js';
import { supFlujo } from './flujo.js';
import { supUbicacion } from './ubicacion.js';
import { supClima } from './clima.js';
import { supPerfilado } from './perfilado.js';
import { supMaquetas } from './maquetas.js';
import { kpiFijo, supPeligrosa, panelMain, supOts, supEmitir, supUsuarios, supPlanillas, supOpciones, supColores } from './gestion.js';
import { navegar } from '../main.js';

// ---------------- Vistas: supervisor ----------------

// Íconos del menú (trazo, 24×24)
const ICONOS_NAV = {
  inicio: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z',
  recordatorios: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  calendario: 'M8 2v4M16 2v4M3 10h18M4 5h16v16H4zM8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01',
  cuadrillas: 'M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01',
  ubicacion: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  clima: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5',
  reclamos: 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15',
  privados: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  vehiculos: 'M3 13l2-6h11l3 6v5H3zM7.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4M16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  herramientas: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z',
  planillas: 'M4 4h16v16H4zM4 10h16M10 4v16',
  config: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-3.5-3.5',
  poda: 'M12 22V12M12 12C12 7 8 4 4 4c0 5 3 8 8 8zM12 12c0-4 3-7 8-7 0 4-3 7-8 7z',
  perfilado: 'M5 3h14M12 3v3M8 7h8l-1 3H9zM8 12h8l-1 3H9zM8 17h8l-1 3H9z',
  maquetas: 'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  licencias: 'M8 2v4M16 2v4M3 9h18M5 5h14v16H5z',
  francos: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M3 21v-1a6 6 0 0 1 12 0v1M16 3.1a4 4 0 0 1 0 7.8M21 21v-1a6 6 0 0 0-4-5.6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  punto: 'M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2'
};

// Cabecera de cada pantalla: el grupo del menú arriba del título (ej.: "Cuadrillas y OT" sobre "Órdenes de trabajo")
function ponerEtiquetaGrupo(cont, grupo) {
  const h1 = cont.querySelector('.panel-cab h1');
  const antes = h1 && h1.previousElementSibling;
  if (!grupo || !h1 || (antes && (antes.classList.contains('cab-grupo') || antes.classList.contains('etiqueta')))) return;
  const e = document.createElement('span');
  e.className = 'cab-grupo';
  e.textContent = grupo;
  // si el título está suelto en la cabecera (que es una fila), se arma una columna con etiqueta + título
  if (h1.parentElement && h1.parentElement.classList.contains('panel-cab')) {
    const col = document.createElement('div');
    h1.before(col);
    col.append(e, h1);
  } else h1.before(e);
}

function vistaSupervisor(seccion, id = '') {
  asegurarRemitos();
  // Entrada por defecto (OT emitidas) sin permiso: se va a la primera sección que sí tenga
  if (seccion === 'ots' && !puede('ots') && primeraSeccion() !== 'sin-acceso') return navegar('#/sup/' + primeraSeccion());
  // Menú agrupado: Cuadrillas y Configuración se despliegan; el resto queda suelto
  const grupos = [
    { id: 'inicio', solo: ['inicio', 'Inicio'], items: [] },
    { id: 'recordatorios', solo: ['recordatorios', `Recordatorios${globoRec()}`], items: [] },
    ...(puede('calendario') ? [{ id: 'calendario', solo: ['calendario', 'Calendario'], items: [] }] : []),
    { id: 'cuadrillas', sec: 'Operación', titulo: 'Cuadrillas y OT', items: [
      ...(puede('ots') ? [['ots', 'OT emitidas']] : []), ...(puede('emitir') ? [['emitir', 'Emitir OT']] : []),
      ...(S.config.tachadoPodaPrivada && puede('privada') ? [['privada', `Poda privada${S.nRevisar ? ' · ' + S.nRevisar : ''}`]] : []),
      ...(puede('mis') ? [['#/mis', 'Vista cuadrilla']] : [])] },
    ...(puede('ubicacion') ? [{ id: 'ubicacion', solo: ['ubicacion', 'Ubicación de cuadrillas'], items: [] }] : []),
    ...(puede('clima') ? [{ id: 'clima', solo: ['clima', 'Clima sobre las líneas'], items: [] }] : []),
    ...(puede('perfilado') ? [{ id: 'perfilado', solo: ['perfilado', 'Perfilado de aisladores'], items: [] }] : []),
    ...(puede('maquetas') ? [{ id: 'maquetas', solo: ['maquetas', 'Maquetas 3D'], items: [] }] : []),
    { id: 'reclamos', titulo: 'Reclamos', items: [
      ...(puede('mapa') ? [['mapa', 'Mapa de reclamos']] : []),
      ...(puede('peligrosa') ? [{ sub: 'poda', titulo: 'Poda peligrosa', items: [['peligrosa', 'Vanos peligrosos']] }] : []),
      ...(puede('termo') ? [['termo', 'Puntos calientes']] : []),
      ...(puede('tct') ? [['tct', 'Trabajos con tensión (TcT)']] : [])] },
    // Trabajos que hacen empresas privadas (por ahora, la certificación de poda)
    { id: 'privados', titulo: 'Privados', items: [
      ...(puede('avance') ? [['avance', 'Porcentaje de avance de poda']] : [])] },
    // Licencias y recierres de las líneas (tablero que antes estaba solo en el Apps Script)
    ...(puede('vehiculos') ? [{ id: 'vehiculos', sec: 'Recursos', solo: ['vehiculos', 'Vehículos'], items: [] }] : []),
    { id: 'herramientas', sec: puede('vehiculos') ? '' : 'Recursos', titulo: 'Herramientas y pañol', items: [
      ...(puede('inventario') ? [['inv', 'Inventario'], ['cargo', 'A cargo de…'], ['afuera', 'Afuera y a reparar']] : []),
      ...(puede('pertigas') ? [['pertigas', 'Pértigas']] : []), ...(puede('panol') ? [['panol', 'Pañol']] : []),
      ...(puede('remitos') ? [['remito', 'Emitir remito']] : []),
      // Una sola entrada "Remitos": adentro se elige entre los del portal y los históricos
      ...(puede('remitos') || puede('remitosHist') ? [[puede('remitos') ? 'remitosp' : 'remitos', `Remitos${puede('remitos') ? globoRem() : ''}`]] : []),
      ...(puede('remitos') ? [['destinatarios', 'Destinatarios']] : [])] },
    // Licencias, francos y 63o del personal (planilla mensual del sector)
    ...(puede('francos') ? [{ id: 'francos', solo: ['francos', 'Licencias y francos'], items: [] }] : []),
    { id: 'planillas', titulo: 'Planillas', items: [
      ...planillasVisibles().map(p => [p.url, `${esc(p.nombre || 'Planilla')} ↗`]),
      ...(puede('planillasAdmin') ? [['planillas', S.config.planillas && S.config.planillas.length ? 'Administrar planillas' : '+ Agregar planillas']] : [])] },
    { id: 'config', sec: 'Sistema', titulo: 'Configuración', items: [
      ...(puede('usuarios') ? [['usuarios', 'Usuarios']] : []), ...(puede('colores') ? [['colores', 'Colores']] : []),
      ...(puede('opciones') ? [['opciones', 'Opciones']] : []),
      ...(puede('registro') ? [['registro', 'Registro de actividad'], ['calidad', 'Calidad de datos']] : []),
      ...(puede('flujo') ? [['flujo', 'Flujo de la información']] : []),
      ...(esDueno() ? [['tecnico', 'Panel técnico'], ['errores', 'Errores registrados']] : []),
      ...(ES_PRUEBA && esDueno() ? [['demo', 'Datos de demostración']] : [])] }
  ].filter(g => g.solo || g.items.length);
  const enlace = it => it.sub
    ? `<details class="menu-sub" ${it.items.some(([k]) => k === seccion) ? 'open' : ''}><summary>${it.titulo}</summary><div class="menu-items">${it.items.map(enlace).join('')}</div></details>`
    : enlaceSimple(it);
  /** @param {string[]} par  [destino, texto] */
  const enlaceSimple = ([k, t]) => /^https?:/i.test(k)
    ? `<a href="${esc(k)}" target="_blank" rel="noopener">${t}</a>`
    : k.startsWith('#')
    ? `<a href="${k}">${t}</a>`
    : `<a href="#/sup/${k}" ${k === seccion || (k === 'remitosp' && seccion === 'remitos') ? 'aria-current="page"' : ''}>${t}</a>`;
  const ic = n => `<svg class="nav-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONOS_NAV[n] || ICONOS_NAV.punto}"/></svg>`;
  const nombre = (S.perfil && S.perfil.nombre) || 'Administrador';
  const iniciales = nombre.split(/\s+/).filter(p => /^[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(p)).slice(0, 2).map(p => p[0].toUpperCase()).join('') || 'A';
  // Grupo y título de la sección actual (para la barra del celular y la etiqueta de la cabecera)
  const limpio = t => String(t).replace(/<[^>]*>/g, '').replace(/\s*↗$/, '').trim();
  const secM = seccion === 'remitos' && puede('remitos') ? 'remitosp' : seccion;
  const gActual = grupos.find(g => g.solo ? g.solo[0] === secM : g.items.some(it => it.sub ? it.items.some(([k]) => k === secM) : it[0] === secM));
  const itActual = gActual && !gActual.solo && gActual.items.flatMap(it => it.sub ? it.items : [it]).find(([k]) => k === secM);
  const tituloActual = itActual ? limpio(itActual[1]) : gActual ? limpio(gActual.solo ? gActual.solo[1] : gActual.titulo)
    : seccion.startsWith('g-') ? limpio((grupos.find(g => 'g-' + g.id === seccion) || {}).titulo || '') : seccion === 'buscar' ? 'Buscar' : seccion === 'novedades' ? 'Novedades' : 'Portal';
  const grupoActual = gActual && !gActual.solo ? gActual.titulo : '';
  const abierto = g => (seccion === 'g-' + g.id && !matchMedia('(max-width: 760px)').matches) || g.items.some(it => it.sub ? it.items.some(([k]) => k === secM) : it[0] === secM); // se abre solo el grupo de la sección actual
  render(`
  <div class="panel">
    <div class="nav-movil">
      <button class="btn-icono" data-accion="menu-movil" aria-label="Abrir el menú" aria-expanded="false">${ic('menu')}</button>
      <strong>${esc(tituloActual)}</strong>
      <a class="btn-icono" href="#/sup/buscar/" aria-label="Buscar">${ic('buscar')}</a>
      <a class="btn-icono campana" href="#/sup/recordatorios" aria-label="Recordatorios">${ic('recordatorios')}${globoRec()}</a>
    </div>
    <div class="nav-fondo" data-accion="menu-cerrar" aria-hidden="true"></div>
    <nav class="panel-nav" aria-label="Secciones">
      <div class="panel-marca">
        <img class="marca-icono" src="icons/icono.svg" alt="" width="36" height="36">
        <div><strong>${TITULO_APP}</strong><span class="marca-chica">EPEC · Redes de Alta Tensión</span><span class="firma-nav">${FIRMA}</span>${enlaceVersion('#/sup/novedades')}</div>
      </div>
      <form class="nav-buscar" data-form="buscar" role="search">${ic('buscar')}<input type="search" name="q" placeholder="Buscar…" aria-label="Buscar en el portal" value="${seccion === 'buscar' ? esc(id) : ''}" autocomplete="off"></form>
      ${grupos.map(g => (g.sec ? `<div class="nav-sec">${g.sec}</div>` : '') + (g.solo ? enlaceSimple([g.solo[0], ic(g.id) + `<span>${g.solo[1]}</span>`]) : `
        <details class="menu-grupo" data-grupo="${g.id}" ${abierto(g) ? 'open' : ''}>
          <summary>${ic(g.id)}<span>${g.titulo}</span>${g.id === 'herramientas' && puede('remitos') ? globoRem() : ''}</summary>
          <div class="menu-items">${g.items.map(enlace).join('')}</div>
        </details>`)).join('')}
      ${puede('appPoda') ? `<a href="${URL_APP_PODA}" target="_blank" rel="noopener">${ic('poda')}<span>App de poda ↗</span></a>` : ''}
      ${puede('appPerfilado') ? `<a href="${URL_APP_PERFILADO}" target="_blank" rel="noopener">${ic('perfilado')}<span>App de perfilado ↗</span></a>` : ''}
      ${puede('licencias') ? `<a href="${URL_TABLERO_LICENCIAS}" target="_blank" rel="noopener">${ic('licencias')}<span>Tablero de licencias ↗</span></a>` : ''}
      <div class="nav-usuario">
        <span class="nav-avatar" aria-hidden="true">${esc(iniciales)}</span>
        <div class="nav-quien"><strong>${esc(nombre)}</strong><span>${esDueno() ? 'Administrador' : 'Supervisor'}</span></div>
        <button class="panel-tema btn-icono" data-accion="tema" aria-label="${temaActual() === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}">${contenidoBotonTema(true)}</button>
        <button class="panel-salir btn-icono" data-accion="salir" aria-label="Salir" title="Salir">${icono.salir}</button>
      </div>
    </nav>
    <main class="panel-main" id="panel-main"><p class="nota">Cargando…</p></main>
  </div>`);
  // Cada tabla del panel lleva su botón para bajarla a Excel (también las que se dibujan después)
  const principal = document.getElementById('panel-main');
  new MutationObserver(() => { ponerBotonesExcel(principal); ponerEtiquetaGrupo(principal, grupoActual); ponerActualizado(principal, seccion); ponerAyuda(principal, seccion); }).observe(principal, { childList: true, subtree: true });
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
  if (seccion === 'novedades') return supNovedades();   // para todos los supervisores
  if (seccion === 'inicio') return supInicio();          // pantalla de bienvenida, para todos
  if (seccion === 'buscar') return supBuscar(id);        // busca solo en lo que cada uno puede ver
  if (seccion === 'sin-acceso' || !puede(permisoDeSeccion(seccion))) {
    return panelMain(`<div class="vacio"><strong>Sin acceso</strong><span>${seccion === 'sin-acceso'
      ? 'Tu usuario todavía no tiene ninguna sección del panel habilitada.'
      : 'Tu usuario no tiene acceso a esta sección.'} Pedile al administrador que lo revise.</span></div>`);
  }
  if (seccion === 'recordatorios') return supRecordatorios();
  if (seccion === 'calendario') return supCalendario();
  if (seccion === 'francos') return supFrancos(id);
  if (seccion === 'registro') return supRegistro();
  if (seccion === 'inv') return supInventario(id);
  if (seccion === 'cargo') return supCargo(id);
  if (seccion === 'afuera') return supAfuera();
  if (seccion === 'pertigas') return supPertigas();
  if (seccion === 'panol') return supPanol();
  if (seccion === 'remitos') return supRemitosHist();
  if (seccion === 'remito') return supRemitoNuevo();
  if (seccion === 'remitosp') return supRemitos(id);
  if (seccion === 'destinatarios') return supDestinatarios();
  if (seccion === 'calidad') return supCalidad();
  if (seccion === 'emitir') return supEmitir();
  if (seccion === 'usuarios') return supUsuarios();
  if (seccion === 'colores') return supColores();
  if (seccion === 'privada') return S.config.tachadoPodaPrivada ? supPrivada() : supOpciones();
  if (seccion === 'opciones') return supOpciones();
  if (seccion === 'tecnico') return esDueno() ? supTecnico() : navegar('#/sup/' + primeraSeccion());
  if (seccion === 'errores') return esDueno() ? supErrores() : navegar('#/sup/' + primeraSeccion());
  if (seccion === 'demo') return ES_PRUEBA && esDueno() ? supDemo() : navegar('#/sup/' + primeraSeccion());
  if (seccion === 'peligrosa') return supPeligrosa();
  if (seccion === 'mapa') return supMapa();
  if (seccion === 'termo') return supTermo(id);
  if (seccion === 'tct') return supTct();
  if (seccion === 'flujo') return supFlujo();
  if (seccion === 'ubicacion') return supUbicacion();
  if (seccion === 'clima') return supClima();
  if (seccion === 'perfilado') return supPerfilado(id);
  if (seccion === 'maquetas') return supMaquetas(id);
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
  tct: 'Trabajos que la cuadrilla de TcT puede hacer sin cero tensión: nidos, poda cerca, hilos.',
  inv: 'Todas las herramientas, con su ficha, estado e historial.',
  cargo: 'Qué herramientas tiene cada persona, depósito o taller.',
  afuera: 'Herramientas fuera de RAT y las que esperan reparación.',
  pertigas: 'Vencimiento de los ensayos de las pértigas.',
  panol: 'Stock de insumos y herrajes, y los últimos movimientos.',
  remitos: 'Los remitos viejos de la planilla, con buscador.',
  remito: 'Remito nuevo: herramientas, pañol o lo que sea, con su PDF.',
  remitosp: 'Los remitos emitidos desde el portal: sin firmar, firmados y anulados.',
  destinatarios: 'A quién se le hacen remitos: datos de cada persona, sector, taller o laboratorio.',
  usuarios: 'Altas, roles y permisos de cada usuario.',
  colores: 'Colores de los estados en las OT y el mapa.',
  registro: 'Quién hizo qué y cuándo: OT, remitos, usuarios, permisos y configuración.',
  calidad: 'Lo que está incompleto o mal escrito en las planillas y no se ve bien en el portal.',
  opciones: 'Ajustes generales del portal.',
  flujo: 'En vivo: de cada planilla, por su script, a Firebase y al portal.',
  tecnico: 'Versión de cada usuario, errores, sincronizaciones y copias de seguridad.',
  errores: 'Lo que falló en el portal de cada usuario, con la pantalla y la versión.',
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
    const todas = lista;
    const tot = lista.reduce((a, l) => ({ total: a.total + l.total, cert: a.cert + l.cert }), { total: 0, cert: 0 });
    const pctTot = tot.total ? Math.round(tot.cert / tot.total * 100) : 0;
    if (q) lista = lista.filter(l => (l.linea + ' ' + l.zonas.join(' ')).toLowerCase().includes(q));
    lista.sort(orden === 'nombre' ? (a, b) => a.linea.localeCompare(b.linea, 'es')
      : orden === 'zona' ? (a, b) => (a.zonas[0] || '').localeCompare(b.zonas[0] || '', 'es') || a.linea.localeCompare(b.linea, 'es')
      : orden === 'pct-mayor' ? (a, b) => b.pct - a.pct || b.total - a.total
      : (a, b) => a.pct - b.pct || b.total - a.total);
    // solo lo certificado; el resto de la barra queda gris
    const barra = l => `<div class="av-barra" role="img" aria-label="${l.pct}% certificado"><span style="width:${l.cert / l.total * 100}%;background:#1D4ED8"></span></div>`;
    panelMain(`
      <div class="panel-cab"><div><h1>Porcentaje de avance de poda</h1>
        <p class="gris">Vanos certificados sobre el total de vanos de poda de cada línea, según la app de poda. Se actualiza en vivo.</p></div></div>
      <div class="kpis-portal">
        ${kpiFijo('Avance total', pctTot + '%', '#1F5FA8', `${tot.cert} de ${tot.total} vanos`)}
        ${kpiFijo('Líneas completas', todas.filter(l => l.pct === 100).length, '#17734A', `de ${todas.length} líneas`)}
        ${kpiFijo('Líneas en curso', todas.filter(l => l.pct > 0 && l.pct < 100).length, '#8A5300')}
        ${kpiFijo('Líneas sin empezar', todas.filter(l => l.pct === 0).length, '#53625C')}
      </div>
      <section class="tarjeta av-total">
        <div class="fila-esp"><strong>Total · ${tot.cert} de ${tot.total} vanos certificados</strong><span class="av-pct">${pctTot}%</span></div>
        <div class="av-barra"><span style="width:${pctTot}%;background:#1D4ED8"></span></div>
      </section>
      <div class="av-controles">
        <input type="search" data-avance-buscar placeholder="Buscar línea o zona" value="${esc(S.avanceBuscar || '')}">
        <label>Ordenar por <select data-avance-orden>
          <option value="pct" ${orden === 'pct' ? 'selected' : ''}>Menor avance primero</option>
          <option value="pct-mayor" ${orden === 'pct-mayor' ? 'selected' : ''}>Mayor avance primero</option>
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

export { pintarAvance, vistaSupervisor };
