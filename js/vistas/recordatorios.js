// Recordatorios personales.
import * as db from '../db.js';
import { hoyISO, estadoRecordatorio, alertasRecordatorios, textoFechaRecordatorio, ordenarRecordatorios } from '../logica.js';
import { FIRMA } from '../config.js';
import { S, esc, esSup, puede, render, icono } from '../nucleo.js';
import { encabezado } from './cuadrilla.js';
import { panelMain } from './gestion.js';

// ---------------- Recordatorios personales ----------------
// Cada usuario ve y maneja solo los suyos. El globito rojo cuenta los vencidos y los de hoy.

const globoRec = () => { const n = alertasRecordatorios(S.rec); return `<span class="globo" data-globo-rec ${n ? '' : 'hidden'}>${n}</span>`; };
const botonCampana = () => `<a class="btn-icono campana" href="#/rec" aria-label="Recordatorios">${icono.campana}${globoRec()}</a>`;

function actualizarGlobos() {
  const n = alertasRecordatorios(S.rec);
  document.querySelectorAll('[data-globo-rec]').forEach(g => { g.textContent = String(n); g.hidden = !n; });
  // Número en el ícono de la app instalada (en los teléfonos y computadoras que lo permiten)
  try { if ('setAppBadge' in navigator) { n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } } catch (_) { /* no disponible */ }
}

