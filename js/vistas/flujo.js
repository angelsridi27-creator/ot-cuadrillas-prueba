// Flujo de la información en vivo (desde 1.39.0): de cada planilla, por su script, a Firebase y a las
// pantallas del portal. Las líneas se mueven según la última vez que cambió cada dato en la base; cuando
// llega un cambio con la pantalla abierta, esa línea se ilumina. Permiso "flujo": nadie lo tiene por
// defecto, salvo el administrador.
// Abajo (desde 1.47.0), lo que llega directo al portal sin pasar por Firebase: DIRECTOS.
import * as db from '../db.js';
import { ES_PRUEBA, URL_TABLERO_LICENCIAS } from '../config.js';
import { S, esc, puede, permisoDeSeccion, planillasVisibles } from '../nucleo.js';
import { estadoFlujo, saludScript, saludReclamos } from '../logica.js';
import { haceCuanto } from './actualizado.js';
import { panelMain } from './gestion.js';

/**
 * Cada camino. ida: qué fecha de la base dice cuándo llegó algo de la planilla.
 * vuelta: cuándo se cargó algo en el portal (o en la app de poda) que después va a la planilla.
 * @typedef {{ruta: string, campo: string, items?: string[]}} FuenteFlujo
 * @typedef {{planilla: string, hoja: string, script: number, pantalla: string, seccion: string, ida: FuenteFlujo, vuelta?: FuenteFlujo,
 *   lee: string, queda: string, vuelve: string, nota?: string}} Camino
 */

// Cuando inventario y pañol pasen a las planillas originales, sacar esta nota y volver a poner las hojas.
const COPIA = 'Por ahora el portal trabaja sobre una copia del 10/12, no sobre la planilla original.';

/** @type {Camino[]} */
const CAMINOS = [
  { planilla: 'OT Cuadrillas', lee: 'Los reclamos con su texto de OT, estado, fecha de ejecución y N.º de OT.', queda: 'reclamos', vuelve: 'Lo que se tacha o se edita en el portal: texto, estado, fecha y N.º de OT.',
    hoja: 'hoja Reclamos', script: 0, pantalla: 'Emitir OT', seccion: 'emitir',
    ida: { ruta: 'reclamos', campo: 'actualizadoPlanilla' }, vuelta: { ruta: 'reclamos', campo: 'actualizado' } },
  { planilla: 'RelevamientoCBA', lee: 'Los reclamos que cargan los relevadores y la ubicación de cada piquete.', queda: 'reclamos · portal/piquetes', vuelve: '',
    hoja: 'ListaGral · solo lectura', script: 0, pantalla: 'Mapa de reclamos', seccion: 'mapa',
    ida: { ruta: 'reclamos', campo: 'actualizadoPlanilla' } },
  { planilla: 'RAT - Termografía', lee: 'Las inspecciones de cada línea y E.T., con sus puntos calientes.', queda: 'portal/termografia · termo_hist', vuelve: '',
    hoja: 'inspecciones', script: 1, pantalla: 'Puntos calientes', seccion: 'termo',
    ida: { ruta: 'portal/termografia', campo: 'actualizado' } },
  { planilla: 'Listado de vehículos RAT', lee: 'Los datos de cada vehículo, su ITV y sus reparaciones.', queda: 'portal/vehiculos · veh_hist', vuelve: '',
    hoja: 'y una hoja por vehículo', script: 1, pantalla: 'Vehículos', seccion: 'vehiculos',
    ida: { ruta: 'portal/vehiculos', campo: 'actualizado' } },
  { planilla: 'APP_Poda', lee: 'Los vanos de poda y limpieza de traza, con su prioridad.', queda: 'poda_tramos · lineas', vuelve: 'Lo que certifican los inspectores en la app de poda.',
    hoja: 'Poda · Control de Tramos', script: 2, pantalla: 'Avance de poda', seccion: 'avance',
    ida: { ruta: 'poda_tramos', campo: 'actualizadoPlanilla' }, vuelta: { ruta: 'poda_tramos', campo: 'actualizado' } },
  { planilla: 'Inventario Htas', lee: 'Las herramientas y pértigas, con su estado y ubicación.', queda: 'inv · inv_hist', vuelve: 'Los remitos con herramientas, como movimientos.', nota: COPIA,
    hoja: 'hoy, sobre la copia del 10/12', script: 3, pantalla: 'Inventario', seccion: 'inv',
    ida: { ruta: 'inv/resumen', campo: 'actualizado' }, vuelta: { ruta: 'remitos', campo: 'creado', items: ['hta'] } },
  { planilla: 'Gestión de Stock - Pañol', lee: 'El stock y el mínimo de cada artículo.', queda: 'inv/panol', vuelve: 'Los remitos con insumos, como salidas o devoluciones.', nota: COPIA,
    hoja: 'hoy, sobre la copia del 10/12', script: 3, pantalla: 'Pañol', seccion: 'panol',
    ida: { ruta: 'inv/panol', campo: 'actualizado' }, vuelta: { ruta: 'remitos', campo: 'creado', items: ['panol'] } },
  { planilla: 'Licencia - Francos - 63o', lee: 'Las licencias, francos, permisos 63 "o" y feriados de cada mes.', queda: 'francos', vuelve: 'Lo que se carga en el calendario del portal.',
    hoja: 'licencias y francos', script: 4, pantalla: 'Licencias y francos', seccion: 'francos',
    ida: { ruta: 'francos/indice', campo: 'sync.en' }, vuelta: { ruta: 'francos', campo: 'act' } }
];
// [nombre, frecuencia, corridas por día que se esperan (0: está en otro proyecto y no informa sus corridas)]
/** @type {[string, string, number][]} */
const SCRIPTS = [['SincronizarReclamos', 'cada 1 h', 0], ['portalSincronizar', 'cada 3 h', 8], ['podaAppSincronizar', 'cada 30 min', 48],
  ['invSincronizar', 'cada 15 min', 96], ['FrancosSync', 'a pedido y de madrugada', 0]];

