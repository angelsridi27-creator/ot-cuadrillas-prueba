// Control de calidad de datos (desde 1.34.0): junta lo que está mal o incompleto en las planillas.
import * as db from '../db.js';
import * as mapaMod from '../mapa.js';
import { controlCalidad } from '../logica.js';
import { S, esc, puede } from '../nucleo.js';
import { cargarHerramientas, todasHtas, listoHtas } from './herramientas.js';
import { panelMain, kpiFijo } from './gestion.js';

export function supCalidad() {
  const f = S.calFuentes = { veh: undefined, termo: undefined, tramos: undefined, piquetes: undefined, geo: undefined };
  panelMain('<p class="nota">Revisando los datos…</p>');
  if (puede('vehiculos')) S.subs.push(db.escucharPortal('vehiculos', d => { f.veh = d; pintarCalidad(); }, () => { f.veh = null; pintarCalidad(); }));
  else f.veh = null;
  if (puede('inventario')) cargarHerramientas(pintarCalidad);
  if (puede('mapa')) {
    S.subs.push(db.escucharPortal('termografia', d => { f.termo = d; pintarCalidad(); }, () => { f.termo = null; pintarCalidad(); }));
    S.subs.push(db.escucharPortal('piquetes', d => { f.piquetes = d; pintarCalidad(); }, () => { f.piquetes = null; pintarCalidad(); }));
    S.subs.push(db.escucharPodaTramos(t => { f.tramos = t; pintarCalidad(); }, () => { f.tramos = []; pintarCalidad(); }));
    // la geometría del mapa sin cargar el mapa (solo los nombres de líneas y E.T.)
    fetch('data/geo.json').then(r => r.json()).then(g => { f.geo = g; pintarCalidad(); }).catch(() => { f.geo = null; pintarCalidad(); });
  } else { f.termo = f.tramos = f.piquetes = f.geo = null; }
}

export function pintarCalidad() {
  const f = S.calFuentes;
  if (!f || !document.getElementById('panel-main') || !location.hash.includes('/sup/calidad')) return;
  const esperando = f.veh === undefined || (puede('inventario') && !listoHtas()) || [f.termo, f.tramos, f.piquetes, f.geo].some(x => x === undefined);
  if (esperando) return;
  let reclamos = null;
  if (f.geo && f.tramos) reclamos = mapaMod.ubicar(mapaMod.reclamosDe({ tramos: f.tramos, termo: f.termo }), f.geo, (f.piquetes && f.piquetes.lista) || []);
  const controles = controlCalidad({
    flota: f.veh && f.veh.flota, htas: puede('inventario') && S.invEq ? todasHtas() : null,
    ubicaciones: (S.invRes && S.invRes.ubicaciones) || [], reclamos, termo: f.termo
  });
  const total = controles.reduce((a, c) => a + c.filas.length, 0);
  const abiertos = S.calAbiertos || (S.calAbiertos = {});
  panelMain(`
    <div class="panel-cab"><div><h1>Calidad de datos</h1>
      <p class="gris">Lo que está incompleto o escrito de otra forma en las planillas y hace que el portal muestre menos de lo que debería. Se corrige en la planilla; el portal se actualiza solo.</p></div></div>
    <div class="kpis-portal">
      ${kpiFijo('Cosas para revisar', total, total ? '#B3261E' : '#17734A')}
      ${controles.map(c => kpiFijo(c.titulo.replace(/ \(.*\)$/, '').replace(/ o con una ubicación.*$/, ''), c.filas.length, c.filas.length ? '#8A5300' : '#17734A')).slice(0, 3).join('')}
    </div>
    ${controles.map(c => `<section class="tarjeta cal-control">
      <details ${abiertos[c.id] ? 'open' : ''} data-cal="${c.id}">
        <summary><span class="cal-n ${c.filas.length ? 'mal' : 'bien'}">${c.filas.length ? c.filas.length : '✓'}</span>
          <span><b>${esc(c.titulo)}</b><br><span class="chico gris">Planilla: ${esc(c.planilla)}</span></span></summary>
        <p class="chico gris">${esc(c.ayuda)}</p>
        ${c.filas.length ? `<div class="tabla-caja"><table class="tabla"><thead><tr>${c.columnas.map(t => `<th>${esc(t)}</th>`).join('')}</tr></thead>
          <tbody>${c.filas.slice(0, 300).map(r => `<tr>${r.map((x, i) => `<td class="${i === 0 ? 'negrita' : ''}">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          ${c.filas.length > 300 ? `<p class="chico gris">Se muestran 300 de ${c.filas.length}.</p>` : ''}` : '<p class="chico">Todo bien: no hay nada para corregir.</p>'}
      </details></section>`).join('')}
    ${!controles.length ? '<div class="vacio"><strong>No tenés habilitada ninguna de las pantallas que se revisan</strong></div>' : ''}`);
}

// recuerda qué bloques quedaron abiertos (el evento toggle no burbujea: se escucha en captura)
document.addEventListener('toggle', e => {
  const d = /** @type {HTMLDetailsElement} */ (e.target);
  if (d && d.dataset && d.dataset.cal) (S.calAbiertos || (S.calAbiertos = {}))[d.dataset.cal] = d.open;
}, true);
