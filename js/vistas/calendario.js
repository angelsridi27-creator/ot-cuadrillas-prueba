// Calendario: los recordatorios personales vistos por mes. Al tocar un día se ve su lista y se puede agregar uno.
// Usa los mismos datos que la pantalla Recordatorios: lo que se cambia en una se ve en la otra.
import { hoyISO, estadoRecordatorio, ordenarRecordatorios, diasDelMes, sumarMeses, recordatoriosDelDia } from '../logica.js';
import { S, esc } from '../nucleo.js';
import { panelMain } from './gestion.js';
import { formRecordatorio, itemRecordatorio } from './recordatorios.js';

const MAX_POR_DIA = 3;
const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const alMediodia = iso => new Date(iso + 'T12:00:00Z');
const MES = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DIA = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Estado para el color: las próximas vueltas de uno que se repite van como "proximo" */
const estadoEn = (r, dia, ahora) => r.fecha === dia ? estadoRecordatorio(r, ahora) : 'proximo';

function grillaHtml() {
  const ahora = new Date(), hoy = hoyISO(ahora);
  const celdas = diasDelMes(S.calMes).map(dia => {
    const lista = recordatoriosDelDia(S.rec, dia).sort(ordenarRecordatorios);
    const pendientes = lista.filter(r => !(r.hecho && r.fecha === dia)).length;
    const clases = ['cal-dia', dia.slice(0, 7) !== S.calMes && 'cal-fuera', dia === hoy && 'cal-hoy', dia === S.calDia && 'cal-elegido'].filter(Boolean).join(' ');
    const etiqueta = `${DIA.format(alMediodia(dia))}${lista.length ? `, ${pendientes} pendiente${pendientes === 1 ? '' : 's'}` : ''}`;
    return `<button type="button" class="${clases}" data-cal-dia="${dia}" aria-pressed="${dia === S.calDia}" aria-label="${esc(etiqueta)}">
      <span class="cal-num">${Number(dia.slice(8))}</span>
      ${lista.slice(0, lista.length > MAX_POR_DIA ? MAX_POR_DIA - 1 : MAX_POR_DIA).map(r => `<span class="cal-rec cal-${estadoEn(r, dia, ahora)}" title="${esc(r.texto)}">${esc(r.texto)}</span>`).join('')}
      ${lista.length > MAX_POR_DIA ? `<span class="cal-mas">+${lista.length - MAX_POR_DIA + 1} más</span>` : ''}
    </button>`;
  }).join('');
  return `<div class="cal-semana" aria-hidden="true">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<span>${d}</span>`).join('')}</div>
    <div class="cal-grilla">${celdas}</div>`;
}

function listaDiaHtml() {
  const ahora = new Date();
  const lista = recordatoriosDelDia(S.rec, S.calDia).sort(ordenarRecordatorios);
  if (!lista.length) return '<p class="gris cal-nada">No hay nada para este día.</p>';
  return `<ul>${lista.map(r => r.fecha === S.calDia ? itemRecordatorio(r, ahora)
    // Vuelta futura de uno que se repite: se maneja desde su próxima fecha
    : `<li class="rec-item rec-proximo cal-vuelta"><span></span><div class="rec-cuerpo"><strong>${esc(r.texto)}</strong><span class="rec-fecha">${r.repite === 'mes' ? 'Se repite cada mes' : 'Se repite cada semana'}</span></div></li>`).join('')}</ul>`;
}

/** Redibuja la grilla y la lista del día (no el formulario, para no perder lo que se está escribiendo). */
function pintarCalendario() {
  const g = document.querySelector('[data-cal-grilla]');
  if (!g) return;
  const enFoco = g.contains(document.activeElement);
  g.innerHTML = grillaHtml();
  if (enFoco) /** @type {HTMLElement|null} */ (g.querySelector('.cal-elegido'))?.focus();
  document.querySelector('[data-cal-titulo]').textContent = mayuscula(MES.format(alMediodia(S.calMes + '-01')));
  document.querySelector('[data-cal-dia-titulo]').textContent = mayuscula(DIA.format(alMediodia(S.calDia)));
  document.querySelector('[data-cal-lista]').innerHTML = listaDiaHtml();
}

function elegirDia(dia) {
  S.calDia = dia; S.calMes = dia.slice(0, 7); S.recEditando = null;
  // El formulario "Nuevo recordatorio" pasa al día elegido, sin borrar el texto a medio escribir
  const f = /** @type {HTMLFormElement|null} */ (document.querySelector('.cal-nuevo form'));
  if (f) { f.dataset.fecha = dia; /** @type {HTMLInputElement} */ (f.querySelector('[name=fecha]')).value = dia; }
  pintarCalendario();
}

function supCalendario() {
  S.recEditando = null;
  S.calDia = hoyISO(); S.calMes = S.calDia.slice(0, 7);
  S.pintarCalendario = pintarCalendario;
  panelMain(`
    <div class="panel-cab"><div><h1>Calendario</h1><p class="gris">Tus recordatorios por mes. Solo los ves vos.</p></div>
      <div class="cal-nav">
        <button type="button" class="btn btn-chico" data-cal-mover="0">Hoy</button>
        <button type="button" class="btn btn-chico" data-cal-mover="-1" aria-label="Mes anterior">‹</button>
        <strong data-cal-titulo aria-live="polite"></strong>
        <button type="button" class="btn btn-chico" data-cal-mover="1" aria-label="Mes siguiente">›</button>
      </div></div>
    <div class="cal-cuerpo">
      <div data-cal-grilla></div>
      <aside class="cal-lateral">
        <h2 data-cal-dia-titulo aria-live="polite"></h2>
        <div class="rec-grupo" data-cal-lista></div>
        <div class="cal-nuevo">${formRecordatorio(null, S.calDia, false)}</div>
      </aside>
    </div>`);
  pintarCalendario();
  document.querySelector('.cal-nav').addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-cal-mover]'));
    if (!b) return;
    const n = Number(b.dataset.calMover);
    const hoy = hoyISO();
    const mes = n ? sumarMeses(S.calMes + '-01', n).slice(0, 7) : hoy.slice(0, 7);
    elegirDia(mes === hoy.slice(0, 7) ? hoy : mes + '-01');
  });
  document.querySelector('[data-cal-grilla]').addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-cal-dia]'));
    if (b) elegirDia(b.dataset.calDia);
  });
}

export { supCalendario };