/**
 * Lo que no pasa por Firebase: el portal lo pide en el momento, así que no hay una fecha guardada para mostrar.
 * destinos: posiciones en DESTINOS. conScript: lo trae el script del tablero; si no, lo pide el navegador.
 * @type {{planilla: string, hoja: string, destinos: number[], conScript: boolean, lee: string, lleva: string, cuando: string, queda: string, vuelve: string}[]}
 */
const DIRECTOS = [
  { planilla: 'Novedades de EPEC', hoja: 'página de EPEC', destinos: [0, 1], conScript: true,
    lee: 'Las licencias de la estación RAT: número, línea, horarios y a nombre de quién.', lleva: '',
    cuando: 'Todos los días a las 7 (las del día anterior) y al tocar "Actualizar ubicación de cuadrillas".',
    queda: 'En la planilla Licencias para Analisis V2.', vuelve: 'Nada: de esta página solo se lee.' },
  { planilla: 'Licencias para Analisis V2', hoja: 'Licencias · Cuadrillas', destinos: [0, 1], conScript: true,
    lee: 'Las licencias cargadas y la lista de cuadrillas.', lleva: '',
    cuando: 'Cada vez que se abre el tablero o la ubicación de cuadrillas.',
    queda: 'No se guarda: se muestra en el momento.', vuelve: 'Las licencias nuevas, con su cuadrilla y su tarea.' },
  { planilla: 'EPEC Alertas', hoja: 'Histórico · solo lectura', destinos: [1], conScript: true,
    lee: 'Los recierres y el link de Google Maps de cada vano.', lleva: '',
    cuando: 'Cada vez que se abre el tablero. Los links nuevos se leen cada 1 hora.',
    queda: 'Las coordenadas, en Licencias para Analisis V2.', vuelve: 'Nada: de esta planilla solo se lee.' },
  { planilla: 'Open-Meteo y GOES-19', hoja: 'pronóstico y rayos', destinos: [2], conScript: false,
    lee: 'El pronóstico de las próximas 48 horas y los rayos que detecta el satélite.', lleva: 'Ningún script: lo pide el navegador de cada usuario.',
    cuando: 'El pronóstico, cada 3 horas. Los rayos, cada 20 segundos con el mapa abierto.',
    queda: 'En el navegador de cada usuario.', vuelve: 'Nada.' }
];
const DESTINOS = [
  { nombre: 'Ubicación de cuadrillas', sub: 'también en el Inicio', permiso: 'ubicacion', url: '#/sup/ubicacion' },
  { nombre: 'Tablero de licencias', sub: 'licencias y recierres', permiso: 'licencias', url: URL_TABLERO_LICENCIAS },
  { nombre: 'Clima sobre las líneas', sub: 'pronóstico y rayos', permiso: 'clima', url: '#/sup/clima' }
];

