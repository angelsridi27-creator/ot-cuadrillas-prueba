// Registro de actividad: quién hizo qué y cuándo (OT, remitos, usuarios, permisos, configuración, recordatorios).
// Lo ve el administrador y los supervisores a los que se lo habilita. Nadie puede editarlo ni borrarlo.
import * as db from '../db.js';
import { S, esc } from '../nucleo.js';
import { coincideBusqueda } from '../logica.js';
import { panelMain } from './gestion.js';

const F_FECHA = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const F_HORA = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' });

async function supRegistro() {
  panelMain('<p class="nota">Cargando el registro…</p>');
  try {
    S.registro = await db.leerRegistro(500);
    S.regFiltro = S.regFiltro || { q: '', quien: '', accion: '' };
    pintarRegistro();
  } catch (err) {
    panelMain(`<div class="panel-cab"><div><h1>Registro de actividad</h1></div></div><p class="error">${esc(err.code === 'permission-denied'
      ? 'Sin permiso para leer el registro (o las reglas de Firebase todavía no están actualizadas).' : err.message)}</p>`);
  }
}

const enlace = r => !r.ref ? '' : /^OT /.test(r.accion) ? `#/ot/${encodeURIComponent(r.ref)}` : /^Remito /.test(r.accion) ? `#/sup/remitosp/${encodeURIComponent(r.ref)}` : '';

function pintarRegistro() {
  const l = S.registro || [], f = S.regFiltro;
  const quienes = [...new Set(l.map(r => r.nombre))].sort();
  const acciones = [...new Set(l.map(r => r.accion))].sort();
  const vis = l.filter(r => (!f.quien || r.nombre === f.quien) && (!f.accion || r.accion === f.accion)
    && (!f.q.trim() || coincideBusqueda(`${r.nombre} ${r.accion} ${r.detalle}`, f.q)));
  const sel = (campo, ops, todos) => `<select data-reg-filtro="${campo}"><option value="">${todos}</option>${ops.map(o => `<option ${f[campo] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  panelMain(`
    <div class="panel-cab"><div><h1>Registro de actividad</h1>
      <p class="gris">Quién hizo qué en el portal: OT, remitos, usuarios, permisos, configuración y recordatorios enviados. No se puede modificar ni borrar.</p></div>
      <button class="btn btn-secundario" data-accion="registro-actualizar">Actualizar</button></div>
    <div class="filtros-portal">
      <input type="search" data-reg-filtro="q" placeholder="Buscar en el registro" value="${esc(f.q)}">
      ${sel('quien', quienes, 'Todos los usuarios')}${sel('accion', acciones, 'Todas las acciones')}
    </div>
    <p class="chico gris">${vis.length} de ${l.length} movimientos${l.length >= 500 ? ' (los 500 más recientes)' : ''}</p>
    ${vis.length ? `<div class="tabla-caja"><table class="tabla tabla-reg"><thead><tr><th>Fecha</th><th>Hora</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>
      ${vis.map(r => { const d = r.ms ? new Date(r.ms) : null, h = enlace(r);
        return `<tr><td class="mono">${d ? F_FECHA.format(d) : '—'}</td><td class="mono">${d ? F_HORA.format(d) : 'pendiente'}</td><td>${esc(r.nombre)}</td>
          <td><strong>${esc(r.accion)}</strong></td><td>${h ? `<a href="${h}">${esc(r.detalle)}</a>` : esc(r.detalle)}</td></tr>`; }).join('')}
    </tbody></table></div>` : `<div class="vacio"><strong>${l.length ? 'Nada coincide con los filtros' : 'Todavía no hay movimientos registrados'}</strong></div>`}`);
}

export { supRegistro, pintarRegistro };
