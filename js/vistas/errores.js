// Errores registrados de los usuarios (solo el administrador).
import * as db from '../db.js';
import { esc } from '../nucleo.js';
import { panelMain } from './gestion.js';

const fechaHora = ms => !ms ? '—' : new Date(ms).toLocaleString('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});

async function supErrores() {
  panelMain(`<div class="panel-cab"><div><h1>Errores registrados</h1>
      <p class="gris">Lo que falló en el portal de cada usuario: en qué pantalla, con qué versión y en qué navegador. Se anota solo.</p></div>
      <div class="fila-esp" style="gap:8px"><button class="btn btn-secundario btn-chico" data-accion="err-actualizar">Actualizar</button></div></div>
    <section class="tarjeta" data-errores><p class="gris">Cargando…</p></section>`);
  pintarErrores();
}

async function pintarErrores() {
  const caja = document.querySelector('[data-errores]'); if (!caja) return;
  let lista;
  try { lista = await db.listarErrores(); } catch (e) { caja.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  S_ERRORES = lista;
  if (!lista.length) { caja.innerHTML = '<p>No hay errores registrados. 👍</p>'; return; }
  const usuarios = new Set(lista.map(e => e.uid)).size;
  caja.innerHTML = `<div class="fila-esp"><p><b>${lista.length}</b> error${lista.length === 1 ? '' : 'es'} de <b>${usuarios}</b> usuario${usuarios === 1 ? '' : 's'}.</p>
      <button class="btn btn-peligro btn-chico" data-accion="err-borrar">Borrar todos</button></div>
    <div class="tabla-caja"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Usuario</th><th>Pantalla</th><th>Qué pasó</th><th>Versión · navegador</th></tr></thead>
      <tbody>${lista.map(e => `<tr>
        <td class="nowrap">${fechaHora(e.ms)}</td>
        <td>${esc(e.nombre || '—')}<br><span class="chico gris">${esc(e.rol || '')}</span></td>
        <td class="chico">${esc(e.pantalla || '')}</td>
        <td><span class="chico gris">${esc(e.origen || '')}${e.enLinea === false ? ' · sin conexión' : ''}</span><br>${esc(e.mensaje || '')}
          ${e.pila ? `<details class="chico"><summary>Detalle técnico</summary><pre style="white-space:pre-wrap;font-size:11px">${esc(e.pila)}</pre></details>` : ''}</td>
        <td class="chico">${esc(e.version || '')}<br>${esc(e.navegador || '')}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

let S_ERRORES = [];
const idsErrores = () => S_ERRORES.map(e => e.id);

export { supErrores, pintarErrores, idsErrores };
