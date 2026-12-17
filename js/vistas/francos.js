// Licencias, francos y 63o del personal: la planilla mensual del sector, dentro del portal.
// Los datos están en francos/{AAAA-MM}; el Apps Script FrancosSync.gs (en la planilla) los mantiene
// iguales: lo cargado en el portal pasa a la planilla enseguida; la planilla pasa al portal con "Actualizar". Verla y cargarla son permisos que se habilitan uno por uno.
import * as db from '../db.js';
import { TIPOS_FRANCOS, COLOR_FERIADO, marcarDias, contarFrancos, idMes, textoDias, hoyISO } from '../logica.js';
import { URL_PLANILLA_FRANCOS, URL_FRANCOS_SCRIPT } from '../config.js';
import { S, esc, puede, toast } from '../nucleo.js';
import { panelMain, kpiFijo } from './gestion.js';
import { navegar } from '../main.js';
import { bajar, armarXlsx } from '../excel.js';

const NOMBRE_SEMANA = { L: 'lunes', M: 'martes o miércoles', J: 'jueves', V: 'viernes', S: 'sábado', D: 'domingo' };
const tipoDe = id => TIPOS_FRANCOS.find(t => t.id === id);
const fechaHora = f => {
  if (!f) return '';
  const d = typeof f === 'string' ? new Date(f) : typeof f.toDate === 'function' ? f.toDate() : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
};

/** Estado de la pantalla (se conserva al cambiar de mes) */
function estado() {
  S.fr = S.fr || { tipo: 'L', indice: undefined, doc: undefined, mes: '', arrastre: null, pendiente: false };
  return S.fr;
}

export function supFrancos(id) {
  const st = estado();
  if (!puede('francos')) { panelMain('<p class="nota">No tenés habilitado ver las licencias del personal.</p>'); return; }
  if (!puede('francosCargar') && st.tipo !== '') st.tipo = '';
  if (puede('francosCargar') && !st.tipo) st.tipo = 'L';
  st.pedido = /^\d{4}-\d{2}$/.test(id || '') ? id : '';
  st.doc = undefined;
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharFrancosIndice(ind => {
    st.indice = ind;
    elegirMes();
  }, err => { st.indice = null; st.error = err.message; pintarFrancos(); }));
}

/** Elige el mes a mostrar (el pedido en la dirección, el último visto, el actual o el último que haya) y lo escucha */
function elegirMes() {
  const st = estado();
  const meses = ((st.indice && st.indice.meses) || []).map(m => m.id);
  const actual = idMes(hoyISO());
  const mes = [st.pedido, st.mes, actual].find(m => m && meses.includes(m)) || meses[meses.length - 1] || '';
  if (mes !== st.mes || !st.sub) {
    if (st.sub) { try { st.sub(); } catch (_) { /* nada */ } }
    st.mes = mes; st.doc = undefined;
    if (mes) {
      st.sub = db.escucharFrancosMes(mes, (d, pend) => {
        st.doc = d; st.pendiente = pend;
        if (!st.arrastre) pintarFrancos();
      }, err => { st.doc = null; st.error = err.message; pintarFrancos(); });
      S.subs.push(() => { if (st.sub) { st.sub(); st.sub = null; } });
    }
  }
  pintarFrancos();
}

