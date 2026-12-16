// "Actualizado" de cada pantalla que trae datos de una planilla (desde 1.34.0): debajo del título dice
// de qué planilla salen los datos y cuándo cambiaron por última vez en el portal.
import * as db from '../db.js';
import { esc } from '../nucleo.js';

/** sección → [fuente en la base, nombre de la planilla] */
// (Termografía, Vehículos, Inventario, Pértigas y Pañol ya lo muestran en su descripción, con el dato que tienen en memoria.)
export const FUENTES = {
  cargo: ['doc:inv/resumen', 'Inventario Htas'],
  afuera: ['doc:inv/resumen', 'Inventario Htas'],
  peligrosa: ['col:poda_tramos', 'APP_Poda'],
  avance: ['col:poda_tramos', 'APP_Poda'],
  mapa: ['col:reclamos', 'RelevamientoCBA'],
  emitir: ['col:reclamos', 'RelevamientoCBA']
};

const cache = {};                 // fuente → { ms, t }
const VIGENCIA = 5 * 60 * 1000;   // se vuelve a preguntar cada 5 minutos como mucho

const HORA = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export function haceCuanto(ms, ahora = Date.now()) {
  const min = Math.round((ahora - ms) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} día${d === 1 ? '' : 's'}`;
}

/** Pone (o actualiza) la línea "Actualizado" en la cabecera de la pantalla de esa sección. */
export function ponerActualizado(cont, seccion) {
  const f = FUENTES[seccion];
  const h1 = cont.querySelector('.panel-cab h1');
  if (!f || !h1 || cont.querySelector('.actualizado')) return;
  const p = document.createElement('p');
  p.className = 'actualizado chico gris';
  p.textContent = `Datos de la planilla ${f[1]}`;
  // va al final del bloque del título (después de la descripción, si hay)
  (h1.parentElement && !h1.parentElement.classList.contains('panel-cab') ? h1.parentElement : h1).insertAdjacentElement(
    h1.parentElement && !h1.parentElement.classList.contains('panel-cab') ? 'beforeend' : 'afterend', p);
  const pintar = ms => {
    if (!ms) return;
    const viejo = Date.now() - ms > 3 * 24 * 3600 * 1000;
    p.innerHTML = `<span class="punto-act ${viejo ? 'viejo' : ''}"></span>Datos de la planilla <b>${esc(f[1])}</b> · actualizados ${esc(haceCuanto(ms))} <span class="gris">(${esc(HORA.format(new Date(ms)))})</span>`;
    p.title = viejo ? 'Hace más de 3 días que no cambian: puede que la planilla no tenga novedades o que la sincronización esté parada.' : '';
  };
  const c = cache[f[0]];
  if (c && Date.now() - c.t < VIGENCIA) { pintar(c.ms); return; }
  db.ultimoCambio(f[0]).then(ms => { cache[f[0]] = { ms, t: Date.now() }; pintar(ms); }).catch(() => {});
}
