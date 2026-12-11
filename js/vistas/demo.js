// Datos de demostración (solo en el entorno de prueba).
import * as db from '../db.js';
import { toast } from '../nucleo.js';
import { panelMain } from './gestion.js';

// ---------- Datos de demostración (solo entorno de prueba) ----------
async function supDemo() {
  panelMain(`<div class="panel-cab"><div><h1>Datos de demostración</h1>
      <p class="gris">Solo existe en el entorno de prueba. Escribe en la base <b>ot-cuadrillas-prueba</b>, nunca en la real.</p></div></div>
    <section class="tarjeta">
      <p>Carga un juego de datos <b>ficticio</b> para probar todas las pantallas: cuadrillas y OT en distintos estados, reclamos en el mapa,
        termografía, vehículos con la ITV en distintas situaciones, una muestra de herramientas, pértigas y pañol, y algunos remitos.
        Los nombres de personas, patentes y teléfonos son inventados.</p>
      <p class="chico gris">Volver a cargar pisa los datos de demostración con los originales. Vaciar borra todo lo que haya en la base de prueba
        (incluido lo que hayas creado probando), menos tu usuario y los usuarios que no sean de demostración.</p>
      <div class="fila-esp" style="justify-content:flex-start;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primario" data-accion="demo-cargar">Cargar datos de demostración</button>
        <button class="btn btn-peligro" data-accion="demo-vaciar">Vaciar la base de prueba</button>
      </div>
      <p class="chico" data-demo-estado>Contando lo que hay en la base…</p>
    </section>`);
  pintarEstadoDemo();
}
async function pintarEstadoDemo(texto) {
  const el = document.querySelector('[data-demo-estado]'); if (!el) return;
  if (texto) { el.textContent = texto; return; }
  try {
    const n = await db.contarDemo();
    const total = Object.values(n).reduce((a, b) => a + b, 0);
    el.textContent = total ? 'En la base hay: ' + Object.entries(n).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · ') : 'La base de prueba está vacía.';
  } catch (err) { el.textContent = 'No se pudo leer la base de prueba: ' + err.message; }
}
async function accionDemo(cargar, boton) {
  if (!confirm(cargar ? '¿Cargar los datos de demostración en la base de prueba?' : '¿Vaciar la base de prueba? Se borra todo lo que hay, menos los usuarios reales.')) return;
  document.querySelectorAll('[data-accion^=demo-]').forEach(b => { b.disabled = true; });
  const original = boton.textContent;
  boton.textContent = cargar ? 'Cargando…' : 'Vaciando…';
  try {
    const n = await (cargar ? db.cargarDemo : db.vaciarDemo)((h, t) => pintarEstadoDemo(`${cargar ? 'Cargando' : 'Borrando'}… ${h} de ${t}`));
    toast(cargar ? `Datos de demostración cargados (${n} documentos)` : `Base de prueba vaciada (${n} documentos)`, 'ok');
  } catch (err) { toast(err.message, 'error'); }
  document.querySelectorAll('[data-accion^=demo-]').forEach(b => { b.disabled = false; });
  boton.textContent = original;
  pintarEstadoDemo();
}

export { supDemo, accionDemo };