/** r: el que se edita (null = nuevo). fecha: la que trae puesta uno nuevo. paraOtros: ofrecer mandárselo a otros. */
function formRecordatorio(r = null, fecha = '', paraOtros = true) {
  const id = r ? r.id : '';
  return `
  <form class="rec-form ${r ? 'rec-form-editar' : 'tarjeta'}" data-form="${r ? 'rec-editar' : 'rec-nuevo'}" ${id ? `data-id="${esc(id)}"` : ''} ${fecha ? `data-fecha="${esc(fecha)}"` : ''} novalidate>
    ${r ? '' : '<strong class="rec-form-titulo">Nuevo recordatorio</strong>'}
    <input name="texto" maxlength="200" required placeholder="¿Qué tenés que recordar?" value="${esc(r ? r.texto : '')}" aria-label="Recordatorio">
    <div class="rec-form-fila">
      <label>Fecha<input type="date" name="fecha" required value="${esc(r ? r.fecha : fecha || hoyISO())}"></label>
      <label>Hora <span class="gris">(opcional)</span><input type="time" name="hora" value="${esc(r ? r.hora || '' : '')}"></label>
    </div>
    ${puede('calendario') ? `<label class="rec-repite">Se repite<select name="repite">${[['', 'No'], ['semana', 'Cada semana'], ['mes', 'Cada mes']].map(([v, t]) => `<option value="${v}" ${(r && r.repite || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
    <textarea name="nota" maxlength="1000" rows="2" placeholder="Nota (opcional)" aria-label="Nota">${esc(r ? r.nota || '' : '')}</textarea>
    ${!r && paraOtros && esSup() ? elegirDestinatarios() : ''}
    <div class="rec-form-botones">
      ${r ? '<button type="button" class="btn" data-accion="rec-cancelar">Cancelar</button>' : ''}
      <button type="submit" class="btn btn-primario">${r ? 'Guardar' : 'Agregar'}</button>
    </div>
  </form>`;
}

// Los supervisores pueden mandarle un recordatorio a otros usuarios (le aparece en su lista, con "De: …")
function elegirDestinatarios() {
  if (!S.recUsuarios) {
    S.recUsuarios = [];
    db.listarUsuarios().then(l => {
      S.recUsuarios = l.filter(u => u.id !== (S.user && S.user.uid) && u.activo !== false && !u.demo);
      const c = document.querySelector('[data-rec-para-lista]');
      if (c) c.innerHTML = opcionesDestinatarios();
    }).catch(() => {});
  }
  return `<details class="rec-para" data-rec-para>
    <summary>Para: <span data-rec-para-resumen>solo yo</span></summary>
    <label class="rec-para-yo"><input type="checkbox" name="para" value="yo" checked> Yo</label>
    <div class="rec-para-lista" data-rec-para-lista>${opcionesDestinatarios()}</div>
  </details>`;
}
function opcionesDestinatarios() {
  const l = S.recUsuarios || [];
  if (!l.length) return '<span class="chico gris">Cargando usuarios…</span>';
  const rol = { supervisor: 'Supervisores', operario: 'Cuadrillas', inspector: 'Inspectores de poda' };
  return Object.entries(rol).map(([k, t]) => {
    const g = l.filter(u => u.rol === k);
    return g.length ? `<fieldset><legend>${t}</legend>${g.map(u => `<label><input type="checkbox" name="para" value="${esc(u.id)}" data-nombre="${esc(u.nombre || u.usuario)}"> ${esc(u.nombre || u.usuario)}${u.cuadrilla ? ` <span class="gris chico">${esc(u.cuadrilla)}</span>` : ''}</label>`).join('')}</fieldset>` : '';
  }).join('');
}
/** Actualiza el "Para: …" del formulario según lo tildado */
function resumenDestinatarios() {
  const marcados = [...document.querySelectorAll('[data-rec-para] input[name=para]:checked')];
  const nombres = marcados.map(i => i.value === 'yo' ? 'yo' : i.dataset.nombre);
  const s = document.querySelector('[data-rec-para-resumen]');
  if (s) s.textContent = !nombres.length ? 'nadie' : nombres.length === 1 && nombres[0] === 'yo' ? 'solo yo' : nombres.length <= 3 ? nombres.join(', ') : `${nombres.length} personas`;
}

function itemRecordatorio(r, ahora) {
  if (S.recEditando === r.id) return `<li class="rec-item rec-editando">${formRecordatorio(r)}</li>`;
  const e = estadoRecordatorio(r, ahora);
  return `
  <li class="rec-item rec-${e}">
    <button class="rec-check" data-accion="rec-hecho" data-id="${esc(r.id)}" aria-pressed="${r.hecho ? 'true' : 'false'}" aria-label="${r.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}">${r.hecho ? icono.ok : ''}</button>
    <div class="rec-cuerpo">
      <strong>${esc(r.texto)}</strong>
      ${r.de && r.de.uid !== (S.user && S.user.uid) ? `<span class="rec-de">De: ${esc(r.de.nombre)}</span>` : ''}
      <span class="rec-fecha">${e === 'vencido' ? 'Vencido · ' : ''}${esc(textoFechaRecordatorio(r, ahora))}${r.repite && !r.hecho ? (r.repite === 'mes' ? ' · cada mes' : ' · cada semana') : ''}</span>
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
  if (S.pintarCalendario) S.pintarCalendario();   // si está abierto el Calendario, también
}

function supRecordatorios() {
  S.recEditando = null;
  panelMain(`
    <div class="panel-cab"><div><h1>Recordatorios</h1><p class="gris">Son personales: solo los ves vos. También podés mandarle uno a otro usuario: le aparece en su lista.</p></div></div>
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
  S.recSub = db.escucharRecordatorios(uid, lista => { S.rec = lista; actualizarGlobos(); pintarRecordatorios(); document.dispatchEvent(new Event('recordatorios')); },
    err => console.warn('recordatorios', err));
  // Al pasar la hora o el día, un recordatorio "próximo" pasa a "hoy" o "vencido"
  if (!S.recReloj) S.recReloj = setInterval(() => { actualizarGlobos(); if (!document.querySelector('.rec-editando, .rec-form :focus')) pintarRecordatorios(); }, 60000);
}

export { formRecordatorio, itemRecordatorio, resumenDestinatarios, botonCampana, globoRec, supRecordatorios, actualizarGlobos, pintarRecordatorios, iniciarRecordatorios, vistaRecordatorios };
