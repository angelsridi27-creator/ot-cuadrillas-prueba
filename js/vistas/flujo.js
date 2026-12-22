// Flujo de la información en vivo (desde 1.39.0): de cada planilla, por su script, a Firebase y a las
// pantallas del portal. Las líneas se mueven según la última vez que cambió cada dato en la base; cuando
// llega un cambio con la pantalla abierta, esa línea se ilumina. Permiso "flujo": nadie lo tiene por
// defecto, salvo el administrador.
import * as db from '../db.js';
import { ES_PRUEBA } from '../config.js';
import { S, esc, puede, permisoDeSeccion } from '../nucleo.js';
import { estadoFlujo } from '../logica.js';
import { haceCuanto } from './actualizado.js';
import { panelMain } from './gestion.js';

/**
 * Cada camino. ida: qué fecha de la base dice cuándo llegó algo de la planilla.
 * vuelta: cuándo se cargó algo en el portal (o en la app de poda) que después va a la planilla.
 * @typedef {{ruta: string, campo: string, items?: string[]}} FuenteFlujo
 * @typedef {{planilla: string, hoja: string, script: number, pantalla: string, seccion: string, ida: FuenteFlujo, vuelta?: FuenteFlujo}} Camino
 */

/** @type {Camino[]} */
const CAMINOS = [
  { planilla: 'OT Cuadrillas', hoja: 'hoja Reclamos', script: 0, pantalla: 'Emitir OT', seccion: 'emitir',
    ida: { ruta: 'reclamos', campo: 'actualizadoPlanilla' }, vuelta: { ruta: 'reclamos', campo: 'actualizado' } },
  { planilla: 'RelevamientoCBA', hoja: 'ListaGral · solo lectura', script: 0, pantalla: 'Mapa de reclamos', seccion: 'mapa',
    ida: { ruta: 'reclamos', campo: 'actualizadoPlanilla' } },
  { planilla: 'RAT - Termografía', hoja: 'inspecciones', script: 1, pantalla: 'Puntos calientes', seccion: 'termo',
    ida: { ruta: 'portal/termografia', campo: 'actualizado' } },
  { planilla: 'Listado de vehículos RAT', hoja: 'y una hoja por vehículo', script: 1, pantalla: 'Vehículos', seccion: 'vehiculos',
    ida: { ruta: 'portal/vehiculos', campo: 'actualizado' } },
  { planilla: 'APP_Poda', hoja: 'Poda · Control de Tramos', script: 2, pantalla: 'Avance de poda', seccion: 'avance',
    ida: { ruta: 'poda_tramos', campo: 'actualizadoPlanilla' }, vuelta: { ruta: 'poda_tramos', campo: 'actualizado' } },
  { planilla: 'Inventario Htas', hoja: 'Equipos · Movimientos', script: 3, pantalla: 'Inventario', seccion: 'inv',
    ida: { ruta: 'inv/resumen', campo: 'actualizado' }, vuelta: { ruta: 'remitos', campo: 'creado', items: ['hta'] } },
  { planilla: 'Gestión de Stock - Pañol', hoja: 'insumos y herrajes', script: 3, pantalla: 'Pañol', seccion: 'panol',
    ida: { ruta: 'inv/panol', campo: 'actualizado' }, vuelta: { ruta: 'remitos', campo: 'creado', items: ['panol'] } },
  { planilla: 'Licencia - Francos - 63o', hoja: 'licencias y francos', script: 4, pantalla: 'Licencias y francos', seccion: 'francos',
    ida: { ruta: 'francos/indice', campo: 'sync.en' }, vuelta: { ruta: 'francos', campo: 'act' } }
];
const SCRIPTS = [['SincronizarReclamos', 'cada 15 min'], ['portalSincronizar', 'cada 3 h'], ['podaAppSincronizar', 'cada 30 min'],
  ['invSincronizar', 'cada 15 min'], ['FrancosSync', 'al tocar Actualizar']];

// Medidas del dibujo (unidades del SVG)
const AN = 1120, AL = 604, ALTO = 54, PASO = 72, Y0 = 62;
const PX = 10, PW = 222, SX = 306, SW = 184, CX = 640, R = 78, QX = 888, QW = 222;
const yDe = i => Y0 + PASO * i;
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
    cajas.push(`<g class="fl-caja" data-planilla="${i}"><title></title><rect x="${PX}" y="${y - ALTO / 2}" width="${PW}" height="${ALTO}" rx="10"/>
      <text x="${PX + 14}" y="${y - 4}" class="fl-nombre">${esc(c.planilla)}</text><text x="${PX + 14}" y="${y + 15}" class="fl-sub">${esc(c.hoja)}</text></g>`);
    const caja = `<g class="fl-caja" data-pantalla="${i}"><title></title><rect x="${QX}" y="${y - ALTO / 2}" width="${QW}" height="${ALTO}" rx="10"/>
      <text x="${QX + 14}" y="${y - 4}" class="fl-nombre">${esc(c.pantalla)}</text><text x="${QX + 14}" y="${y + 15}" class="fl-sub">consultando…</text></g>`;
    cajas.push(puede(permisoDeSeccion(c.seccion)) ? `<a href="#/sup/${c.seccion}" aria-label="Abrir ${esc(c.pantalla)}">${caja}</a>` : caja);
  });
  SCRIPTS.forEach(([n, cada], k) => {
    const y = Y_SCRIPT[k], dy = (k - (SCRIPTS.length - 1) / 2) * 26;
    lineas.push(linea(curva(SX + SW, y, CX - borde(dy), CY + dy), '', `data-script="${k}"`));
    cajas.push(`<g class="fl-caja fl-script"><rect x="${SX}" y="${y - ALTO / 2}" width="${SW}" height="${ALTO}" rx="10"/>
      <text x="${SX + 14}" y="${y - 4}" class="fl-codigo">${n}</text><text x="${SX + 14}" y="${y + 15}" class="fl-sub">${cada}</text></g>`);
  });
  const cab = (x, t, ancla = 'start') => `<text x="${x}" y="16" class="fl-cab" text-anchor="${ancla}">${t}</text>`;
  return `<svg class="fl-svg" viewBox="0 0 ${AN} ${AL}" role="group" aria-label="Recorrido de los datos: planillas, scripts, Firebase y pantallas del portal">
    ${cab(PX, 'PLANILLAS')}${cab(SX, 'SCRIPTS')}${cab(CX, 'BASE', 'middle')}${cab(QX, 'PORTAL')}
    ${lineas.join('')}
    <circle class="fl-nucleo" cx="${CX}" cy="${CY}" r="${R}"/>
    <text x="${CX}" y="${CY - 6}" class="fl-firebase" text-anchor="middle">Firebase</text>
    <text x="${CX}" y="${CY + 15}" class="fl-sub" text-anchor="middle">base central</text>
    <text x="${CX}" y="${CY + 35}" class="fl-codigo" text-anchor="middle" data-fl-docs></text>
    ${cajas.join('')}</svg>`;
}

