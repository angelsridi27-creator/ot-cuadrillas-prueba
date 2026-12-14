// Buscador general del panel: OT (y líneas), vehículos, herramientas, pañol y remitos.
// Busca en lo que el usuario tiene permiso de ver; los datos llegan en vivo y la lista se completa sola.
import * as db from '../db.js';
import { S, esc, puede } from '../nucleo.js';
import { coincideBusqueda, normalizar, fechaAR, avanceOT } from '../logica.js';
import { panelMain } from './gestion.js';

const MAX = 20;   // resultados por grupo

function supBuscar(q) {
  S.busq = { q, ots: null, veh: null, eq: null, pt: null, panol: null, rem: null };
  const b = S.busq, pintar = () => pintarBusqueda();
  const nada = () => {};
  if (puede('ots')) S.subs.push(db.escucharTodasLasOts(l => { b.ots = l; pintar(); }, nada));
  if (puede('vehiculos')) S.subs.push(db.escucharPortal('vehiculos', d => { b.veh = (d && d.flota) || []; pintar(); }, nada));
  if (puede('inventario') || puede('pertigas')) {
    S.subs.push(db.escucharEquipos(l => { b.eq = l || []; pintar(); }, nada));
    S.subs.push(db.escucharInv('pertigas', d => { b.pt = (d && d.lista) || []; pintar(); }, nada));
  }
  if (puede('panol')) S.subs.push(db.escucharInv('panol', d => { b.panol = (d && d.stock) || []; pintar(); }, nada));
  if (puede('remitos')) S.subs.push(db.escucharRemitos(l => { b.rem = l; pintar(); }, nada));
  pintarBusqueda();
}

