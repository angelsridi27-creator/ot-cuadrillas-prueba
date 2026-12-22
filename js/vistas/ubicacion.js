// Ubicación de cuadrillas (desde 1.41.0): dónde está cada una según las licencias de línea que salieron a
// nombre de su responsable. Los datos están en la planilla "Licencias para Analisis V2"; el botón le pide al
// script de esa planilla (Cuadrillas.gs) que lea las Novedades de ayer y de hoy. Nada queda en Firebase.
// Permiso "ubicacion": nadie lo tiene por defecto, salvo el administrador.
import * as db from '../db.js';
import { esc, toast } from '../nucleo.js';
import { cuadrillasHoy } from '../logica.js';
import { haceCuanto } from './actualizado.js';
import { panelMain } from './gestion.js';

/** @type {{datos: any, cargando: ''|'leer'|'actualizar', error: string, leido: number}} */
const st = { datos: null, cargando: '', error: '', leido: 0 };

/** "LAT 66 KV E.T. AUSONIA - E.T. VILLA MARIA" → "66 kV Ausonia – Villa Maria" */
const lineaCorta = l => {
  const m = String(l || '').match(/^LAT (\d+) KV E\.T\. (.+?) - E\.T\. (.+)$/);
  if (!m) return String(l || '');
  const t = s => s.toLowerCase().replace(/(^|[\s.(])([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase());
  return `${m[1]} kV ${t(m[2])} – ${t(m[3])}`;
};

const horario = l => l.can ? `${l.recH} a ${l.canH}` : l.sus ? `${l.recH} a ${l.susH} · suspendida` : `desde las ${l.recH}`;

const tarjeta = c => `<article class="tarjeta ub-tarjeta ${c.abierta ? 'ub-si' : ''}">
  <div class="fila-esp"><h3>${esc(c.n)}</h3><span class="chico ${c.abierta ? 'verde' : 'gris'}">${c.abierta ? 'Trabajando' : 'Terminó'}</span></div>
  <ul>${c.lic.map(l => `<li><b>${esc(lineaCorta(l.linea))}</b><span class="chico gris">${esc(horario(l))}</span></li>`).join('')}</ul></article>`;

const boton = () => `<button type="button" class="btn btn-primario" data-ub-actualizar ${st.cargando ? 'disabled' : ''}>${st.cargando === 'actualizar' ? 'Actualizando…' : 'Actualizar ubicación de cuadrillas'}</button>`;
const cuando = () => st.datos && st.datos.ultima ? ` Actualizado ${haceCuanto(Date.parse(st.datos.ultima))}.` : '';

function cuerpo() {
  const lista = st.datos ? cuadrillasHoy(st.datos) : [];
  return `${st.cargando === 'actualizar' ? '<p class="nota" role="status">Leyendo las novedades. Puede tardar hasta un minuto.</p>' : ''}
    ${st.error ? `<p class="aviso" role="alert">${esc(st.error)}</p>` : ''}
    ${lista.length ? `<div class="ub-grilla">${lista.map(tarjeta).join('')}</div>`
      : st.datos ? '<div class="vacio"><strong>Todavía no hay cuadrillas ubicadas hoy</strong><span>Tocá “Actualizar ubicación de cuadrillas” para leer las novedades.</span></div>'
        : st.cargando ? '<p class="nota">Buscando las licencias de hoy…</p>' : ''}`;
}

/** Dibuja donde corresponda: en el bloque del Inicio o en la sección propia (es el mismo estado). */
function pintar() {
  const ini = document.querySelector('[data-ub-inicio]'), main = document.getElementById('panel-main');
  const caja = ini || (location.hash.includes('/sup/ubicacion') ? main : null);
  if (!caja) return;
  caja.innerHTML = (ini
    ? `<div class="ini-cab"><h2 class="inicio-sub">Dónde están las cuadrillas hoy</h2>${boton()}</div><p class="chico gris ub-cuando">${cuando()}</p>`
    : `<div class="panel-cab"><div><h1>Ubicación de cuadrillas</h1><p class="gris">En qué línea está hoy cada cuadrilla.${cuando()}</p></div>${boton()}</div>`) + cuerpo();
  const b = caja.querySelector('[data-ub-actualizar]');
  if (b) b.addEventListener('click', () => pedir('actualizar'));
}

/** @param {'leer'|'actualizar'} accion */
async function pedir(accion) {
  if (st.cargando) return;
  st.cargando = accion; st.error = ''; pintar();
  try {
    st.datos = await db.pedirUbicacion(accion);
    st.leido = Date.now();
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

/** Bloque del Inicio: muestra lo último que se leyó y lo vuelve a pedir si tiene más de 10 minutos. */
function iniciarUbicacion() {
  if (!document.querySelector('[data-ub-inicio]')) return;
  pintar();
  if (Date.now() - st.leido > 600000) pedir('leer');
}

export { supUbicacion, iniciarUbicacion };
