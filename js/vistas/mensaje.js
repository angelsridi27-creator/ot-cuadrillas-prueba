// Mensaje del administrador para todos (desde 1.30.0): aparece en el Inicio del panel y arriba de "Mis órdenes".
import * as db from '../db.js';
import { S, esc, esDueno, toast } from '../nucleo.js';

/** Se suscribe una sola vez; cada cambio repinta los lugares donde se muestra. */
export function iniciarMensaje() {
  if (S.mensajeSub) return;
  S.mensajeSub = db.escucharMensaje(m => { S.mensaje = m; pintarMensaje(); });
}

const vigente = m => m && m.texto && (!m.hasta || m.hasta >= new Date().toISOString().slice(0, 10));

/** HTML del cartel (vacío si no hay mensaje vigente). En el Inicio el administrador además lo puede escribir. */
export function mensajeHtml(conEditor = false) {
  const m = S.mensaje;
  const editar = conEditor && esDueno();
  if (S.mensajeEditando && editar) {
    return `<form class="ini-mensaje-form tarjeta" data-form="mensaje">
      <label>Mensaje para todos <span class="gris">(lo ven todos los usuarios en el Inicio y en "Mis órdenes")</span>
        <textarea name="texto" rows="3" maxlength="600" required>${esc((m && m.texto) || '')}</textarea></label>
      <label class="rem-fecha">Mostrar hasta <span class="gris">(opcional)</span><input type="date" name="hasta" value="${esc((m && m.hasta) || '')}"></label>
      <div class="acciones-form"><button class="btn btn-primario" type="submit">Publicar</button>
        <button class="btn btn-secundario" type="button" data-accion="mensaje-cancelar">Cancelar</button>
        ${m && m.texto ? '<button class="btn btn-secundario" type="button" data-accion="mensaje-quitar">Quitar el mensaje</button>' : ''}</div>
    </form>`;
  }
  const cartel = vigente(m) ? `<div class="ini-mensaje" role="status">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM16 9a4 4 0 0 1 0 6"/></svg>
      <div><strong>Mensaje de ${esc(m.por || 'la administración')}</strong><p>${esc(m.texto)}</p></div>
      ${editar ? '<button class="enlace" data-accion="mensaje-editar">Cambiar</button>' : ''}</div>` : '';
  return cartel || (editar ? '<button class="ini-mensaje-nuevo" data-accion="mensaje-editar">+ Escribir un mensaje para todos</button>' : '');
}

export function pintarMensaje() {
  document.querySelectorAll('[data-mensaje]').forEach(el => { el.innerHTML = mensajeHtml(el.dataset.mensaje === 'editor'); });
}

export async function guardarFormMensaje(form) {
  const d = Object.fromEntries(new FormData(form).entries());
  try { await db.guardarMensaje(String(d.texto || ''), String(d.hasta || '')); S.mensajeEditando = false; pintarMensaje(); toast('Mensaje publicado.'); }
  catch (err) { toast('No se pudo publicar: ' + err.message, 'error'); }
}
export async function quitarMensaje() {
  if (!confirm('¿Quitar el mensaje para todos?')) return;
  try { await db.guardarMensaje(''); S.mensajeEditando = false; pintarMensaje(); }
  catch (err) { toast('No se pudo quitar: ' + err.message, 'error'); }
}
