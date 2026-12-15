// Remitos del portal: emitir, lista y detalle.
import * as db from '../db.js';
import { hoyISO, fechaAR, tipoRemito, tipoPorDestino, textoDestinatario, proximoRemitoHta, avisosItemRemito, ESTADOS_REMITO, remitosSinFirmar } from '../logica.js';
import { asegurarDestinatarios } from './destinatarios.js';
import { S, esc, esSup, puede, toast } from '../nucleo.js';
import { chip } from './portal.js';
import { cargarHerramientas, todasHtas, listoHtas } from './herramientas.js';
import { panelMain } from './gestion.js';
import { navegar } from '../main.js';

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
    const { generarPdfRemito } = await import('../pdf-remito.js');
    const bytes = await generarPdfRemito(r);
    const url = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${r.nro}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (err) { toast('No se pudo armar el PDF: ' + err.message, 'error'); }
}

// ---------- Emitir ----------
function remitoVacio() {
  return { id: nuevoIdRemito(), destId: '', dq: '', fecha: hoyISO(), obs: '', q: '', items: [],
    destino: { senor: '', nombre: '', tel: '', localidad: '', domicilio: '', cp: '', provincia: '', cuit: '', ubic: '', div: '' } };
}
function supRemitoNuevo() {
  if (!S.rn) S.rn = remitoVacio();
  panelMain('<p class="nota">Cargando herramientas y pañol…</p>');
  asegurarDestinatarios(pintarRemitoNuevo);
  cargarHerramientas(pintarRemitoNuevo);
  S.subs.push(db.escucharInv('panol', d => { S.panol = d; pintarRemitoNuevo(); }));
}
const htaDe = id => todasHtas().find(h => h.id === id);
const stockDe = m => ((S.panol && S.panol.stock) || []).find(x => x.m === m);
/** Destinatario elegido, clase, tipo interno y estado de las herramientas (el remito no muestra el tipo). */
function destRN() { return (S.destinatarios || []).find(d => d.id === S.rn.destId) || null; }
function tipoRN(items) {
  const d = destRN();
  return tipoPorDestino(d ? d.clase : 'persona', items || itemsRN());
}
function itemsRN() {
  return S.rn.items.map(it => it.k === 'hta' ? { ...it, h: htaDe(it.id) || {} } : it.k === 'panol' ? { ...it, s: stockDe(it.m), st: (stockDe(it.m) || {}).st } : it);
}
function pintarRemitoNuevo() {
  if (!S.rn || !document.getElementById('panel-main') || !listoHtas() || S.panol === undefined || S.destinatarios === undefined) return;
  if (document.querySelector('[data-form=remito-nuevo]')) { pintarDestRN(); pintarItemsRN(); return; } // ya está el formulario: no se pierde lo escrito
  const r = S.rn;
  const prueba = S.invRes && S.invRes.planilla === '1EjuJg0qeFVc0LOYW96xBKTP5d8T_ntYs9szfl7gisyw';
  panelMain(`
    <div class="panel-cab"><div><h1>Emitir remito</h1>
      <p class="gris">Se registra en ${prueba ? '<b class="texto-naranja">las planillas de prueba</b>' : 'Inventario Htas y Gestión de Stock - Pañol'} y queda <b>sin firmar</b> hasta que lo marques como firmado.</p></div>
      <a class="btn btn-secundario" href="#/sup/remitosp">Ver remitos</a></div>
    <form class="rem-form" data-form="remito-nuevo" novalidate>
      <section class="tarjeta">
        <h2 class="sub-portal">1 · Para quién</h2>
        <div data-rn-dest></div>
        <label class="rem-fecha">Fecha<input type="date" data-rn="fecha" value="${esc(r.fecha)}" required></label>
      </section>
      <section class="tarjeta">
        <h2 class="sub-portal">2 · Qué se entrega</h2>
        <div class="rem-buscar"><input type="search" data-rn-buscar value="${esc(r.q)}" placeholder="Buscá por código interno, matrícula o descripción…" autocomplete="off" aria-label="Buscar artículo"></div>
        <div data-rn-res></div>
        <div data-rn-items></div>
      </section>
      <section class="tarjeta">
        <label>Observaciones <span class="gris">(opcional, salen en el remito)</span><textarea data-rn="obs" rows="2" maxlength="500">${esc(r.obs)}</textarea></label>
      </section>
      <div data-rn-pie></div>
    </form>`);
  pintarDestRN();
  pintarResultadosRN();
  pintarItemsRN();
}