function supFlujo() {
  panelMain(`<section class="flujo" data-flujo>
    <div class="fl-cabeza"><div><h1>Flujo de la información</h1><p>Cada planilla, su script y dónde se ve en el portal. Se actualiza solo.</p></div>
      <div class="fl-botones"><span class="fl-vivo"><i></i>En vivo <b data-fl-hora></b></span>
        ${ES_PRUEBA ? '<button type="button" class="fl-btn" data-fl="ejemplo" aria-pressed="false">Ver movimiento de ejemplo</button>' : ''}
        <button type="button" class="fl-btn" data-fl="pausa" aria-pressed="false">Pausar</button>
        <button type="button" class="fl-btn" data-fl="pantalla">Pantalla completa</button></div></div>
    <div class="fl-ancho">${dibujo()}</div>
    <p class="fl-ultimo" role="status" data-fl-ultimo>Los cambios que lleguen con esta pantalla abierta se iluminan en el momento.</p>
    <dl class="fl-pie">
      <div><dt>Copia de seguridad</dt><dd data-fl-copia>—</dd></div>
      <div><dt>Minutos de scripts (24 h)</dt><dd data-fl-min>—</dd></div>
      <div><dt>Tareas automáticas</dt><dd data-fl-tareas>—</dd></div>
      <div><dt>Última revisión del sistema</dt><dd data-fl-rev>—</dd></div>
    </dl>
    <p class="fl-ref"><span class="r-ida"></span>Dato hacia el portal <span class="r-vuelta"></span>Cargado en el portal, vuelve a la planilla <span class="r-quieto"></span>Apagada: sin cambios en las últimas 24 horas</p>
  </section>`);
  const caja = /** @type {HTMLElement|null} */ (document.querySelector('[data-flujo]'));
  if (!caja) return;
  const el = sel => /** @type {HTMLElement} */ (caja.querySelector(sel));

  /** clave de la fuente → { ms, error, nuevo: hasta cuándo se ilumina } */
  const estado = {};
  let ejemplo = false;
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
    deScript.forEach((s, k) => marcar(caja.querySelector(`[data-script="${k}"]`), s.ida, s.vuelta, s.nuevo));
  };

  // Escuchas en vivo: solo el documento más nuevo de cada dato (pocas lecturas)
  /** @type {Object<string, FuenteFlujo>} */
  const fuentes = {};
  CAMINOS.forEach(c => { fuentes[clave(c.ida)] = c.ida; if (c.vuelta) fuentes[clave(c.vuelta)] = c.vuelta; });
  Object.entries(fuentes).forEach(([k, f]) => {
    S.subs.push(db.escucharUltimoCambio(f, ms => {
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
    pie.rev = d.ms; pintarRev();
    if (d.disparadores) el('[data-fl-tareas]').textContent = `${d.disparadores.length} activas`;
    if (d.copia && d.copia.fecha) {
      el('[data-fl-copia]').textContent = `${String(d.copia.fecha).split('-').reverse().join('/')} · Google Drive`;
      if (d.copia.total) el('[data-fl-docs]').textContent = `${d.copia.total} docs`;
    }
  }));
  S.subs.push(db.escucharTecnico('consumo', d => {
    if (!d || !d.script || !caja.isConnected) return;
    el('[data-fl-min]').textContent = `${num(d.script.ult24)} de ${(d.limites && d.limites.minutosScript) || 90}`;
  }));

  const hora = () => { el('[data-fl-hora]').textContent = reloj.format(Date.now()); };
  hora(); pintar();
  let n = 0;
  const t = setInterval(() => { hora(); if (++n % 5 === 0) { pintar(); pintarRev(); } }, 1000);
  S.subs.push(() => clearInterval(t));

  caja.addEventListener('click', ev => {
    const b = /** @type {HTMLElement|null} */ (/** @type {Element} */ (ev.target).closest('[data-fl]'));
    if (!b) return;
    if (b.dataset.fl === 'pausa') {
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
