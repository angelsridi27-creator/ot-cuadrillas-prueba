// Ubicación de cuadrillas (desde 1.41.0): dónde está cada una según las licencias de línea que salieron a
// nombre de su responsable. Los datos están en la planilla "Licencias para Analisis V2"; el botón le pide al
// script de esa planilla (Cuadrillas.gs) que lea las Novedades de ayer y de hoy. Nada queda en Firebase.
// Permiso "ubicacion": nadie lo tiene por defecto, salvo el administrador.
import * as db from '../db.js';
import { S, esc, toast } from '../nucleo.js';
import { fechaAR, ubicacionCuadrillas } from '../logica.js';
import { haceCuanto } from './actualizado.js';
import { panelMain } from './gestion.js';

const PLANILLA = 'https://docs.google.com/spreadsheets/d/1ITel800tNGw39ctADddSjwHQlJYHJbM7rwcT22cwCFo/edit';
const GRUPOS = [
  ['trabajando', 'Con licencia abierta ahora', 'ub-si'],
  ['termino', 'Terminaron hoy', 'ub-fin'],
  ['dudosa', 'Con una licencia de otro día sin cancelar', 'ub-duda'],
  ['anterior', 'Última ubicación conocida', 'ub-ant'],
  ['sin', 'Sin licencias en los últimos 10 días', 'ub-sin']
];

/** @type {{datos: any, cargando: ''|'leer'|'actualizar', error: string}} */
const st = { datos: null, cargando: '', error: '' };

/** "LAT 66 KV E.T. AUSONIA - E.T. VILLA MARIA" → "66 kV Ausonia – Villa Maria" */
const lineaCorta = l => {
  const m = String(l || '').match(/^LAT (\d+) KV E\.T\. (.+?) - E\.T\. (.+)$/);
  if (!m) return String(l || '');
  const t = s => s.toLowerCase().replace(/(^|[\s.(])([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase());
  return `${m[1]} kV ${t(m[2])} – ${t(m[3])}`;
};

const horario = l => l.can ? `${l.rec === l.can ? '' : fechaAR(l.rec) + ' '}${l.recH} a ${l.canH}` : `desde las ${l.recH}`;

const trabajo = (l, hoy) => `<li><b>${esc(lineaCorta(l.linea))}</b>
  <span class="chico gris">${l.rec === hoy ? '' : fechaAR(l.can || l.rec) + ' · '}${horario(l)} · N.º ${esc(l.num)}${l.sus && !l.can ? ' · suspendida' : ''}</span>
  ${l.t ? `<span class="chico">${esc(l.t)}</span>` : ''}
  ${l.txt ? `<details><summary class="chico">Ver la novedad</summary><span class="chico gris">${esc(l.txt)}</span></details>` : ''}</li>`;

const tarjeta = (c, clase, hoy) => `<article class="tarjeta ub-tarjeta ${clase}"><div class="fila-esp"><h3>${esc(c.n)}</h3>${c.base ? `<span class="chico gris">${esc(c.base)}</span>` : ''}</div>
  <ul>${c.lic.map(l => trabajo(l, hoy)).join('')}</ul></article>`;

function pintar() {
  const main = document.getElementById('panel-main');
  if (!main || !location.hash.includes('/sup/ubicacion')) return;
  const d = st.datos, r = d ? ubicacionCuadrillas(d) : null;
  const cab = `<div class="panel-cab"><div><h1>Ubicación de cuadrillas</h1>
      <p class="gris">Según las licencias que salieron a nombre de cada responsable. ${d ? (d.ultima ? `Novedades leídas ${haceCuanto(Date.parse(d.ultima))}.` : 'Tocá el botón para leer las novedades de hoy.') : ''}</p></div>
    <button type="button" class="btn btn-primario" data-ub-actualizar ${st.cargando ? 'disabled' : ''}>${st.cargando === 'actualizar' ? 'Actualizando…' : 'Actualizar ubicación de cuadrillas'}</button></div>
    ${st.cargando === 'actualizar' ? '<p class="nota" role="status">Leyendo las novedades de ayer y de hoy. Puede tardar hasta un minuto.</p>' : ''}
    ${st.error ? `<p class="aviso" role="alert">${esc(st.error)}</p>` : ''}`;
  let cuerpo = '';
  if (!d) cuerpo = st.cargando ? '<p class="nota">Buscando las licencias…</p>' : '';
  else {
    cuerpo = GRUPOS.map(([id, titulo, clase]) => {
      const lista = r.cuadrillas.filter(c => c.estado === id);
      if (!lista.length) return id === 'trabajando' ? `<section class="ub-grupo"><h2>${titulo} · 0</h2><p class="nota">Ninguna cuadrilla tiene una licencia abierta de hoy.</p></section>` : '';
      return `<section class="ub-grupo" data-grupo="${id}"><h2>${titulo} · ${lista.length}</h2>${id === 'sin'
        ? `<p>${lista.map(c => esc(c.n)).join(' · ')}</p>`
        : `<div class="ub-grilla">${lista.map(c => tarjeta(c, clase, d.hoy)).join('')}</div>`}</section>`;
    }).join('') + (r.sinCuadrilla.length ? `<section class="ub-grupo" data-grupo="falta"><h2>Licencias sin cuadrilla · ${r.sinCuadrilla.length}</h2>
      <p class="nota">La novedad no nombra a nadie de la lista. Se puede elegir en la columna CUADRILLA de la <a href="${PLANILLA}" target="_blank" rel="noopener">planilla ↗</a>.</p>
      <article class="tarjeta ub-tarjeta"><ul>${r.sinCuadrilla.map(l => trabajo(l, d.hoy)).join('')}</ul></article></section>` : '')
      + '<p class="nota">Los trabajos sin licencia no aparecen. Una licencia abierta indica que el trabajo no se cerró, no la posición exacta de la cuadrilla.</p>';
  }
  main.innerHTML = cab + cuerpo;
  const b = main.querySelector('[data-ub-actualizar]');
  if (b) b.addEventListener('click', () => pedir('actualizar'));
}

/** @param {'leer'|'actualizar'} accion */
async function pedir(accion) {
  if (st.cargando) return;
  st.cargando = accion; st.error = ''; pintar();
  try {
    st.datos = await db.pedirUbicacion(accion);
    if (accion === 'actualizar') toast(st.datos.aviso || 'Ubicación actualizada.');
  } catch (err) {
    st.error = 'No se pudo ' + (accion === 'leer' ? 'leer la planilla' : 'actualizar') + ': ' + (err && err.message ? err.message : err);
  } finally { st.cargando = ''; pintar(); }
}

function supUbicacion() {
  panelMain('');
  pintar();
  pedir('leer');
}

export { supUbicacion };