/** Bloque "Para quién": buscador de la base de destinatarios o la ficha del elegido. */
function pintarDestRN() {
  const el = document.querySelector('[data-rn-dest]'); if (!el || !S.rn) return;
  const r = S.rn, d = destRN();
  if (!d) {
    const q = (r.dq || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const activos = (S.destinatarios || []).filter(x => x.activo !== false);
    const res = q.length < 2 ? [] : activos.filter(x => textoDestinatario(x).includes(q)).slice(0, 8);
    el.innerHTML = `${activos.length ? '' : `<p class="nota">La base de destinatarios está vacía. <a href="#/sup/destinatarios">Cargá los destinatarios</a> para poder emitir.</p>`}
      <div class="rem-buscar"><input type="search" data-rn-dest-buscar value="${esc(r.dq)}" placeholder="Buscá por nombre, sector o empresa…" autocomplete="off" aria-label="Buscar destinatario"></div>
      ${q.length >= 2 ? `<ul class="rem-res">${res.map(x => `<li><button type="button" data-accion="rn-dest" data-id="${esc(x.id)}">
        <b>${esc(x.senor || x.nombre)}</b><span>${esc(x.senor ? x.nombre || '' : '')}<br><span class="chico gris">${esc([x.tel, x.localidad].filter(Boolean).join(' · '))}</span></span><i></i></button></li>`).join('')}
        <li><a class="btn-res" href="#/sup/destinatarios" data-accion="dest-nuevo">+ <span>No está en la lista: agregar un destinatario nuevo</span></a></li></ul>` : ''}`;
    return;
  }
  const ubics = (S.invRes && S.invRes.ubicaciones) || [];
  const divs = [...new Set(((S.panol && S.panol.divisiones) || []).filter(Boolean))];
  el.innerHTML = `<div class="rem-dest-elegido">
      <div><b>${esc(d.senor || d.nombre)}</b>${d.senor && d.nombre ? ' · ' + esc(d.nombre) : ''}
        <p class="chico gris">${esc([d.tel, d.domicilio, d.localidad, d.provincia, d.cuit ? 'CUIT ' + d.cuit : ''].filter(Boolean).join(' · ') || 'Sin más datos cargados')}</p></div>
      <div class="rem-dest-acc"><a class="enlace" href="#/sup/destinatarios">Editar datos</a>
        <button type="button" class="btn btn-secundario btn-chico" data-accion="rn-dest-cambiar">Cambiar</button></div>
    </div>
    <div class="rem-campos">
      <label>Nombre <span class="gris">(quien recibe, en este remito)</span><input data-rn="destino.nombre" value="${esc(r.destino.nombre)}"></label>
      <label>Dónde quedan las herramientas<select data-rn="destino.ubic"><option value="">Elegí la ubicación…</option>${[...new Set([...(r.destino.ubic ? [r.destino.ubic] : []), ...ubics])].map(u => `<option ${r.destino.ubic === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      ${divs.length ? `<label>División <span class="gris">(para el pañol)</span><select data-rn="destino.div"><option value="">—</option>${divs.map(x => `<option ${r.destino.div === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
    </div>`;
}

/** Elige un destinatario de la base: completa los datos del remito. */
function elegirDestRN(id) {
  const d = (S.destinatarios || []).find(x => x.id === id); if (!d || !S.rn) return;
  const t = tipoRemito(tipoPorDestino(d.clase, itemsRN()));
  S.rn.destId = id; S.rn.dq = '';
  S.rn.destino = { senor: d.senor || '', nombre: d.nombre || '', tel: d.tel || '', localidad: d.localidad || '', domicilio: d.domicilio || '',
    cp: d.cp || '', provincia: d.provincia || '', cuit: d.cuit || '', ubic: d.ubic || t.ubic || '', div: d.div || '' };
  pintarDestRN(); pintarItemsRN();
}
function cambiarDestRN() { if (!S.rn) return; S.rn.destId = ''; pintarDestRN(); pintarItemsRN(); document.querySelector('[data-rn-dest-buscar]')?.focus(); }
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
    .sort((a, b) => Number(a.e === 'BAJA') - Number(b.e === 'BAJA') || empieza(a) - empieza(b) || a.c.localeCompare(b.c)).slice(0, 8);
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
  const avisos = items.map(it => avisosItemRemito(it, tipoRN(items), r.destino.ubic));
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
  if (!destRN()) p.push('Elegí a quién va el remito.');
  if (items.some(it => it.k === 'hta') && !r.destino.ubic) p.push('Elegí dónde quedan las herramientas.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) p.push('Elegí la fecha.');
  if (avisos.some(a => a.some(x => x.bloquea))) p.push('Corregí los artículos marcados en rojo.');
  return p;
}
function pintarPieRN(items, avisos) {
  if (!S.rn) return;
  items = items || itemsRN();
  avisos = avisos || items.map(it => avisosItemRemito(it, tipoRN(items), S.rn.destino.ubic));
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
  const tipo = tipoRN(items);
  const avisos = items.map(it => avisosItemRemito(it, tipo, S.rn.destino.ubic));
  if (problemasRN(items, avisos).length || S.rnEnviando) return;
  const r = S.rn, dest = destRN();
  const htas = items.filter(it => it.k === 'hta');
  if (!confirm(`¿Emitir el remito para ${r.destino.nombre || r.destino.senor}?\n\n${items.length} artículo${items.length === 1 ? '' : 's'}${htas.length ? `; ${htas.length} herramienta${htas.length === 1 ? '' : 's'} pasa${htas.length === 1 ? '' : 'n'} a "${r.destino.ubic}"` : ''}. Se registra en las planillas al instante.`)) return;
  // El tipo no se muestra: lo deduce el destinatario y solo sirve para las planillas (movimiento y estado de las herramientas)
  const payload = { tipo, fecha: r.fecha, estado: tipoRemito(tipo).estado, obs: r.obs.trim(), destino: { ...r.destino, destId: r.destId },
    items: items.map(it => it.k === 'hta' ? { k: 'hta', c: it.h.c || it.id } : it.k === 'panol' ? { k: 'panol', m: it.m, q: Number(it.q) } : { k: 'libre', d: it.d.trim(), q: Number(it.q) || 1 }) };
  S.rnEnviando = true; pintarPieRN();
  try {
    const rem = await db.emitirRemito(r.id, payload);
    S.rn = null; S.rnEnviando = false;
    // la primera vez que se elige una ubicación para ese destinatario, queda guardada para la próxima
    if (dest && !dest.ubic && payload.destino.ubic && htas.length) db.ponerUbicDestinatario(dest.id, payload.destino.ubic).catch(() => {});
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
/** Selector de la pantalla Remitos: los emitidos desde el portal o los históricos de la planilla vieja. */
function selectorRemitos(actual) {
  if (!(puede('remitos') && puede('remitosHist'))) return '';
  const op = (v, ruta, t) => `<a class="seg-op ${actual === v ? 'activo' : ''}" href="#/sup/${ruta}" ${actual === v ? 'aria-current="page"' : ''}>${t}</a>`;
  return `<nav class="seg-remitos" aria-label="Qué remitos ver">${op('portal', 'remitosp', 'Del portal')}${op('hist', 'remitos', 'Históricos (planilla vieja)')}</nav>`;
}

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
    ${selectorRemitos('portal')}
    <div class="kpis-portal">${k('todos', 'Todos')}${k('emitido', 'Sin firmar', 'emitido')}${k('firmado', 'Firmados', 'firmado')}${n('anulado') ? k('anulado', 'Anulados', 'anulado') : ''}</div>
    <div class="av-controles"><input type="search" data-filtro-rem="q" placeholder="Buscar número, persona, código…" value="${esc(f.q)}"></div>
    ${lista.length ? `<ul class="rem-lista">${lista.map(r => `<li><a href="#/sup/remitosp/${esc(r.id)}">
      <div class="rem-l-cab"><b class="mono">${esc(r.nro)}</b>${chipEstadoRem(r.estado)}</div>
      <span>${r.fecha ? fechaAR(r.fecha) : ''} · <b>${esc((r.destino && (r.destino.nombre || r.destino.senor)) || '')}</b>${r.destino && r.destino.nombre && r.destino.senor ? ' <span class="gris">(' + esc(r.destino.senor) + ')</span>' : ''}</span>
      <span class="chico gris">${(r.items || []).length} artículo${(r.items || []).length === 1 ? '' : 's'}: ${esc((r.items || []).slice(0, 4).map(i => i.c || i.m || i.d).join(', '))}${(r.items || []).length > 4 ? '…' : ''} · por ${esc(r.emisor ? r.emisor.nombre : '')}</span>
    </a></li>`).join('')}</ul>`
      : `<div class="vacio"><strong>${todos.length ? 'Ningún remito coincide' : 'Todavía no se emitió ningún remito desde el portal'}</strong><span>${todos.length ? '' : 'Los remitos viejos están en "Históricos", arriba.'}</span></div>`}
  </div>`);
}
function fichaRemito(id) {
  const r = (S.remitos || []).find(x => x.id === id);
  if (!r) return panelMain(`<div data-pantalla-remitos><a class="volver-portal" href="#/sup/remitosp">‹ Remitos</a><p class="nota">${S.remSub ? 'Buscando el remito…' : 'No se encontró el remito.'}</p></div>`);
  const d = r.destino || {};
  const dato = (t, x) => x ? `<div><span class="chico gris">${t}</span><strong>${esc(x)}</strong></div>` : '';
  panelMain(`<div data-pantalla-remitos>
    <a class="volver-portal" href="#/sup/remitosp">‹ Remitos</a>
    <div class="panel-cab"><div><span class="etiqueta">Remito</span><h1 class="mono">${esc(r.nro)}</h1>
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

export { selectorRemitos, elegirDestRN, cambiarDestRN, pintarDestRN, globoRem, asegurarRemitos, supRemitoNuevo, supRemitos, chipEstadoRem, descargarPdfRemito, pintarResultadosRN, pintarItemsRN, pintarPieRN, emitirRN, pintarRemitos };