export function pintarFrancos() {
  const st = estado();
  const main = document.getElementById('panel-main');
  if (!main || !location.hash.includes('/sup/francos')) return;
  const cargar = puede('francosCargar');
  const meses = (st.indice && st.indice.meses) || [];
  const cab = `<div class="panel-cab"><div><h1>Licencias, francos y 63o</h1>
      <p class="gris">La planilla mensual del personal. Lo que se carga acá pasa solo a la planilla. Lo que se pinta en la planilla aparece acá cuando tocás <b>Actualizar</b>.</p></div>
      <div class="fila-botones">
        <button class="btn btn-primario" type="button" data-fr-actualizar ${st.actualizando ? 'disabled' : ''}>${st.actualizando ? 'Actualizando…' : 'Actualizar'}</button>
        ${URL_PLANILLA_FRANCOS ? `<a class="btn btn-secundario" href="${URL_PLANILLA_FRANCOS}" target="_blank" rel="noopener">Abrir la planilla ↗</a>` : ''}</div></div>`;
  if (st.indice === undefined || (st.mes && st.doc === undefined)) { panelMain(cab + '<p class="nota">Cargando…</p>'); conectarActualizar(); return; }
  if (!meses.length || !st.doc) {
    panelMain(cab + `<div class="vacio"><strong>Todavía no hay datos</strong><span>${st.error
      ? 'No se pudo leer la base (' + esc(st.error) + '). Puede faltar pegar las reglas nuevas en Firebase.'
      : 'Falta instalar la sincronización en la planilla (FrancosSync.gs). En cuanto corra por primera vez, aparecen todos los meses.'}</span></div>`);
    conectarActualizar();
    return;
  }
  const d = st.doc;
  const i = meses.findIndex(m => m.id === st.mes);
  const ant = meses[i - 1], sig = meses[i + 1];
  const actual = idMes(hoyISO());
  const hoyDia = st.mes === actual ? Number(hoyISO().slice(8, 10)) : 0;
  const fer = d.fer || '';
  // Totales del mes
  const tot = { L: 0, F: 0, P: 0, V: 0 };
  let conAlgo = 0;
  d.ag.forEach(a => { const c = contarFrancos(d.m[a.id]); Object.keys(tot).forEach(k => { tot[k] += c[k]; }); if (c.L + c.F + c.P + c.V) conAlgo++; });
  const nFer = (fer.match(/F/g) || []).length;

  const herramientas = cargar ? `<div class="fr-herr" role="toolbar" aria-label="Qué cargar">
      <span class="chico gris">Cargar:</span>
      ${TIPOS_FRANCOS.map(t => `<button type="button" class="fr-tipo ${st.tipo === t.id ? 'activo' : ''}" data-fr-tipo="${t.id}" aria-pressed="${st.tipo === t.id}">
        <i style="background:${t.color}"></i>${esc(t.nombre)}</button>`).join('')}
      <button type="button" class="fr-tipo ${st.tipo === '.' ? 'activo' : ''}" data-fr-tipo="." aria-pressed="${st.tipo === '.'}"><i class="fr-borrar"></i>Borrar</button>
      <button type="button" class="fr-tipo ${st.tipo === 'FER' ? 'activo' : ''}" data-fr-tipo="FER" aria-pressed="${st.tipo === 'FER'}"><i style="background:${COLOR_FERIADO}"></i>Feriado</button>
    </div>
    <p class="chico gris">${st.tipo === 'FER'
      ? 'Tocá el número de un día para marcarlo como feriado, o para sacarlo si ya lo es.'
      : 'Tocá un día de un agente, o arrastrá con el mouse sobre varios días seguidos. Si ya tenían eso mismo, se borra. Con Mayús + clic se marca desde el último día tocado.'}</p>`
    : `<div class="fr-herr">${TIPOS_FRANCOS.map(t => `<span class="fr-ley"><i style="background:${t.color}"></i>${esc(t.nombre)}</span>`).join('')}
      <span class="fr-ley"><i style="background:${COLOR_FERIADO}"></i>Feriado</span></div>`;

  let filas = '', grupo = 0;
  d.ag.forEach(a => {
    if (a.g !== grupo) {
      if (grupo) filas += `<tr class="fr-sep" aria-hidden="true"><td colspan="${d.dias + 5}"></td></tr>`;
      grupo = a.g;
    }
    const txt = d.m[a.id] || '';
    const c = contarFrancos(txt);
    let celdas = '';
    for (let k = 1; k <= d.dias; k++) {
      const t = tipoDe(txt.charAt(k - 1));
      const f = fer.charAt(k - 1) === 'F';
      const fin = /[SD]/.test((d.sem || '').charAt(k - 1));
      const etiqueta = `${a.n} · ${k}: ${t ? t.nombre : f ? 'Feriado' : 'sin carga'}`;
      celdas += `<td class="fr-c${f ? ' fr-fer' : ''}${fin ? ' fr-finde' : ''}${k === hoyDia ? ' fr-hoy' : ''}" data-ag="${esc(a.id)}" data-d="${k}"
        ${t ? `style="background:${t.color};color:${t.tinta}"` : ''} title="${esc(etiqueta)}"${cargar && st.tipo !== 'FER' ? ' tabindex="0"' : ''}>${t ? (t.id === 'P' ? '63' : t.id) : ''}</td>`;
    }
    filas += `<tr><th scope="row" class="fr-nombre">${esc(a.n)}</th>${celdas}
      <td class="fr-tot">${c.L || ''}</td><td class="fr-tot">${c.F || ''}</td><td class="fr-tot">${c.P || ''}</td><td class="fr-tot">${c.V || ''}</td></tr>`;
  });
  let cabDias1 = '', cabDias2 = '';
  for (let k = 1; k <= d.dias; k++) {
    const f = fer.charAt(k - 1) === 'F';
    const s = (d.sem || '').charAt(k - 1);
    const cls = `${f ? 'fr-fer' : ''}${/[SD]/.test(s) ? ' fr-finde' : ''}${k === hoyDia ? ' fr-hoy' : ''}`;
    cabDias1 += `<th class="fr-dia ${cls}" title="${esc(NOMBRE_SEMANA[s] || '')}">${esc(s)}</th>`;
    cabDias2 += cargar && st.tipo === 'FER'
      ? `<th class="fr-dia ${cls}"><button type="button" class="fr-num" data-fr-fer="${k}" aria-label="Día ${k}: ${f ? 'sacar feriado' : 'marcar feriado'}">${k}</button></th>`
      : `<th class="fr-dia ${cls}">${k}</th>`;
  }

  const sync = st.indice.sync || {};
  panelMain(cab + `
    <div class="fr-meses">
      <button class="btn btn-secundario btn-chico" data-fr-ir="${ant ? esc(ant.id) : ''}" ${ant ? '' : 'disabled'} aria-label="Mes anterior">‹</button>
      <select data-fr-mes aria-label="Mes">${meses.slice().reverse().map(m => `<option value="${esc(m.id)}" ${m.id === st.mes ? 'selected' : ''}>${esc(m.t)}</option>`).join('')}</select>
      <button class="btn btn-secundario btn-chico" data-fr-ir="${sig ? esc(sig.id) : ''}" ${sig ? '' : 'disabled'} aria-label="Mes siguiente">›</button>
      ${meses.some(m => m.id === actual) && st.mes !== actual ? `<button class="btn btn-secundario btn-chico" data-fr-ir="${actual}">Este mes</button>` : ''}
      ${st.pendiente ? '<span class="chico gris">Guardando…</span>' : ''}
      <span class="fr-descargas">
        <button class="btn btn-secundario btn-chico" data-fr-bajar="pdf-mes" title="Una hoja A4 con la grilla de ${esc(d.t)}">PDF del mes</button>
        <button class="btn btn-secundario btn-chico" data-fr-bajar="pdf-anio" title="Una hoja por cada mes de ${st.mes.slice(0, 4)}">PDF del año ${st.mes.slice(0, 4)}</button>
        <button class="btn btn-secundario btn-chico" data-fr-bajar="excel">Excel del mes</button>
      </span>
    </div>
    <div class="kpis-portal">
      ${kpiFijo('Días de licencia anual', tot.L, '#8A7A00')}
      ${kpiFijo('Francos compensatorios', tot.F, '#3E7A12')}
      ${kpiFijo('Permisos 63 "o"', tot.P, '#B3261E')}
      ${kpiFijo('Días de viaje', tot.V, '#53625C')}
      ${kpiFijo('Agentes con alguna carga', `${conAlgo} de ${d.ag.length}`, '#0B5D44')}
      ${kpiFijo('Feriados', nFer, '#A0522D')}
    </div>
    ${herramientas}
    <div class="tabla-caja fr-caja"><table class="tabla sin-excel fr-grilla${cargar && st.tipo !== 'FER' ? ' fr-editable' : ''}" data-fr-tabla>
      <thead>
        <tr><th rowspan="2" class="fr-nombre">Agente</th>${cabDias1}<th class="fr-tot" title="Licencia anual">LA</th><th class="fr-tot" title="Franco compensatorio">FC</th><th class="fr-tot" title="Permiso 63 &quot;o&quot;">63o</th><th class="fr-tot" title="Días de viaje">Viaje</th></tr>
        <tr>${cabDias2}<th class="fr-tot" colspan="4">Días del mes</th></tr>
      </thead>
      <tbody>${filas}</tbody>
    </table></div>
    <p class="chico gris">${[
      d.por && d.act ? `Última carga en el portal: ${esc(d.por)}, ${esc(fechaHora(d.act))}` : '',
      sync.en ? `Última sincronización con la planilla: ${esc(fechaHora(sync.en))}${sync.ok === false ? ` <b class="txt-rojo">(falló: ${esc(sync.msg || '')})</b>` : ''}` : ''
    ].filter(Boolean).join(' · ')}<br>La lista de agentes sale de la planilla: para sumar o sacar a alguien, se agrega o se borra su fila en la hoja del mes.</p>`);
  conectarGrilla();
  conectarActualizar();
}

