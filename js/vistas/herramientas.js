// Inventario, a cargo de, afuera, pértigas, pañol y remitos históricos.
import * as db from '../db.js';
import { fechaAR, diasDesde, textoAntiguedad, estiloEstadoHta, htaAfuera, estadoEnsayo, partesUbicacion } from '../logica.js';
import { S, esc, esDueno, puede, toast } from '../nucleo.js';
import { fechaActualizado, linkHoja, chip } from './portal.js';
import { chipEstadoRem } from './remitos.js';
import { panelMain, kpiFijo } from './gestion.js';
import { selectorRemitos } from './remitos.js';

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
    <span>${r.fecha ? fechaAR(r.fecha) : ''} · ${esc(r.destino.nombre || r.destino.senor)}</span></a></li>`).join('')}</ul></section>` : '';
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
    <div class="panel-cab"><div><h1>A cargo de…</h1><p class="gris">Qué herramientas tiene cada persona, depósito o taller (sin contar las bajas). Entrá a una para ver el detalle y generar su informe en PDF.</p></div></div>
    <div class="kpis-portal">
      ${kpiFijo('Herramientas activas', activas.length, '#0B5D44')}
      ${kpiFijo('Personas y lugares', por.size, '#1F5FA8')}
      ${kpiFijo('Con más herramientas', Math.max(0, ...por.values()), '#8A5300', ([...por.entries()].sort((a, b) => b[1] - a[1])[0] || [''])[0] ? partesUbicacion([...por.entries()].sort((a, b) => b[1] - a[1])[0][0]).lugar || '' : '')}
    </div>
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
      <p class="gris">${lista.length} herramienta${lista.length === 1 ? '' : 's'} a cargo</p></div>
      ${lista.length ? `<button class="btn" data-accion="cargo-pdf" data-ubic="${esc(ubic)}">Generar informe (PDF)</button>` : ''}</div>
    ${[...porTipo.entries()].map(([t, l]) => `<section class="tarjeta"><h2 class="sub-portal">${esc(t)} · ${l.length}</h2>
      <ul class="cargo-lista">${l.map(h => `<li><a href="#/sup/inv/${encodeURIComponent(h.id)}"><b class="mono">${esc(h.c)}</b> ${esc(h.d)}</a> ${h.e !== 'OPERATIVO' ? chipEstadoHta(h.e) : ''}<span class="chico gris">${h.um && h.um.f ? 'desde ' + fechaAR(h.um.f) : ''}</span></li>`).join('')}</ul></section>`).join('')
      || '<div class="vacio"><strong>No tiene herramientas a cargo</strong></div>'}`);
}

/** Informe en PDF de lo que tiene a cargo una persona (mismo orden que la pantalla). */
async function descargarPdfCargo(ubic) {
  const lista = todasHtas().filter(h => h.u === ubic && h.e !== 'BAJA').sort((a, b) => (a.tipo || '').localeCompare(b.tipo || '') || a.c.localeCompare(b.c));
  const p = partesUbicacion(ubic);
  try {
    const { generarPdfCargo } = await import('../pdf-cargo.js');
    const bytes = await generarPdfCargo({ lugar: p.lugar || ubic, grupo: p.lugar ? p.grupo : '', lista, emitidoPor: (S.perfil && S.perfil.nombre) || '' });
    const url = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = `A cargo de ${(p.lugar || ubic).replace(/[\\/:*?"<>|]/g, '-')} ${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (err) { toast('No se pudo armar el informe: ' + err.message, 'error'); }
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
    <div class="panel-cab"><div><h1>Remitos</h1><p class="gris">${todos.length} remitos históricos de la planilla "Remito Tipo Materiales" (solo consulta).</p></div>${importar}</div>
    ${selectorRemitos('hist')}
    ${todos.length ? `<div class="av-controles">
      <input type="search" data-filtro-rh="q" placeholder="Buscar persona, destino, artículo, código…" value="${esc(f.q)}">
      <select data-filtro-rh="anio"><option value="">Todos los años</option>${anios.map(a => `<option value="${a}" ${f.anio === a ? 'selected' : ''}>${a === 'sin-fecha' ? 'Sin fecha' : a}</option>`).join('')}</select></div>
      <p class="chico gris">${lista.length} remito${lista.length === 1 ? '' : 's'}${lista.length > MAX ? `; se muestran los ${MAX} más recientes` : ''}.</p>
      <ul class="rh-lista">${lista.slice(0, MAX).map(itemRemitoHist).join('')}</ul>`
    : `<div class="vacio"><strong>Todavía no se importaron los remitos históricos</strong><span>${esDueno() ? 'Tocá "Importar archivo de remitos…" y elegí el archivo remitos-historicos.json.' : 'Los importa el administrador.'}</span></div>`}`);
}

export { descargarPdfCargo, supInventario, supCargo, supAfuera, supPertigas, supPanol, supRemitosHist, cargarHerramientas, todasHtas, listoHtas, pintarInventario, pintarPanol, pintarRemitosHist };