/** Arma los grupos de resultados a partir de lo que ya llegó */
function resultados() {
  const b = S.busq, q = b.q, c = t => coincideBusqueda(t, q);
  // Primero lo que tiene la frase tal cual ("cuadrilla 1"), después lo que tiene las palabras sueltas
  const frase = normalizar(q);
  const primero = (l, t) => l.map(x => [normalizar(t(x)).includes(frase) ? 0 : 1, x]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  const grupos = [];
  if (b.ots) {
    const txtOt = o => [o.nro, o.linea, o.codigoLinea, o.cuadrilla, ...(o.items || []).map(i => i.pq + ' ' + i.txt)].join(' ');
    const ots = primero(b.ots.filter(o => c(txtOt(o))), txtOt);
    const lineas = [...new Set(b.ots.map(o => o.linea).filter(l => l && c(l)))];
    if (lineas.length) grupos.push({ titulo: 'Líneas', items: lineas.map(l => {
      const de = b.ots.filter(o => o.linea === l), ab = de.filter(o => o.estado !== 'cerrada').length;
      return { href: '#/sup/buscar/' + encodeURIComponent(l), t: l, s: `${de.length} OT · ${ab} abierta${ab === 1 ? '' : 's'}` };
    }) });
    if (ots.length) grupos.push({ titulo: 'Órdenes de trabajo', items: ots.map(o => {
      const a = avanceOT(o);
      return { href: '#/ot/' + encodeURIComponent(o.id), t: `OT ${o.nro} · ${o.linea}`, s: `${o.cuadrilla} · ${fechaAR(o.fechaEmision)} · ${o.estado === 'cerrada' ? 'Cerrada' : a.pct + '% hecho'}` };
    }) });
  }
  if (b.veh) {
    const txtV = x => [x.interno, x.patente, x.tipo, x.marca, x.modelo, x.asignada, x.ubicacion, x.equipo].join(' ');
    const v = primero(b.veh.filter(x => c(txtV(x))), txtV);
    if (v.length) grupos.push({ titulo: 'Vehículos', items: v.map(x => ({ href: '#/sup/vehiculos/' + encodeURIComponent(x.id), t: `${x.interno} · ${x.patente}`, s: [x.tipo, x.asignada, x.estado].filter(Boolean).join(' · ') })) });
  }
  if (b.eq || b.pt) {
    const txtH = x => [x.c, x.d, x.tipo, x.u, x.det].join(' ');
    const h = primero([...(b.eq || []), ...(b.pt || [])].filter(x => c(txtH(x))), txtH);
    if (h.length) grupos.push({ titulo: 'Herramientas', items: h.map(x => ({ href: '#/sup/inv/' + encodeURIComponent(x.id), t: `${x.c} · ${x.d}`, s: [x.u, x.e].filter(Boolean).join(' · ') })) });
  }
  if (b.panol) {
    const p = b.panol.filter(x => c([x.m, x.d, x.cat, x.ub].join(' ')));
    if (p.length) grupos.push({ titulo: 'Pañol', items: p.map(x => ({ href: '#/sup/panol', t: `${x.m} · ${x.d}`, s: `Stock ${x.st} ${x.un || ''}${x.ub ? ' · ' + x.ub : ''}` })) });
  }
  if (b.rem) {
    const r = b.rem.filter(x => c([x.nro, ...(x.nros || []), x.tipoNombre, x.destino && x.destino.nombre, x.destino && x.destino.senor, ...(x.items || []).map(i => i.d)].join(' ')));
    if (r.length) grupos.push({ titulo: 'Remitos', items: r.map(x => ({ href: '#/sup/remitosp/' + encodeURIComponent(x.id), t: `Remito ${x.nro}${x.destino ? ' · ' + (x.destino.nombre || x.destino.senor || '') : ''}`, s: `${fechaAR(x.fecha)} · ${x.estado}` })) });
  }
  return grupos;
}

function pintarBusqueda() {
  const b = S.busq;
  if (!b || !document.getElementById('panel-main')) return;
  const cargando = ['ots', 'veh', 'eq', 'panol', 'rem'].some(k => b[k] === null && esperado(k));
  const grupos = resultados();
  const total = grupos.reduce((s, g) => s + g.items.length, 0);
  panelMain(`
    <div class="panel-cab"><div><h1>Buscar</h1><p class="gris">Líneas, OT, vehículos, herramientas, pañol y remitos.</p></div></div>
    <form class="buscar-grande" data-form="buscar" role="search">
      <input type="search" name="q" value="${esc(b.q)}" placeholder="Ej.: C-397, aparejo, línea 132, remito 0012…" aria-label="Buscar" autocomplete="off">
      <button class="btn btn-primario" type="submit">Buscar</button>
    </form>
    ${!b.q.trim() ? '<div class="vacio"><strong>Escribí qué buscás</strong></div>'
      : !total ? `<div class="vacio"><strong>${cargando ? 'Buscando…' : 'No se encontró nada'}</strong>${cargando ? '' : '<span>Probá con menos palabras o parte del código.</span>'}</div>`
      : `<p class="gris chico">${total} resultado${total === 1 ? '' : 's'}${cargando ? ' · buscando más…' : ''}</p>
        ${grupos.map(g => `<section class="tarjeta buscar-grupo"><h2 class="sub-portal">${g.titulo} <span class="gris">${g.items.length}</span></h2>
          <ul class="buscar-lista">${g.items.slice(0, MAX).map(i => `<li><a href="${esc(i.href)}"><strong>${esc(i.t)}</strong><span class="chico gris">${esc(i.s)}</span></a></li>`).join('')}</ul>
          ${g.items.length > MAX ? `<p class="chico gris">Y ${g.items.length - MAX} más: afiná la búsqueda.</p>` : ''}</section>`).join('')}`}`);
  const i = document.querySelector('.buscar-grande input');
  if (i && document.activeElement === document.body) /** @type {HTMLInputElement} */ (i).focus();
}

const esperado = k => ({ ots: puede('ots'), veh: puede('vehiculos'), eq: puede('inventario') || puede('pertigas'), panol: puede('panol'), rem: puede('remitos') })[k];

export { supBuscar };