function conectarActualizar() {
  document.querySelectorAll('[data-fr-actualizar]').forEach(b => { /** @type {HTMLButtonElement} */ (b).onclick = actualizarDesdePlanilla; });
}

// ---------------- Sincronización con la planilla ----------------

/** Botón "Actualizar": trae lo que se pintó en la planilla (y pasa lo del portal que faltara). */
async function actualizarDesdePlanilla() {
  const st = estado();
  if (st.actualizando) return;
  if (!URL_FRANCOS_SCRIPT) { toast('Todavía no está publicado el script de la planilla: falta cargar su dirección en el portal.', 'error'); return; }
  st.actualizando = true;
  pintarFrancos();
  try {
    const r = await db.sincronizarFrancos('actualizar', st.mes);
    toast(r.ok ? 'Actualizado. ' + r.msg : 'No se pudo actualizar: ' + r.msg, r.ok ? undefined : 'error');
  } catch (err) {
    toast('No se pudo actualizar: ' + (err && err.message ? err.message : err), 'error');
  } finally {
    st.actualizando = false;
    pintarFrancos();
  }
}

/** Después de cada carga: avisa al script para que la pinte en la planilla (agrupa cargas seguidas). */
let temporizadorSubir = 0;
function avisarCarga() {
  if (!URL_FRANCOS_SCRIPT) return;
  clearTimeout(temporizadorSubir);
  temporizadorSubir = setTimeout(() => {
    db.sincronizarFrancos('subir').catch(() => { /* si falla, se pasa en el repaso de la madrugada */ });
  }, 4000);
}

