// Destinatarios de remitos: base propia del portal (desde 1.30.0).
// Se cargó una vez desde la planilla "Remito Tipo Materiales"; de ahí en adelante manda el portal.
import * as db from '../db.js';
import { CLASES_DESTINO, claseDestino, textoDestinatario } from '../logica.js';
import { S, esc, esDueno, puede, toast } from '../nucleo.js';
import { cargarHerramientas, listoHtas } from './herramientas.js';
import { panelMain, kpiFijo } from './gestion.js';

/** Se suscribe una sola vez a la base de destinatarios (la usa también el formulario de remitos). */
export function asegurarDestinatarios(alCambiar) {
  if (!puede('remitos')) return;
  if (!S.destSub) {
    S.destSub = db.escucharDestinatarios(lista => {
      S.destinatarios = lista;
      (S.destOyentes || []).forEach(f => f());
    }, err => { S.destinatarios = []; S.destError = err.message; (S.destOyentes || []).forEach(f => f()); });
  }
  if (alCambiar) {
    S.destOyentes = (S.destOyentes || []).filter(f => f.name !== alCambiar.name).concat(alCambiar);
  }
}

export function supDestinatarios() {
  if (!puede('remitos')) { panelMain('<p class="nota">No tenés habilitado "Emitir remitos".</p>'); return; }
  S.destFiltro = S.destFiltro || { q: '', clase: '', bajas: false };
  panelMain('<p class="nota">Cargando destinatarios…</p>');
  asegurarDestinatarios(pintarDestinatarios);
  cargarHerramientas(pintarDestinatarios); // para la lista de ubicaciones y divisiones
  if (!S.panol) S.subs.push(db.escucharInv('panol', d => { S.panol = d; }));
  pintarDestinatarios();
}