// Medidas del dibujo (unidades del SVG)
const AN = 1120, AL = 904, ALTO = 54, PASO = 72, Y0 = 62;
const PX = 10, PW = 222, SX = 306, SW = 184, CX = 640, R = 78, QX = 888, QW = 222;
const yDe = i => Y0 + PASO * i;
const Y_DIR = 676, PASO_DIR = 64;                         // bloque de abajo: lo que va directo al portal
const yDir = i => Y_DIR + PASO_DIR * i, Y_TAB = yDir(1), Y_DEST = [yDir(.5), yDir(1.5), yDir(3)];
const Y_SCRIPT = SCRIPTS.map((_, k) => {
  const ys = CAMINOS.map((c, i) => c.script === k ? yDe(i) : -1).filter(y => y >= 0);
  return ys.reduce((a, b) => a + b, 0) / ys.length;
});
const CY = (yDe(0) + yDe(CAMINOS.length - 1)) / 2;
/** Punto del borde del círculo a una altura dy del centro */
const borde = dy => Math.sqrt(R * R - dy * dy);
const curva = (x1, y1, x2, y2) => `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;

const NUEVO_MS = 20000;   // cuánto queda iluminado un cambio que llega con la pantalla abierta
const reloj = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const fechaLarga = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** Una línea: el trazo y encima los puntos que viajan (ida en verde, vuelta en ámbar) */
const linea = (d, clase, dato) => `<g class="fl-linea ${clase}" ${dato}><path class="fl-trazo" d="${d}"/><path class="fl-puntos fl-ida" d="${d}"/><path class="fl-puntos fl-vuelta" d="${d}"/></g>`;

function dibujo() {
  const lineas = [], cajas = [];
  CAMINOS.forEach((c, i) => {
    const y = yDe(i), dy = (i - (CAMINOS.length - 1) / 2) * 15;
    lineas.push(linea(curva(PX + PW, y, SX, Y_SCRIPT[c.script]), '', `data-camino="${i}"`));
    lineas.push(linea(curva(CX + borde(dy), CY + dy, QX, y), '', `data-camino="${i}"`));
    cajas.push(`<g class="fl-caja fl-planilla" data-planilla="${i}" role="button" tabindex="0" aria-pressed="false" aria-label="Ver el recorrido de ${esc(c.planilla)}"><title></title><rect x="${PX}" y="${y - ALTO / 2}" width="${PW}" height="${ALTO}" rx="10"/>
      <text x="${PX + 14}" y="${y - 4}" class="fl-nombre">${esc(c.planilla)}</text><text x="${PX + 14}" y="${y + 15}" class="fl-sub">${esc(c.hoja)}</text></g>`);
    const caja = `<g class="fl-caja" data-pantalla="${i}"><title></title><rect x="${QX}" y="${y - ALTO / 2}" width="${QW}" height="${ALTO}" rx="10"/>
      <text x="${QX + 14}" y="${y - 4}" class="fl-nombre">${esc(c.pantalla)}</text><text x="${QX + 14}" y="${y + 15}" class="fl-sub">consultando…</text></g>`;
    cajas.push(puede(permisoDeSeccion(c.seccion)) ? `<a href="#/sup/${c.seccion}" aria-label="Abrir ${esc(c.pantalla)}">${caja}</a>` : caja);
  });
  SCRIPTS.forEach(([n, cada], k) => {
    const y = Y_SCRIPT[k], dy = (k - (SCRIPTS.length - 1) / 2) * 26;
    lineas.push(linea(curva(SX + SW, y, CX - borde(dy), CY + dy), '', `data-script="${k}"`));
    cajas.push(`<g class="fl-caja fl-script" data-caja-script="${k}"><title></title><rect x="${SX}" y="${y - ALTO / 2}" width="${SW}" height="${ALTO}" rx="10"/>
      <text x="${SX + 14}" y="${y - 4}" class="fl-codigo">${n}</text><text x="${SX + 14}" y="${y + 15}" class="fl-sub">${cada}</text>
      <circle class="fl-salud" cx="${SX + SW - 16}" cy="${y - 9}" r="5"/></g>`);
  });
  // Directo al portal
  const N = CAMINOS.length;
  DIRECTOS.forEach((c, j) => {
    const i = N + j, y = yDir(j);
    lineas.push(linea(c.conScript ? curva(PX + PW, y, SX, Y_TAB) : curva(PX + PW, y, QX, Y_DEST[c.destinos[0]]), 'fl-directa', `data-directo="${i}"`));
    cajas.push(`<g class="fl-caja fl-planilla" data-planilla="${i}" role="button" tabindex="0" aria-pressed="false" aria-label="Ver el recorrido de ${esc(c.planilla)}"><title></title><rect x="${PX}" y="${y - ALTO / 2}" width="${PW}" height="${ALTO}" rx="10"/>
      <text x="${PX + 14}" y="${y - 4}" class="fl-nombre">${esc(c.planilla)}</text><text x="${PX + 14}" y="${y + 15}" class="fl-sub">${esc(c.hoja)}</text></g>`);
  });
  cajas.push(`<g class="fl-caja fl-script" data-tablero><title>Tablero Licencias - Scripts</title><rect x="${SX}" y="${Y_TAB - ALTO / 2}" width="${SW}" height="${ALTO}" rx="10"/>
    <text x="${SX + 14}" y="${Y_TAB - 4}" class="fl-codigo">Tablero Licencias</text><text x="${SX + 14}" y="${Y_TAB + 15}" class="fl-sub">a las 7 y a pedido</text></g>`);
  DESTINOS.forEach((d, k) => {
    const y = Y_DEST[k];
    if (DIRECTOS.some(c => c.conScript && c.destinos.includes(k))) lineas.push(linea(curva(SX + SW, Y_TAB, QX, y), 'fl-directa', `data-destino-linea="${k}"`));
    const caja = `<g class="fl-caja" data-destino="${k}"><rect x="${QX}" y="${y - ALTO / 2}" width="${QW}" height="${ALTO}" rx="10"/>
      <text x="${QX + 14}" y="${y - 4}" class="fl-nombre">${esc(d.nombre)}</text><text x="${QX + 14}" y="${y + 15}" class="fl-sub">${esc(d.sub)}</text></g>`;
    cajas.push(puede(d.permiso) ? `<a href="${esc(d.url)}" ${d.url.startsWith('#') ? '' : 'target="_blank" rel="noopener"'} aria-label="Abrir ${esc(d.nombre)}">${caja}</a>` : caja);
  });
  const cab = (x, t, ancla = 'start') => `<text x="${x}" y="16" class="fl-cab" text-anchor="${ancla}">${t}</text>`;
  return `<svg class="fl-svg" viewBox="0 0 ${AN} ${AL}" role="group" aria-label="Recorrido de los datos: planillas, scripts, Firebase y pantallas del portal">
    ${cab(PX, 'PLANILLAS')}${cab(SX, 'SCRIPTS')}${cab(CX, 'BASE', 'middle')}${cab(QX, 'PORTAL')}
    <path class="fl-corte" d="M${PX} ${Y_DIR - 64}H${QX + QW}"/>${`<text x="${PX}" y="${Y_DIR - 40}" class="fl-cab">DIRECTO AL PORTAL, SIN PASAR POR FIREBASE</text>`}
    ${lineas.join('')}
    <circle class="fl-nucleo" cx="${CX}" cy="${CY}" r="${R}"/>
    <text x="${CX}" y="${CY - 6}" class="fl-firebase" text-anchor="middle">Firebase</text>
    <text x="${CX}" y="${CY + 15}" class="fl-sub" text-anchor="middle">base central</text>
    <text x="${CX}" y="${CY + 35}" class="fl-codigo" text-anchor="middle" data-fl-docs></text>
    ${cajas.join('')}</svg>`;
}

function supFlujo() {
  panelMain(`<section class="flujo" data-flujo>
    <div class="fl-cabeza"><div><h1>Flujo de la información</h1><p>Cada planilla, su script y dónde se ve en el portal. Tocá una planilla para seguir su recorrido.</p></div>
      <div class="fl-botones"><span class="fl-vivo"><i></i>En vivo <b data-fl-hora></b></span>
        ${ES_PRUEBA ? '<button type="button" class="fl-btn" data-fl="ejemplo" aria-pressed="false">Ver movimiento de ejemplo</button>' : ''}
        <button type="button" class="fl-btn" data-fl="pausa" aria-pressed="false">Pausar</button>
        <button type="button" class="fl-btn" data-fl="pantalla">Pantalla completa</button></div></div>
    <div class="fl-alerta" role="status" data-fl-alerta hidden></div>
    <div class="fl-ancho">${dibujo()}</div>
    <section class="fl-detalle" data-fl-detalle aria-live="polite" hidden></section>
    <p class="fl-ultimo" role="status" data-fl-ultimo>Los cambios que lleguen con esta pantalla abierta se iluminan en el momento.</p>
    <dl class="fl-pie">
      <div><dt>Copia de seguridad</dt><dd data-fl-copia>—</dd></div>
      <div><dt>Minutos de scripts (24 h)</dt><dd data-fl-min>—</dd></div>
      <div><dt>Tareas automáticas</dt><dd data-fl-tareas>—</dd></div>
      <div><dt>Última revisión del sistema</dt><dd data-fl-rev>—</dd></div>
    </dl>
    <p class="fl-ref"><span class="r-ida"></span>Dato hacia el portal <span class="r-vuelta"></span>Cargado en el portal, vuelve a la planilla <span class="r-falla"></span>Script con fallas <span class="r-quieto"></span>Apagada: sin cambios en las últimas 24 horas <b class="r-directa">Directo: se consulta en el momento</b></p>
  </section>`);
  const caja = /** @type {HTMLElement|null} */ (document.querySelector('[data-flujo]'));
  if (!caja) return;
  const el = sel => /** @type {HTMLElement} */ (caja.querySelector(sel));

  /** clave de la fuente → { ms, error, nuevo: hasta cuándo se ilumina } */
  const estado = {};
  let ejemplo = false;
  let elegido = -1;
  /** @type {{consumo: any, estado: any, francos: any, planilla: Object<string, string>}} */
  const info = { consumo: null, estado: null, francos: null, planilla: {} };

  /** Cómo viene cada script. Los de otros proyectos: francos avisa cómo salió; el de reclamos lo dice su hoja Config. */
  const salud = k => {
    if (ejemplo) return { nivel: 'ok', corto: '', texto: 'Ejemplo: funciona bien.' };
    const [nombre, , esperadas] = SCRIPTS[k];
    if (esperadas) return saludScript(nombre, esperadas, info.consumo, info.estado, Date.now());
    if (nombre === 'SincronizarReclamos') return saludReclamos(info.estado, Date.now());
    if (nombre === 'FrancosSync' && info.francos) {
      return info.francos.ok === false
        ? { nivel: 'falla', corto: 'Falló la última vez', texto: `La última sincronización falló: ${info.francos.msg || 'sin detalle'}` }
        : { nivel: 'ok', corto: '', texto: `La última sincronización salió bien. ${info.francos.msg || ''}` };
    }
    return { nivel: 'sin', corto: '', texto: 'Todavía no hay información de sus corridas.' };
  };
  /** Link a la planilla: el que trae el dato o el que está cargado en el menú Planillas */
  const linkPlanilla = c => {
    const id = info.planilla[c.planilla];
    if (id && /^[\w-]{20,}$/.test(id)) return `https://docs.google.com/spreadsheets/d/${id}`;
    const p = planillasVisibles().find(x => String(x.nombre || '').trim().toLowerCase() === c.planilla.toLowerCase());
    return p && /^https:/i.test(p.url) ? p.url : '';
  };
  const clave = f => f.ruta + '|' + f.campo + (f.items ? '|' + f.items.join() : '');
  const msDe = f => ejemplo ? Date.now() - 6 * 60000 : (estado[clave(f)] || {}).ms || 0;

  const pintar = () => {
    if (!caja.isConnected) return;
    const ahora = Date.now();
    const deScript = SCRIPTS.map(() => ({ ida: false, vuelta: false, nuevo: false }));
    const marcar = (g, ida, vuelta, nuevo) => { g.classList.toggle('con-ida', ida); g.classList.toggle('con-vuelta', vuelta); g.classList.toggle('nuevo', nuevo); };
    CAMINOS.forEach((c, i) => {
      const e = estado[clave(c.ida)] || {}, v = c.vuelta ? estado[clave(c.vuelta)] || {} : {};
      const msIda = msDe(c.ida), msVuelta = c.vuelta ? msDe(c.vuelta) : 0;
      const ida = estadoFlujo(msIda, ahora) === 'activo', vuelta = estadoFlujo(msVuelta, ahora) === 'activo';
      const nuevo = (e.nuevo || 0) > ahora || (v.nuevo || 0) > ahora;
      caja.querySelectorAll(`[data-camino="${i}"]`).forEach(g => marcar(g, ida, vuelta, nuevo));
      const s = deScript[c.script]; s.ida = s.ida || ida; s.vuelta = s.vuelta || vuelta; s.nuevo = s.nuevo || nuevo;
      const poner = (sel, texto, titulo) => {
        const g = caja.querySelector(sel); if (!g) return;
        g.querySelector('.fl-sub').textContent = texto; g.querySelector('title').textContent = titulo; g.classList.toggle('nuevo', nuevo);
      };
      poner(`[data-pantalla="${i}"]`, ejemplo ? 'ejemplo · hace 6 min' : e.error ? 'sin acceso a la fecha' : msIda ? `actualizado ${haceCuanto(msIda, ahora)}` : e.listo ? 'sin fecha todavía' : 'consultando…',
        msIda && !ejemplo ? `Último dato de ${c.planilla}: ${fechaLarga.format(msIda)}` : c.pantalla);
      poner(`[data-planilla="${i}"]`, msVuelta && vuelta && !ejemplo ? `volvió ${haceCuanto(msVuelta, ahora)}` : c.hoja,
        msVuelta && !ejemplo ? `Último cambio cargado en el portal: ${fechaLarga.format(msVuelta)}` : c.hoja);
    });
    const problemas = [];
    deScript.forEach((s, k) => {
      const g = caja.querySelector(`[data-script="${k}"]`), cs = caja.querySelector(`[data-caja-script="${k}"]`), h = salud(k);
      marcar(g, s.ida, s.vuelta, s.nuevo);
      g.classList.toggle('falla', h.nivel === 'falla');
      cs.setAttribute('data-salud', h.nivel);
      cs.querySelector('.fl-sub').textContent = h.corto || SCRIPTS[k][1];
      cs.querySelector('title').textContent = `${SCRIPTS[k][0]}: ${h.texto}`;
      if (h.nivel === 'falla' || h.nivel === 'aviso') problemas.push({ k, h });
    });
    const al = el('[data-fl-alerta]');
    const html = problemas.sort((a, b) => Number(b.h.nivel === 'falla') - Number(a.h.nivel === 'falla')).map(({ k, h }) => `<p><b>${h.nivel === 'falla' ? 'Falla' : 'Aviso'} · ${SCRIPTS[k][0]}</b> ${esc(h.texto)}
      Afecta a ${CAMINOS.filter(c => c.script === k).map(c => esc(c.planilla)).join(' y ')}.</p>`).join('');
    if (al.dataset.html !== html) { al.dataset.html = html; al.innerHTML = html; al.hidden = !html; }
    al.classList.toggle('grave', problemas.some(p => p.h.nivel === 'falla'));
    pintarDetalle();
  };

  const pintarDetalle = () => {
    const caj = el('[data-fl-detalle]'), svg = el('.fl-svg');
    svg.classList.toggle('con-elegido', elegido >= 0);
    const c = CAMINOS[elegido], dir = DIRECTOS[elegido - CAMINOS.length];
    CAMINOS.forEach((_, i) => {
      caja.querySelectorAll(`[data-camino="${i}"], [data-pantalla="${i}"], [data-planilla="${i}"]`).forEach(g => g.classList.toggle('elegido', i === elegido));
      caja.querySelector(`[data-planilla="${i}"]`).setAttribute('aria-pressed', String(i === elegido));
    });
    SCRIPTS.forEach((_, k) => caja.querySelectorAll(`[data-script="${k}"], [data-caja-script="${k}"]`).forEach(g => g.classList.toggle('elegido', !!c && c.script === k)));
    DIRECTOS.forEach((_, j) => {
      const i = CAMINOS.length + j;
      caja.querySelectorAll(`[data-directo="${i}"], [data-planilla="${i}"]`).forEach(g => g.classList.toggle('elegido', i === elegido));
      caja.querySelector(`[data-planilla="${i}"]`).setAttribute('aria-pressed', String(i === elegido));
    });
    caja.querySelector('[data-tablero]').classList.toggle('elegido', !!dir && dir.conScript);
    DESTINOS.forEach((_, k) => {
      const va = !!dir && dir.destinos.includes(k);
      caja.querySelector(`[data-destino="${k}"]`).classList.toggle('elegido', va);
      caja.querySelectorAll(`[data-destino-linea="${k}"]`).forEach(g => g.classList.toggle('elegido', va && dir.conScript));
    });
    caj.hidden = !c && !dir;
    const dato = (t, v, pie = '') => `<div><dt>${t}</dt><dd>${v}${pie ? `<small>${pie}</small>` : ''}</dd></div>`;
    if (dir) {
      const link = linkPlanilla(dir);
      const html = `<div class="fl-det-cab"><h2>${esc(dir.planilla)}</h2>
          ${link ? `<a class="fl-btn" href="${esc(link)}" target="_blank" rel="noopener">Abrir la planilla ↗</a>` : ''}
          ${dir.destinos.map(k => DESTINOS[k]).filter(d => puede(d.permiso)).map(d => `<a class="fl-btn" href="${esc(d.url)}" ${d.url.startsWith('#') ? '' : 'target="_blank" rel="noopener"'}>Ver ${esc(d.nombre)}</a>`).join('')}
          <button type="button" class="fl-btn" data-fl="cerrar">Cerrar</button></div>
        <dl>${dato('Qué se lee', esc(dir.lee))}
          ${dato('Quién lo trae', dir.conScript ? '<code>Tablero Licencias - Scripts</code>' : esc(dir.lleva))}
          ${dato('Cuándo', esc(dir.cuando))}
          ${dato('Dónde queda', esc(dir.queda))}
          ${dato('Qué vuelve', esc(dir.vuelve))}</dl>`;
      if (caj.dataset.html !== html) { caj.dataset.html = html; caj.innerHTML = html; }
      return;
    }
    if (!c) { caj.innerHTML = ''; caj.dataset.html = ''; return; }
    const [nombre, cada] = SCRIPTS[c.script], h = salud(c.script), link = linkPlanilla(c);
    const cuando = f => { const ms = msDe(f), e = estado[clave(f)] || {}; return ejemplo ? 'hace 6 min (ejemplo)' : ms ? `${haceCuanto(ms)} · ${fechaLarga.format(ms)}` : e.error ? 'tu usuario no puede ver esta fecha' : 'sin fecha todavía'; };
    const html = `<div class="fl-det-cab"><h2>${esc(c.planilla)}</h2>
        ${link ? `<a class="fl-btn" href="${esc(link)}" target="_blank" rel="noopener">Abrir la planilla ↗</a>` : ''}
        ${puede(permisoDeSeccion(c.seccion)) ? `<a class="fl-btn" href="#/sup/${c.seccion}">Ver ${esc(c.pantalla)}</a>` : ''}
        <button type="button" class="fl-btn" data-fl="cerrar">Cerrar</button></div>
      <dl>${dato('Qué se lee', esc(c.lee), esc(c.nota || ''))}
        ${dato('Script que la lleva', `<code>${nombre}</code> ${cada}`, esc(h.texto))}
        ${dato('Dónde queda en Firebase', `<code>${esc(c.queda)}</code>`)}
        ${dato('Último dato que llegó', esc(cuando(c.ida)))}
        ${dato('Qué vuelve a la planilla', c.vuelta ? esc(c.vuelve) : 'Nada: de esta planilla solo se lee.', c.vuelta ? `Último cambio cargado: ${esc(cuando(c.vuelta))}` : '')}</dl>`;
    if (caj.dataset.html !== html) { caj.dataset.html = html; caj.innerHTML = html; }
  };
  const elegir = i => {
    elegido = i === elegido ? -1 : i; pintar();
    if (elegido >= 0) el('[data-fl-detalle]').scrollIntoView({ block: 'nearest' });
  };

  // Escuchas en vivo: solo el documento más nuevo de cada dato (pocas lecturas)
  /** @type {Object<string, FuenteFlujo>} */
  const fuentes = {};
  CAMINOS.forEach(c => { fuentes[clave(c.ida)] = c.ida; if (c.vuelta) fuentes[clave(c.vuelta)] = c.vuelta; });
  Object.entries(fuentes).forEach(([k, f]) => {
    S.subs.push(db.escucharUltimoCambio(f, (ms, datos) => {
      if (datos && datos.planilla) CAMINOS.filter(c => clave(c.ida) === k).forEach(c => { info.planilla[c.planilla] = String(datos.planilla); });
      if (f.ruta === 'francos/indice') info.francos = (datos && datos.sync) || null;
      const antes = estado[k];
      // (al abrir puede venir primero la copia guardada y después la del servidor: solo cuenta lo que pasó recién)
      const llego = !!(antes && antes.listo && ms > (antes.ms || 0) && Date.now() - ms < 180000);
      estado[k] = { ms: ms || (antes && antes.ms) || 0, listo: true, nuevo: llego ? Date.now() + NUEVO_MS : (antes && antes.nuevo) || 0 };
      if (llego) {
        const es = CAMINOS.filter(c => clave(c.ida) === k), vs = CAMINOS.filter(c => c.vuelta && clave(c.vuelta) === k);
        el('[data-fl-ultimo]').textContent = `${reloj.format(Date.now())} · ` + (es.length
          ? `Llegó un cambio de ${es.map(c => c.planilla).join(' / ')} a ${es.map(c => c.pantalla).join(' y ')}.`
          : `Se cargó un cambio en el portal que va a ${vs.map(c => c.planilla).join(' / ')}.`);
      }
      pintar();
    }, () => { estado[k] = { error: true, listo: true }; pintar(); }));
  });

  // Pie: lo que dejan PanelTecnico.gs y ConsumosPortal.gs (por ahora solo lo lee el administrador)
  const pie = { rev: 0 };
  const num = x => String(x).replace('.', ',');
  const pintarRev = () => { el('[data-fl-rev]').textContent = pie.rev ? haceCuanto(pie.rev) : '—'; };
  S.subs.push(db.escucharTecnico('estado', d => {
    if (!d || !caja.isConnected) return;
    info.estado = d; pie.rev = d.ms; pintarRev(); pintar();
    if (d.disparadores) el('[data-fl-tareas]').textContent = `${d.disparadores.length} activas`;
    if (d.copia && d.copia.fecha) {
      el('[data-fl-copia]').textContent = `${String(d.copia.fecha).split('-').reverse().join('/')} · Google Drive`;
      if (d.copia.total) el('[data-fl-docs]').textContent = `${d.copia.total} docs`;
    }
  }));
  S.subs.push(db.escucharTecnico('consumo', d => {
    if (!d || !caja.isConnected) return;
    info.consumo = d; pintar();
    if (!d.script) return;
    el('[data-fl-min]').textContent = `${num(d.script.ult24)} de ${(d.limites && d.limites.minutosScript) || 90}`;
  }));

  const hora = () => { el('[data-fl-hora]').textContent = reloj.format(Date.now()); };
  hora(); pintar();
  let n = 0;
  const t = setInterval(() => { hora(); if (++n % 5 === 0) { pintar(); pintarRev(); } }, 1000);
  S.subs.push(() => clearInterval(t));

  caja.addEventListener('keydown', ev => {
    const g = /** @type {Element} */ (ev.target).closest('[data-planilla]');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); elegir(Number(g.getAttribute('data-planilla'))); }
  });
  caja.addEventListener('click', ev => {
    const pl = /** @type {Element} */ (ev.target).closest('[data-planilla]');
    if (pl) { elegir(Number(pl.getAttribute('data-planilla'))); return; }
    const b = /** @type {HTMLElement|null} */ (/** @type {Element} */ (ev.target).closest('[data-fl]'));
    if (!b) return;
    if (b.dataset.fl === 'cerrar') {
      const g = /** @type {any} */ (caja.querySelector(`[data-planilla="${elegido}"]`));
      elegir(elegido); if (g) g.focus();
    } else if (b.dataset.fl === 'pausa') {
      const p = caja.classList.toggle('pausado');
      b.textContent = p ? 'Reanudar' : 'Pausar'; b.setAttribute('aria-pressed', String(p));
    } else if (b.dataset.fl === 'ejemplo') {
      ejemplo = !ejemplo; b.setAttribute('aria-pressed', String(ejemplo));
      b.textContent = ejemplo ? 'Volver a los datos reales' : 'Ver movimiento de ejemplo'; pintar();
    } else if (document.fullscreenElement) document.exitFullscreen();
    else if (caja.requestFullscreen) caja.requestFullscreen().catch(() => null);
  });
  const alCambiar = () => { const b = caja.querySelector('[data-fl=pantalla]'); if (b) b.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; };
  document.addEventListener('fullscreenchange', alCambiar);
  S.subs.push(() => { document.removeEventListener('fullscreenchange', alCambiar); if (document.fullscreenElement) document.exitFullscreen().catch(() => null); });
}

export { supFlujo };