// ---------------- Carga ----------------

function celdaDe(el) { return el && el.closest ? el.closest('td.fr-c') : null; }

function marcarVista(ag, d0, d1) {
  const a = Math.min(d0, d1), b = Math.max(d0, d1);
  document.querySelectorAll('td.fr-c.fr-elegida').forEach(c => c.classList.remove('fr-elegida'));
  document.querySelectorAll(`td.fr-c[data-ag="${CSS.escape(ag)}"]`).forEach(c => {
    const k = Number(/** @type {HTMLElement} */ (c).dataset.d);
    if (k >= a && k <= b) c.classList.add('fr-elegida');
  });
}

function conectarGrilla() {
  const st = estado();
  const tabla = document.querySelector('[data-fr-tabla]');
  if (!tabla) return;
  const cont = document.getElementById('panel-main');
  cont.querySelectorAll('[data-fr-tipo]').forEach(b => b.addEventListener('click', () => {
    st.tipo = /** @type {HTMLElement} */ (b).dataset.frTipo; pintarFrancos();
  }));
  cont.querySelectorAll('[data-fr-ir]').forEach(b => b.addEventListener('click', () => {
    const id = /** @type {HTMLElement} */ (b).dataset.frIr; if (id) irAMes(id);
  }));
  cont.querySelectorAll('[data-fr-bajar]').forEach(b => b.addEventListener('click', () => descargar(/** @type {HTMLButtonElement} */ (b))));
  const sel = cont.querySelector('[data-fr-mes]');
  if (sel) sel.addEventListener('change', () => irAMes(/** @type {HTMLSelectElement} */ (sel).value));
  cont.querySelectorAll('[data-fr-fer]').forEach(b => b.addEventListener('click', () => cambiarFeriado(Number(/** @type {HTMLElement} */ (b).dataset.frFer))));
  if (!puede('francosCargar') || st.tipo === 'FER' || !st.tipo) return;

  tabla.addEventListener('pointerdown', e => {
    const ev = /** @type {PointerEvent} */ (e);
    const c = celdaDe(ev.target);
    if (!c || ev.button !== 0) return;
    const ag = c.dataset.ag, d = Number(c.dataset.d);
    const desde = ev.shiftKey && st.ultimo && st.ultimo.ag === ag ? st.ultimo.d : d;
    st.arrastre = { ag, d0: desde, d1: d, raton: ev.pointerType === 'mouse' };
    marcarVista(ag, desde, d);
    if (st.arrastre.raton) ev.preventDefault();
  });
  tabla.addEventListener('pointerover', e => {
    const a = st.arrastre;
    if (!a || !a.raton) return;
    const c = celdaDe(/** @type {Element} */ (e.target));
    if (!c || c.dataset.ag !== a.ag) return;
    a.d1 = Number(c.dataset.d);
    marcarVista(a.ag, a.d0, a.d1);
  });
  const soltar = e => {
    const a = st.arrastre;
    if (!a) return;
    st.arrastre = null;
    // con el dedo, solo cuenta si se suelta en la misma celda (si no, estaba desplazando la grilla)
    if (!a.raton) { const c = celdaDe(document.elementFromPoint(e.clientX, e.clientY)); if (!c || c.dataset.ag !== a.ag || Number(c.dataset.d) !== a.d1) { marcarVista('', 0, 0); return; } }
    aplicar(a.ag, a.d0, a.d1);
  };
  tabla.addEventListener('pointerup', soltar);
  tabla.addEventListener('pointercancel', () => { st.arrastre = null; marcarVista('', 0, 0); });
  if (!S.frSoltarGlobal) {
    S.frSoltarGlobal = true;
    window.addEventListener('pointerup', e => { if (estado().arrastre && !celdaDe(/** @type {Element} */ (e.target))) soltar(e); });
  }
  tabla.addEventListener('keydown', e => {
    const ev = /** @type {KeyboardEvent} */ (e);
    const c = celdaDe(/** @type {Element} */ (ev.target));
    if (!c || (ev.key !== 'Enter' && ev.key !== ' ')) return;
    ev.preventDefault();
    aplicar(c.dataset.ag, Number(c.dataset.d), Number(c.dataset.d));
  });
}