export function pintarDestinatarios() {
  const main = document.getElementById('panel-main');
  if (!main || S.destinatarios === undefined || !location.hash.includes('/sup/destinatarios')) return;
  if (document.querySelector('[data-form=destinatario]')) return; // no se pisa lo que se está escribiendo
  const todos = S.destinatarios || [];
  const f = S.destFiltro;
  const q = (f.q || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const lista = todos.filter(d => (f.bajas || d.activo !== false) && (!f.clase || d.clase === f.clase) && (!q || textoDestinatario(d).includes(q)));
  const activos = todos.filter(d => d.activo !== false);
  const cuenta = c => activos.filter(d => d.clase === c).length;
  const editando = S.destEdit;
  panelMain(`
    <div class="panel-cab"><div><h1>Destinatarios</h1>
      <p class="gris">A quién se le hacen remitos. Al emitir un remito se elige de esta lista y sus datos se completan solos.</p></div>
      <button class="btn btn-primario" data-accion="dest-nuevo">Nuevo destinatario</button></div>
    ${S.destError ? `<p class="nota">No se pudo leer la base de destinatarios (${esc(S.destError)}). Puede faltar pegar las reglas v15 en Firebase.</p>` : ''}
    <div class="kpis-portal">
      ${kpiFijo('Destinatarios activos', activos.length, '#0B5D44')}
      ${kpiFijo('Personas y sectores', cuenta('persona'), '#1F5FA8')}
      ${kpiFijo('Talleres', cuenta('taller'), '#8A5300')}
      ${kpiFijo('Laboratorios y depósitos', cuenta('laboratorio') + cuenta('deposito'), '#53625C')}
    </div>
    ${editando ? formDestinatario(editando === 'nuevo' ? null : todos.find(d => d.id === editando)) : ''}
    ${!todos.length && esDueno() ? `<section class="tarjeta"><h2 class="sub-portal">Carga inicial</h2>
      <p class="gris">La base está vacía. Importá el archivo armado con la planilla de remitos (se hace una sola vez).</p>
      <label class="btn btn-secundario">Importar archivo de destinatarios…<input type="file" accept=".json,application/json" data-importar-dest hidden></label></section>` : ''}
    <div class="av-controles">
      <input type="search" data-filtro-dest="q" value="${esc(f.q)}" placeholder="Buscar por nombre, sector, teléfono…" aria-label="Buscar destinatario">
      <select data-filtro-dest="clase" aria-label="Clase"><option value="">Todas las clases</option>${CLASES_DESTINO.map(c => `<option value="${c.id}" ${f.clase === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
      <label class="casilla-chica"><input type="checkbox" data-filtro-dest="bajas" ${f.bajas ? 'checked' : ''}> Ver dados de baja</label>
    </div>
    <p class="chico gris">${lista.length} de ${todos.length}</p>
    <div class="tabla-caja"><table class="tabla">
      <thead><tr><th>Señor/es (sector o empresa)</th><th>Nombre</th><th>Teléfono</th><th>Localidad</th><th>Clase</th><th>Ubicación de las herramientas</th><th></th></tr></thead>
      <tbody>${lista.map(d => `<tr class="${d.activo === false ? 'fila-baja' : ''}">
        <td><b>${esc(d.senor || '—')}</b></td><td>${esc(d.nombre || '')}</td><td class="mono">${esc(d.tel || '')}</td>
        <td>${esc(d.localidad || '')}</td><td>${esc(claseDestino(d.clase).corto)}${d.activo === false ? ' <span class="chip-portal">De baja</span>' : ''}</td>
        <td>${esc(d.ubic || '')}</td>
        <td><button class="btn btn-secundario btn-chico" data-accion="dest-editar" data-id="${esc(d.id)}">Editar</button></td></tr>`).join('') ||
        '<tr><td colspan="7" class="gris">No hay destinatarios con ese filtro.</td></tr>'}</tbody>
    </table></div>`);
}

function formDestinatario(d) {
  const x = d || { clase: 'persona', activo: true };
  const ubics = (S.invRes && S.invRes.ubicaciones) || [];
  const divs = [...new Set(((S.panol && S.panol.divisiones) || []).filter(Boolean))];
  const campo = (t, k, extra = '') => `<label>${t}<input name="${k}" value="${esc(x[k] || '')}" ${extra}></label>`;
  return `<section class="tarjeta"><form class="rem-form" data-form="destinatario" data-id="${esc(d ? d.id : '')}" novalidate>
    <h2 class="sub-portal">${d ? 'Editar destinatario' : 'Nuevo destinatario'}</h2>
    <div class="rem-campos">
      ${campo('Señor/es <span class="gris">(sector, cuadrilla o empresa)</span>', 'senor')}
      ${campo('Nombre <span class="gris">(quien recibe)</span>', 'nombre')}
      ${campo('Teléfono', 'tel', 'inputmode="tel"')}${campo('Localidad', 'localidad')}
      ${campo('Domicilio', 'domicilio')}${campo('C.P.', 'cp')}${campo('Provincia', 'provincia')}${campo('CUIT', 'cuit')}
    </div>
    <div class="rem-campos">
      <label>Clase<select name="clase">${CLASES_DESTINO.map(c => `<option value="${c.id}" ${x.clase === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
        <span class="chico gris">Solo se usa por dentro: no sale en el remito.</span></label>
      <label>Dónde quedan las herramientas<select name="ubic"><option value="">${listoHtas() ? 'Se elige al emitir' : 'Cargando ubicaciones…'}</option>
        ${[...new Set([...(x.ubic ? [x.ubic] : []), ...ubics])].map(u => `<option ${x.ubic === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      <label>División <span class="gris">(para el pañol)</span><select name="div"><option value="">—</option>
        ${[...new Set([...(x.div ? [x.div] : []), ...divs])].map(v => `<option ${x.div === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    </div>
    <label>Notas <span class="gris">(no salen en el remito)</span><textarea name="notas" rows="2" maxlength="300">${esc(x.notas || '')}</textarea></label>
    <div class="acciones-form">
      <button class="btn btn-primario" type="submit">Guardar</button>
      <button class="btn btn-secundario" type="button" data-accion="dest-cancelar">Cancelar</button>
      ${d ? `<button class="btn btn-secundario" type="button" data-accion="dest-baja" data-id="${esc(d.id)}">${d.activo === false ? 'Volver a dar de alta' : 'Dar de baja'}</button>` : ''}
    </div>
  </form></section>`;
}

/** Guarda el formulario (lo llama acciones.js en el submit). */
export async function guardarFormDestinatario(form) {
  const datos = Object.fromEntries(new FormData(form).entries());
  if (!String(datos.senor || '').trim() && !String(datos.nombre || '').trim()) { toast('Poné al menos el sector o el nombre.', 'error'); return; }
  const id = form.dataset.id || '';
  const previo = (S.destinatarios || []).find(d => d.id === id);
  try {
    await db.guardarDestinatario(id, { ...datos, activo: previo ? previo.activo !== false : true });
    toast('Destinatario guardado.');
    S.destEdit = null;
    form.remove();
    pintarDestinatarios();
  } catch (err) { toast('No se pudo guardar: ' + err.message, 'error'); }
}

export async function bajaDestinatario(id) {
  const d = (S.destinatarios || []).find(x => x.id === id); if (!d) return;
  const alta = d.activo === false;
  if (!confirm(alta ? `¿Volver a dar de alta a "${d.nombre || d.senor}"?` : `¿Dar de baja a "${d.nombre || d.senor}"? Deja de aparecer al emitir remitos (los remitos viejos no cambian).`)) return;
  try {
    await db.guardarDestinatario(id, { ...d, activo: alta });
    S.destEdit = null;
    document.querySelector('[data-form=destinatario]')?.remove();
    pintarDestinatarios();
  } catch (err) { toast('No se pudo cambiar: ' + err.message, 'error'); }
}

export async function importarArchivoDest(input) {
  const archivo = input.files && input.files[0]; if (!archivo) return;
  try {
    const datos = JSON.parse(await archivo.text());
    const lista = Array.isArray(datos) ? datos : datos.destinatarios;
    if (!Array.isArray(lista) || !lista.length || !('clase' in lista[0])) throw new Error('El archivo no tiene el formato esperado.');
    if (!confirm(`¿Cargar ${lista.length} destinatarios en la base?`)) return;
    const n = await db.importarDestinatarios(lista);
    toast(`Listo: ${n} destinatarios cargados.`);
  } catch (err) { toast('No se pudo importar: ' + err.message, 'error'); }
  input.value = '';
}