function irAMes(id) {
  navegar('#/sup/francos/' + id);
}

async function aplicar(ag, d0, d1) {
  const st = estado();
  const d = st.doc;
  if (!d || !puede('francosCargar')) return;
  const antes = d.m[ag] || '.'.repeat(d.dias);
  const nuevo = marcarDias(antes, d0, d1, st.tipo, d.fer || '');
  st.ultimo = { ag, d: d1 };
  if (nuevo === antes) {
    if (st.tipo !== '.' && (d.fer || '').slice(Math.min(d0, d1) - 1, Math.max(d0, d1)).includes('F')) toast('En los feriados no se cargan licencias ni francos.');
    marcarVista('', 0, 0);
    return;
  }
  const agente = (d.ag.find(a => a.id === ag) || { n: ag }).n;
  const borrado = st.tipo === '.' || [...nuevo].filter((c, i) => c !== antes.charAt(i)).every(c => c === '.');
  const t = tipoDe(st.tipo);
  const detalle = `${borrado ? 'Borrado' : t ? t.nombre : ''} · ${agente} · ${textoDias(d0, d1)} de ${d.t}`;
  // Se ve al instante; si la base no lo acepta, vuelve lo que había
  d.m = { ...d.m, [ag]: nuevo };
  pintarFrancos();
  try { await db.guardarFrancos(st.mes, { m: { [ag]: nuevo } }, detalle); avisarCarga(); }
  catch (err) {
    d.m = { ...d.m, [ag]: antes };
    pintarFrancos();
    toast('No se pudo guardar: ' + err.message, 'error');
  }
}

async function cambiarFeriado(dia) {
  const st = estado();
  const d = st.doc;
  if (!d || !puede('francosCargar')) return;
  const antes = d.fer || '.'.repeat(d.dias);
  const es = antes.charAt(dia - 1) === 'F';
  if (!confirm(es ? `¿Sacar el feriado del ${dia} de ${d.t}?` : `¿Marcar el ${dia} de ${d.t} como feriado? En la planilla se pinta la columna entera (las licencias y francos de ese día se mantienen).`)) return;
  const nuevo = antes.slice(0, dia - 1) + (es ? '.' : 'F') + antes.slice(dia);
  d.fer = nuevo;
  pintarFrancos();
  try { await db.guardarFrancos(st.mes, { fer: nuevo }, `${es ? 'Sin feriado' : 'Feriado'} · ${dia} de ${d.t}`); avisarCarga(); }
  catch (err) { d.fer = antes; pintarFrancos(); toast('No se pudo guardar: ' + err.message, 'error'); }
}

// ---------------- Descargas ----------------

async function descargar(boton) {
  const st = estado();
  const d = st.doc;
  if (!d) return;
  const que = boton.dataset.frBajar;
  const original = boton.textContent;
  boton.disabled = true; boton.textContent = 'Armando…';
  try {
    if (que === 'excel') {
      const enc = ['Agente', 'Grupo', ...Array.from({ length: d.dias }, (_, i) => `${i + 1} ${(d.sem || '').charAt(i)}`), 'Licencia anual', 'Franco', '63o', 'Viaje'];
      const filas = d.ag.map(a => {
        const txt = d.m[a.id] || '';
        const c = contarFrancos(txt);
        return [a.n, String(a.g), ...Array.from({ length: d.dias }, (_, i) => {
          const t = txt.charAt(i);
          return t === 'P' ? '63o' : TIPOS_FRANCOS.some(x => x.id === t) ? t : (d.fer || '').charAt(i) === 'F' ? 'Feriado' : '';
        }), String(c.L), String(c.F), String(c.P), String(c.V)];
      });
      toast('Descargado: ' + bajar(armarXlsx(d.t, enc, filas), 'Licencias y francos ' + d.t, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
      return;
    }
    let meses = [d];
    if (que === 'pdf-anio') {
      const anio = st.mes.slice(0, 4);
      const ids = ((st.indice && st.indice.meses) || []).map(m => m.id).filter(id => id.startsWith(anio + '-'));
      meses = (await Promise.all(ids.map(id => (id === st.mes ? Promise.resolve(d) : db.leerFrancosMes(id))))).filter(Boolean);
    }
    const { armarPdfFrancos, nombreMes } = await import('../pdf-francos.js');
    const bytes = await armarPdfFrancos(meses, { autor: (S.perfil && S.perfil.nombre) || '' });
    const titulo = 'Licencias y francos ' + (que === 'pdf-anio' ? st.mes.slice(0, 4) : nombreMes(d.id));
    toast('Descargado: ' + bajar(bytes, titulo, 'pdf', 'application/pdf'));
  } catch (err) {
    toast('No se pudo armar el archivo: ' + err.message, 'error');
  } finally {
    boton.disabled = false; boton.textContent = original;
  }
}
