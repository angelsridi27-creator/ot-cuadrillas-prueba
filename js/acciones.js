// Acciones: clics, cambios y formularios de toda la interfaz.
import * as db from './db.js';
import { hoyISO, fechaAR, secuenciaDeNro, codigoDeLinea, textoRelevamiento, fechaRelevISO, proximaFecha, PERMISOS_PANEL, PERMISOS_OPT_IN } from './logica.js';
import { NRO_OT_PDF } from './config.js';
import { ajustesRayos } from './rayos.js';
import { S, app, temaActual, aplicarTema, esSup, esDueno, limpiarSubs, toast, conservarScroll, pend } from './nucleo.js';
import { vistaLogin } from './vistas/acceso.js';
import { pintarOt, zonaEnvioCierre } from './vistas/cuadrilla.js';
import { pintarAvance } from './vistas/panel.js';
import { pintarTermo, pintarVehiculos } from './vistas/portal.js';
import { actualizarGlobos, pintarRecordatorios, iniciarRecordatorios, resumenDestinatarios } from './vistas/recordatorios.js';
import { pintarInventario, pintarPanol, pintarRemitosHist, descargarPdfCargo } from './vistas/herramientas.js';
import { descargarPdfRemito, pintarResultadosRN, pintarItemsRN, pintarPieRN, emitirRN, pintarRemitos, elegirDestRN, cambiarDestRN, pintarDestRN } from './vistas/remitos.js';
import { pintarDestinatarios, guardarFormDestinatario, bajaDestinatario, importarArchivoDest } from './vistas/destinatarios.js';
import { pintarMensaje, guardarFormMensaje, quitarMensaje } from './vistas/mensaje.js';
import { accionDemo } from './vistas/demo.js';
import { pintarErrores, idsErrores } from './vistas/errores.js';
import { pintarTecnico } from './vistas/tecnico.js';
import { supEmitir, pintarEmitir, supUsuarios, supPlanillas } from './vistas/gestion.js';
import { navegar, refrescarAvisos } from './main.js';
import { tablaAExcel, tablaAPdf } from './excel.js';
import { supRegistro, pintarRegistro } from './vistas/registro.js';

// ---------------- Acciones ----------------

async function descargarPdf(id) {
  if (!esSup()) return toast('El PDF solo lo puede descargar el supervisor.', 'error');
  const ot = (S.ot && S.ot.id === id) ? S.ot : (S.listaOts || []).find(o => o.id === id);
  if (!ot) return toast('No se encontró la OT', 'error');
  try {
    toast('Generando PDF…');
    const { generarPdfOT } = await import('./pdf.js');
    // OT viejas sin relevador: se toma de sus reclamos
    let relevo = ot.relevo || ((ot.relevamientos || [])[0] || {}).texto || '';
    if (!relevo) { try { relevo = textoRelevamiento(await db.leerReclamos((ot.items || []).map(i => i.rid))); } catch (_) { /* sin dato */ } }
    const bytes = await generarPdfOT(ot, S.config.colores, { codigoLinea: codigoDeLinea(S.config, ot.linea), relevo });
    const url = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    // Mientras el número de OT no esté definido, el archivo se nombra por línea y fecha de emisión
    a.download = (NRO_OT_PDF ? `OT ${ot.linea} - ${fechaAR(ot.fechaEmision).replace(/\//g, '-')}.pdf` : `OT ${ot.nro} - ${ot.linea}.pdf`)
      .replace(/[\\/:*?"<>|]/g, '-');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    console.error(e);
    toast('No se pudo generar el PDF. Si no hay señal y es la primera vez, probá con conexión.', 'error');
  }
}

app.addEventListener('click', async e => {
  const el = e.target.closest('[data-accion]');
  if (!el) return;
  const acc = el.dataset.accion;
  if (acc === 'nada') { e.stopPropagation(); return; }
  if (acc === 'demo-cargar' || acc === 'demo-vaciar') { accionDemo(acc === 'demo-cargar', el); return; }
  if (acc === 'err-actualizar') { pintarErrores(); return; }
  if (acc === 'tec-actualizar') { pintarTecnico(); return; }
  if (acc === 'err-borrar') {
    const ids = idsErrores();
    if (!ids.length || !confirm(`¿Borrar los ${ids.length} errores registrados? No se pueden recuperar.`)) return;
    el.disabled = true;
    try { await db.borrarErrores(ids); toast('Errores borrados', 'ok'); } catch (err) { toast('No se pudieron borrar: ' + err.message, 'error'); }
    pintarErrores(); return;
  }
  if (acc === 'registro-actualizar') { supRegistro(); return; }
  if (acc === 'cargo-pdf') { el.disabled = true; await descargarPdfCargo(el.dataset.ubic || ''); el.disabled = false; return; }
  if (acc === 'menu-movil' || acc === 'menu-cerrar') {
    const p = document.querySelector('.panel');
    const abrir = acc === 'menu-movil' && !(p && p.classList.contains('menu-abierto'));
    if (p) p.classList.toggle('menu-abierto', abrir);
    const b = document.querySelector('[data-accion=menu-movil]'); if (b) b.setAttribute('aria-expanded', String(abrir));
    return;
  }
  if (acc === 'excel' || acc === 'pdf-tabla') {
    const tabla = el.parentElement && el.parentElement.nextElementSibling && el.parentElement.nextElementSibling.querySelector('table');
    if (!tabla) return;
    const h1 = document.querySelector('#panel-main h1'), sec = el.closest('section');
    const h2 = sec && sec.querySelector('h2');
    const titulo = [h1 && h1.textContent.trim(), h2 && h2.textContent.trim()].filter(Boolean).join(' - ') || 'Portal';
    if (acc === 'excel') {
      try { const n = tablaAExcel(/** @type {HTMLTableElement} */ (tabla), titulo); toast('Descargado: ' + n); }
      catch (err) { toast('No se pudo armar el Excel: ' + err.message, 'error'); }
      return;
    }
    el.disabled = true;
    // El perfilado tiene su propio informe: una hoja por piquete con los valores de cada aislador y los gráficos
    if (tabla.dataset.informe === 'perfilado') {
      try { await (await import('./vistas/perfilado.js')).bajarInformePerfilado(); }
      catch (err) { toast('No se pudo armar el PDF: ' + err.message, 'error'); }
      el.disabled = false;
      return;
    }
    try { const n = await tablaAPdf(/** @type {HTMLTableElement} */ (tabla), titulo); toast('Descargado: ' + n); }
    catch (err) { toast('No se pudo armar el PDF: ' + err.message, 'error'); }
    el.disabled = false;
    return;
  }
  if (acc === 'tema') {
    try { localStorage.setItem('tema', temaActual() === 'oscuro' ? 'claro' : 'oscuro'); } catch (_) { /* sin almacenamiento */ }
    aplicarTema(); return;
  }
  // ---- Remitos ----
  if (acc === 'mensaje-editar') { S.mensajeEditando = true; pintarMensaje(); document.querySelector('[data-form=mensaje] textarea')?.focus(); return; }
  if (acc === 'mensaje-cancelar') { S.mensajeEditando = false; pintarMensaje(); return; }
  if (acc === 'mensaje-quitar') { quitarMensaje(); return; }
  if (acc === 'rn-dest') { elegirDestRN(el.dataset.id); return; }
  if (acc === 'rn-dest-cambiar') { cambiarDestRN(); return; }
  if (acc === 'dest-nuevo') { S.destEdit = 'nuevo'; if (location.hash.includes('/sup/destinatarios')) { document.querySelector('[data-form=destinatario]')?.remove(); pintarDestinatarios(); } return; }
  if (acc === 'dest-editar') { S.destEdit = el.dataset.id; document.querySelector('[data-form=destinatario]')?.remove(); pintarDestinatarios(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (acc === 'dest-cancelar') { S.destEdit = null; document.querySelector('[data-form=destinatario]')?.remove(); pintarDestinatarios(); return; }
  if (acc === 'dest-baja') { bajaDestinatario(el.dataset.id); return; }
  if (acc === 'rn-add') {
    const k = el.dataset.k, v = el.dataset.v;
    if (k === 'hta') S.rn.items.push({ k, id: v });
    else if (k === 'panol') S.rn.items.push({ k, m: v, q: 1 });
    else S.rn.items.push({ k: 'libre', d: v, q: 1 });
    S.rn.q = '';
    const b = document.querySelector('[data-rn-buscar]'); if (b) { b.value = ''; b.focus(); }
    pintarResultadosRN(); pintarItemsRN(); return;
  }
  if (acc === 'rn-quitar') { S.rn.items.splice(Number(el.dataset.i), 1); pintarResultadosRN(); pintarItemsRN(); return; }
  if (acc === 'rn-emitir') { emitirRN(); return; }
  if (acc === 'rem-vista') { S.remFiltro.vista = el.dataset.valor; pintarRemitos(); return; }
  if (acc === 'rem-pdf') { const r = (S.remitos || []).find(x => x.id === el.dataset.id); if (r) descargarPdfRemito(r); return; }
  if (acc === 'rem-firmado') {
    const r = (S.remitos || []).find(x => x.id === el.dataset.id); if (!r) return;
    if (!confirm(`¿Marcar el remito ${r.nro} como firmado?\n\nHacelo cuando tengas la copia firmada.`)) return;
    db.marcarRemitoFirmado(r.id, { uid: S.user.uid, nombre: (S.perfil && S.perfil.nombre) || S.user.email })
      .then(() => toast('Remito marcado como firmado', 'ok')).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'rem-anular') { S.remAnular = el.dataset.id; pintarRemitos(); const t = document.querySelector('[data-rem-motivo]'); if (t) t.focus(); return; }
  if (acc === 'rem-anular-cancelar') { S.remAnular = null; pintarRemitos(); return; }
  if (acc === 'rem-anular-ok') {
    const t = document.querySelector('[data-rem-motivo]'); const motivo = t ? t.value.trim() : '';
    if (!motivo) { toast('Escribí el motivo de la anulación.', 'error'); if (t) t.focus(); return; }
    el.disabled = true; el.textContent = 'Anulando…';
    try { const r = await db.anularRemito(el.dataset.id, motivo); S.remAnular = null; toast(`Remito ${r.nro} anulado`, 'ok'); pintarRemitos(); }
    catch (err) { toast(err.message, 'error'); el.disabled = false; el.textContent = 'Anular remito'; }
    return;
  }
  if (acc === 'cerrar-hoja') {
    if (e.target.closest('.hoja') && el.classList.contains('velo')) return;
    S.seleccion = null; S.modoProceso = false; conservarScroll(pintarOt); return;
  }
  if (acc === 'proceso') { S.modoProceso = true; S.motivo = ''; conservarScroll(pintarOt); return; }
  if (acc === 'cancelar-proceso') { S.modoProceso = false; conservarScroll(pintarOt); return; }
  if (acc === 'motivo') {
    const ta = app.querySelector('[data-motivo]');
    if (ta) { ta.value = el.dataset.valor; S.motivo = ta.value; ta.focus(); }
    return;
  }
  if (acc === 'confirmar-proceso') {
    const ta = app.querySelector('[data-motivo]');
    const motivo = (ta ? ta.value : S.motivo || '').trim();
    if (!motivo) { toast('Escribí o elegí el motivo.', 'error'); return; }
    const ot = S.ot; const it = ot.items.find(x => x.rid === el.dataset.rid);
    S.seleccion = null; S.modoProceso = false; S.motivo = '';
    pend.agregar(ot.id, it.rid);
    db.marcarEnProceso(ot, it, hoyISO(), motivo, S.perfil)
      .catch(err => { pend.limpiar(ot.id); toast('No se pudo guardar: ' + err.message, 'error'); });
    conservarScroll(pintarOt);
    return;
  }
  if (acc === 'prioritario') {
    const valor = el.dataset.valor === '1';
    db.cambiarPrioritario(S.ot.id, el.dataset.rid, valor)
      .then(() => toast(valor ? 'Marcado como prioritario' : 'Prioridad quitada', 'ok'))
      .catch(err => toast(err.message, 'error'));
    S.seleccion = null; conservarScroll(pintarOt);
    return;
  }
  if (acc === 'reiniciar') { location.reload(); return; }
  if (acc === 'tachado-off') {
    if (!esSup()) return;
    if (!confirm('¿Desactivar el tachado de la poda que certifican los inspectores?\n\nLos reclamos que ya estaban tachados vuelven a su estado anterior y las cuadrillas los ven como pendientes. La forma de volver a activarlo se define más adelante.')) return;
    db.guardarTachadoPrivado(false, S.perfil)
      .then(() => toast('Tachado de poda privada desactivado', 'ok'))
      .catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'salir') { limpiarSubs(); iniciarRecordatorios(null); if (S.remSub) { S.remSub(); S.remSub = null; S.remitos = []; } S.rn = null; await db.salir(); location.hash = '#/'; return; }
  if (acc === 'inv-abrir') { navegar('#/sup/inv/' + encodeURIComponent(el.dataset.id)); return; }
  if (acc === 'inv-estado') { S.invFiltro.e = S.invFiltro.e === el.dataset.valor ? '' : el.dataset.valor; pintarInventario(); return; }
  if (acc === 'panol-bajos') { S.panolFiltro.bajos = !S.panolFiltro.bajos; pintarPanol(); return; }
  if (acc === 'panol-vista') { S.panolFiltro.vista = el.dataset.valor; pintarPanol(); return; }
  if (acc === 'rec-hecho') {
    const r = S.rec.find(x => x.id === el.dataset.id); if (!r) return;
    const hecho = !r.hecho;
    // Uno que se repite no se cierra: pasa a su próxima fecha
    const prox = hecho ? proximaFecha(r) : '';
    if (prox) {
      r.fecha = prox; actualizarGlobos(); pintarRecordatorios();
      db.guardarRecordatorio(S.user.uid, r.id, { fecha: prox }).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
      toast(`Hecho. Vuelve el ${fechaAR(prox)}`, 'ok');
      return;
    }
    r.hecho = hecho; actualizarGlobos(); pintarRecordatorios();
    db.guardarRecordatorio(S.user.uid, r.id, { hecho, hechoEn: hecho ? new Date().toISOString() : '' }).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'rec-editar') { S.recEditando = el.dataset.id; pintarRecordatorios(); const i = document.querySelector('.rec-editando input[name=texto]'); if (i) i.focus(); return; }
  if (acc === 'rec-cancelar') { S.recEditando = null; pintarRecordatorios(); return; }
  if (acc === 'rec-borrar') {
    const r = S.rec.find(x => x.id === el.dataset.id); if (!r) return;
    if (!confirm(`¿Borrar el recordatorio "${r.texto}"?`)) return;
    S.rec = S.rec.filter(x => x.id !== r.id); actualizarGlobos(); pintarRecordatorios();
    db.borrarRecordatorio(S.user.uid, r.id).catch(err => toast('No se pudo borrar: ' + err.message, 'error'));
    return;
  }
  if (acc === 'instalar' && S.instalar) { S.instalar.prompt(); S.instalar = null; refrescarAvisos(); return; }
  if (acc === 'filtro') { S.filtro = el.dataset.valor; conservarScroll(pintarOt); return; }
  if (acc === 'abrir') { S.seleccion = el.dataset.rid; S.modoProceso = false; conservarScroll(pintarOt); return; }
  if (acc === 'marcar' || acc === 'desmarcar') {
    const ot = S.ot; const it = ot.items.find(x => x.rid === el.dataset.rid);
    const hoy = hoyISO();
    S.seleccion = null;
    pend.agregar(ot.id, it.rid);
    const p = acc === 'marcar' ? db.marcarRealizado(ot, it, hoy, S.perfil) : db.desmarcar(ot, it);
    p.then(() => { /* el listener actualiza la vista */ })
      .catch(err => { pend.limpiar(ot.id); toast('No se pudo guardar: ' + err.message, 'error'); });
    conservarScroll(pintarOt);
    if (acc === 'marcar' && navigator.vibrate) navigator.vibrate(30);
    return;
  }
  if (acc === 'pdf') return descargarPdf(el.dataset.id);
  if (acc === 'confirmar-privado' || acc === 'descartar-privado') {
    const r = (S.revisar || []).find(x => x.id === el.dataset.rid);
    if (!r) return;
    el.disabled = true;
    try {
      if (acc === 'confirmar-privado') {
        const msg = await db.confirmarPrivado(r, r.candidatos[Number(el.dataset.i)], S.perfil);
        toast(msg || 'Reclamo cerrado y tachado en la OT', 'ok');
      } else {
        await db.descartarRevisar(r, S.perfil);
        toast('Queda pendiente para la cuadrilla', 'ok');
      }
    } catch (err) { el.disabled = false; toast('No se pudo guardar: ' + err.message, 'error'); }
    return;
  }
  if (acc === 'estado-ot') {
    const cerrar = el.dataset.valor === 'cerrada';
    if (cerrar && !confirm('¿Cerrar la OT? La cuadrilla ya no podrá marcar trabajos.')) return;
    try { await db.cambiarEstadoOt(el.dataset.id, el.dataset.valor); toast(cerrar ? 'OT cerrada' : 'OT reabierta', 'ok'); }
    catch (err) { toast(err.message, 'error'); }
    return;
  }
  if (acc === 'recargar-reclamos') { S.elegidos = null; return supEmitir(true); }
  if (acc === 'termo-pri') { S.termoFiltro.pri = S.termoFiltro.pri === el.dataset.valor ? '' : el.dataset.valor; pintarTermo(); return; }
  if (acc === 'veh-cat') { S.vehFiltro.cat = S.vehFiltro.cat === el.dataset.valor ? '' : el.dataset.valor; S.vehFiltro.rto = ''; pintarVehiculos(); return; }
  if (acc === 'veh-rto') { S.vehFiltro.rto = S.vehFiltro.rto === el.dataset.valor ? '' : el.dataset.valor; S.vehFiltro.cat = ''; pintarVehiculos(); return; }
  if (acc === 'veh-abrir') { navegar('#/sup/vehiculos/' + encodeURIComponent(el.dataset.id)); return; }
  if (acc === 'mapa-cerrar') { if (S.mapaCtl) S.mapaCtl.seleccionar(null); return; }
  if (acc === 'mapa-ir') { const x = (S.mapaTop || [])[Number(el.dataset.i)]; if (x && S.mapaCtl) S.mapaCtl.seleccionar(x.sel); return; }
  if (acc === 'usr-permisos') { if (!esDueno()) return; S.usrPermisos = el.dataset.uid; supUsuarios(); return; }
  if (acc === 'usr-permisos-cerrar') { S.usrPermisos = null; supUsuarios(); return; }
  if (acc === 'perm-todo' || acc === 'perm-nada') {
    document.querySelectorAll('[data-form=usr-permisos] input[type=checkbox]').forEach(c => { c.checked = acc === 'perm-todo'; });
    return;
  }
  if (acc === 'usr-clave') { S.usrClave = el.dataset.uid; supUsuarios(); setTimeout(() => { const i = document.querySelector('[data-form=usr-clave] input'); if (i) i.focus(); }, 50); return; }
  if (acc === 'usr-clave-cerrar') { S.usrClave = null; supUsuarios(); return; }
  if (acc === 'usr-eliminar') {
    const u = (S.usuarios || []).find(x => x.id === el.dataset.uid);
    if (!u) return;
    if (!confirm(`¿Eliminar a ${u.nombre} (${u.usuario})?\n\nSe borra su cuenta y no va a poder ingresar más. No se puede deshacer. Lo que ya marcó en las OT y en la poda queda registrado.\n\nSi solo querés que no entre por un tiempo, usá "Desactivar".`)) return;
    el.disabled = true; el.textContent = 'Eliminando…';
    try { await db.adminUsuario('eliminar', u.id); toast(`${u.nombre} fue eliminado`, 'ok'); }
    catch (err) { toast(err.message, 'error'); }
    supUsuarios();
    return;
  }
  if (acc && acc.startsWith('pl-')) {
    const lista = [...(S.config.planillas || [])];
    const i = Number(el.dataset.i);
    if (acc === 'pl-editar') { S.planillaEdit = i; supPlanillas(); return; }
    if (acc === 'pl-cancelar') { S.planillaEdit = null; supPlanillas(); return; }
    if (acc === 'pl-borrar') {
      if (!confirm(`¿Borrar "${lista[i].nombre}" del menú Planillas?\n\nLa planilla en sí no se toca.`)) return;
      lista.splice(i, 1);
    }
    if (acc === 'pl-subir' && i > 0) [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]];
    if (acc === 'pl-bajar' && i < lista.length - 1) [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]];
    S.planillaEdit = null;
    try { await db.guardarPlanillas(lista); } catch (err) { toast(err.message, 'error'); }
    return;
  }
  if (acc === 'activo') {
    try { await db.actualizarUsuario(el.dataset.uid, { activo: el.dataset.valor === '1' }); supUsuarios(); }
    catch (err) { toast(err.message, 'error'); }
  }
  if (acc === 'usr-perfilado') {
    try { await db.actualizarUsuario(el.dataset.uid, { perfilado: el.dataset.valor === '1' }); supUsuarios(); }
    catch (err) { toast(err.message, 'error'); }
  }
});

app.addEventListener('input', e => {
  if (e.target.matches('[data-rn-dest-buscar]') && S.rn) {
    S.rn.dq = e.target.value;
    const pos = /** @type {HTMLInputElement} */ (e.target).selectionStart;
    pintarDestRN();
    const n = /** @type {HTMLInputElement|null} */ (document.querySelector('[data-rn-dest-buscar]'));
    if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    return;
  }
  if (e.target.matches('[data-filtro-dest="q"]')) {
    S.destFiltro.q = e.target.value;
    const pos = /** @type {HTMLInputElement} */ (e.target).selectionStart;
    pintarDestinatarios();
    const n = /** @type {HTMLInputElement|null} */ (document.querySelector('[data-filtro-dest="q"]'));
    if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    return;
  }
  if (e.target.matches('[data-rn]') && S.rn) {
    const [a, b] = e.target.dataset.rn.split('.');
    if (b) S.rn[a][b] = e.target.value; else S.rn[a] = e.target.value;
    if (a === 'destino' || a === 'fecha') pintarItemsRN();
    return;
  }
  if (e.target.matches('[data-rn-buscar]') && S.rn) { S.rn.q = e.target.value; clearTimeout(S.rnReloj); S.rnReloj = setTimeout(pintarResultadosRN, 150); return; }
  if (e.target.matches('[data-rn-q]') && S.rn) { const it = S.rn.items[Number(e.target.dataset.rnQ)]; if (it) it.q = e.target.value; pintarPieRN(); return; }
  if (e.target.matches('[data-rn-d]') && S.rn) { const it = S.rn.items[Number(e.target.dataset.rnD)]; if (it) it.d = e.target.value; pintarPieRN(); return; }
  if (e.target.matches('[data-filtro-rem="q"]')) { S.remFiltro.q = e.target.value; repintarConFoco(pintarRemitos, '[data-filtro-rem="q"]'); return; }
  if (e.target.matches('[data-filtro-inv="q"]')) { S.invFiltro.q = e.target.value; repintarConFoco(pintarInventario, '[data-filtro-inv="q"]'); return; }
  if (e.target.matches('[data-filtro-panol="q"]')) { S.panolFiltro.q = e.target.value; repintarConFoco(pintarPanol, '[data-filtro-panol="q"]'); return; }
  if (e.target.matches('[data-filtro-rh="q"]')) { S.rhFiltro.q = e.target.value; repintarConFoco(pintarRemitosHist, '[data-filtro-rh="q"]'); return; }
  if (e.target.matches('[data-filtro-termo="q"]')) { S.termoFiltro.q = e.target.value; repintarConFoco(pintarTermo, '[data-filtro-termo="q"]'); return; }
  if (e.target.matches('[data-filtro-veh="q"]')) { S.vehFiltro.q = e.target.value; repintarConFoco(pintarVehiculos, '[data-filtro-veh="q"]'); return; }
  if (e.target.matches('[data-reg-filtro="q"]')) { S.regFiltro.q = e.target.value; repintarConFoco(pintarRegistro, '[data-reg-filtro="q"]'); return; }
  if (e.target.matches('[data-avance-buscar]')) {
    S.avanceBuscar = e.target.value;
    clearTimeout(S.avanceReloj);
    S.avanceReloj = setTimeout(() => { if (S.avanceTramos) supAvanceRepintar(); }, 200);
  }
});
function repintarConFoco(fn, sel) {
  clearTimeout(S.relojFiltro);
  S.relojFiltro = setTimeout(() => {
    const act = document.activeElement;
    const pos = act && act.matches && act.matches(sel) ? act.selectionStart : null;
    fn();
    if (pos != null) { const el = document.querySelector(sel); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
  }, 200);
}
function supAvanceRepintar() {
  // repinta con los datos ya leídos, conservando el foco y el cursor en el buscador
  const act = document.activeElement;
  const pos = act && act.matches && act.matches('[data-avance-buscar]') ? act.selectionStart : null;
  pintarAvance(S.avanceTramos);
  if (pos != null) { const el = document.querySelector('[data-avance-buscar]'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
}
app.addEventListener('change', async e => {
  if (e.target.matches('[data-rec-para] input[name=para]')) { resumenDestinatarios(); return; }
  if (e.target.matches('select[data-reg-filtro]')) { S.regFiltro[e.target.dataset.regFiltro] = e.target.value; pintarRegistro(); return; }
  // se repinta después del evento: si no, el campo que pierde el foco se borra mientras el navegador lo usa
  if (e.target.matches('[data-rn-q]') && S.rn) { setTimeout(pintarItemsRN, 0); return; }
  if (e.target.matches('[data-rn="destino.nombre"], [data-rn="destino.senor"]') && S.rn) {
    // Si ya se le hizo un remito a esa persona, se completan los datos que falten
    const campo = e.target.dataset.rn.split('.')[1];
    const prev = (S.remitos || []).find(r => r.destino && r.destino[campo] && r.destino[campo] === e.target.value);
    if (prev) {
      ['senor', 'nombre', 'tel', 'localidad', 'domicilio', 'cp', 'provincia', 'cuit', 'div'].forEach(k => {
        if (!S.rn.destino[k] && prev.destino[k]) { S.rn.destino[k] = prev.destino[k]; const i = document.querySelector(`[data-rn="destino.${k}"]`); if (i) i.value = prev.destino[k]; }
      });
    }
    return;
  }
  if (e.target.matches('[data-filtro-inv]') && e.target.dataset.filtroInv !== 'q') { S.invFiltro[e.target.dataset.filtroInv] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; pintarInventario(); return; }
  if (e.target.matches('[data-filtro-panol]') && e.target.dataset.filtroPanol !== 'q') { S.panolFiltro[e.target.dataset.filtroPanol] = e.target.value; pintarPanol(); return; }
  if (e.target.matches('[data-filtro-rh]') && e.target.dataset.filtroRh !== 'q') { S.rhFiltro[e.target.dataset.filtroRh] = e.target.value; pintarRemitosHist(); return; }
  if (e.target.matches('[data-filtro-dest]') && e.target.dataset.filtroDest !== 'q') { S.destFiltro[e.target.dataset.filtroDest] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; pintarDestinatarios(); return; }
  if (e.target.matches('[data-importar-dest]')) { importarArchivoDest(e.target); return; }
  if (e.target.matches('[data-importar-remitos]')) {
    const archivo = e.target.files && e.target.files[0]; if (!archivo) return;
    (async () => {
      try {
        const datos = JSON.parse(await archivo.text());
        const lista = Array.isArray(datos) ? datos : datos.remitos;
        if (!Array.isArray(lista) || !lista.length || !lista[0].hoja) throw new Error('El archivo no tiene el formato esperado.');
        if (!confirm(`¿Importar ${lista.length} remitos históricos? Reemplaza lo importado antes.`)) return;
        const n = await db.importarRemitosHist(lista);
        toast(`Listo: ${lista.length} remitos importados (${n} años).`);
      } catch (err) { toast('No se pudo importar: ' + err.message, 'error'); }
      e.target.value = '';
    })();
    return;
  }
  if (e.target.matches('[data-filtro-termo]') && e.target.dataset.filtroTermo !== 'q') { S.termoFiltro[e.target.dataset.filtroTermo] = e.target.value; pintarTermo(); return; }
  if (e.target.matches('[data-filtro-veh]') && e.target.dataset.filtroVeh !== 'q') { S.vehFiltro[e.target.dataset.filtroVeh] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; pintarVehiculos(); return; }
  if (e.target.matches('[data-mapa-tipo]')) { S.mapaFiltro[e.target.dataset.mapaTipo] = e.target.checked; S.mapaRecalcular && S.mapaRecalcular(); return; }
  if (e.target.matches('[data-mapa-sev]')) { S.mapaFiltro.sev[e.target.dataset.mapaSev] = e.target.checked; S.mapaRecalcular && S.mapaRecalcular(); return; }
  if (e.target.matches('[data-mapa-calles]')) { S.mapaFiltro.calles = e.target.checked; S.mapaCtl && S.mapaCtl.calles(e.target.checked); return; }
  if (e.target.matches('[data-avance-orden]')) { S.avanceOrden = e.target.value; if (S.avanceTramos) pintarAvance(S.avanceTramos); return; }
  const el = e.target.closest('[data-cambio]');
  if (!el) return;
  const c = el.dataset.cambio;
  if (c === 'linea') { S.lineaElegida = el.value; S.elegidos = null; pintarEmitir(); return; }
  if (c === 'elegir') {
    el.checked ? S.elegidos.add(el.dataset.rid) : S.elegidos.delete(el.dataset.rid);
    const n = app.querySelector('[data-elegidos]'); if (n) n.textContent = S.elegidos.size;
    return;
  }
  if (c === 'prio') {
    if (el.checked) {
      S.prioritarios.add(el.dataset.rid);
      // un prioritario siempre va incluido en la OT
      S.elegidos.add(el.dataset.rid);
      const cb = app.querySelector(`[data-cambio="elegir"][data-rid="${el.dataset.rid}"]`); if (cb) cb.checked = true;
    } else S.prioritarios.delete(el.dataset.rid);
    const n = app.querySelector('[data-prioritarios]'); if (n) n.textContent = S.prioritarios.size;
    const m = app.querySelector('[data-elegidos]'); if (m) m.textContent = S.elegidos.size;
    return;
  }
  if (c === 'todos') {
    app.querySelectorAll('[data-cambio="elegir"]').forEach(cb => {
      cb.checked = el.checked; el.checked ? S.elegidos.add(cb.dataset.rid) : S.elegidos.delete(cb.dataset.rid);
    });
    const n = app.querySelector('[data-elegidos]'); if (n) n.textContent = S.elegidos.size;
    return;
  }
  if (c === 'texto') {
    const r = S.reclamos.find(x => x.id === el.dataset.rid);
    const nuevo = el.value.trim();
    if (r && nuevo !== r.textoOT) {
      try { await db.guardarTextoOT(r.id, nuevo); r.textoOT = nuevo; el.classList.add('guardado'); setTimeout(() => el.classList.remove('guardado'), 1200); }
      catch (err) { toast('No se guardó el texto: ' + err.message, 'error'); }
    }
    return;
  }
});

let temporizadorObs = null;
app.addEventListener('input', e => {
  if (e.target.matches('[data-form=emitir] [name=codigo], [data-form=emitir] [name=nro]')) e.target.dataset.tocado = '1';
  if (e.target.matches('[data-motivo]')) { S.motivo = e.target.value; return; }
  const el = e.target.closest('[data-escribir="obs"]');
  if (!el || !S.ot) return;
  const otId = S.ot.id, fecha = hoyISO(), texto = el.value.trim();
  const estado = app.querySelector('[data-zona="obs-estado"]');
  if (estado) estado.textContent = 'Guardando…';
  clearTimeout(temporizadorObs);
  temporizadorObs = setTimeout(() => {
    pend.agregar(otId, 'obs');
    db.guardarObservacionJornada(otId, fecha, texto).catch(err => toast(err.message, 'error'));
    const est = app.querySelector('[data-zona="obs-estado"]');
    if (est) est.textContent = 'Observación guardada';
    const env = app.querySelector('[data-zona="envio"]');
    if (env && S.ot && S.ot.id === otId) env.innerHTML = zonaEnvioCierre(S.ot);
  }, 700);
});

app.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  // todos los campos de los formularios del portal son texto
  const d = /** @type {Record<string, string>} */ (Object.fromEntries(new FormData(/** @type {HTMLFormElement} */ (f)).entries()));
  const boton = f.querySelector('[type="submit"]');
  const ocupado = v => { if (boton) { boton.disabled = v; } };

  if (f.dataset.form === 'destinatario') { await guardarFormDestinatario(f); return; }
  if (f.dataset.form === 'mensaje') { await guardarFormMensaje(f); return; }
  if (f.dataset.form === 'buscar') {
    const q = String(d.q || '').trim();
    if (q) navegar('#/sup/buscar/' + encodeURIComponent(q));
    return;
  }
  if (f.dataset.form === 'rec-nuevo' || f.dataset.form === 'rec-editar') {
    const texto = String(d.texto || '').trim();
    if (!texto) { toast('Escribí qué tenés que recordar.', 'error'); f.querySelector('[name=texto]').focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) { toast('Elegí una fecha.', 'error'); return; }
    const datos = { texto: texto.slice(0, 200), fecha: d.fecha, hora: d.hora || '', nota: String(d.nota || '').trim().slice(0, 1000),
      ...('repite' in d ? { repite: d.repite, diaMes: d.repite === 'mes' ? Number(d.fecha.slice(8)) : 0 } : {}) };
    const id = f.dataset.form === 'rec-editar' ? f.dataset.id : '';
    if (id) {
      db.guardarRecordatorio(S.user.uid, id, datos).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
      S.recEditando = null; pintarRecordatorios();
      return;
    }
    Object.assign(datos, { hecho: false, hechoEn: '' });
    // Para quién: yo y/o otros usuarios (solo supervisores; sin la lista, es solo para mí)
    const marcados = [...f.querySelectorAll('input[name=para]:checked')].map(i => /** @type {HTMLInputElement} */ (i));
    const hayLista = !!f.querySelector('input[name=para]');
    const paraMi = !hayLista || marcados.some(i => i.value === 'yo');
    const otros = marcados.filter(i => i.value !== 'yo').map(i => ({ uid: i.value, nombre: i.dataset.nombre || '' }));
    if (!paraMi && !otros.length) { toast('Elegí para quién es el recordatorio.', 'error'); return; }
    const de = { uid: S.user.uid, nombre: String((S.perfil && S.perfil.nombre) || 'Administrador').slice(0, 80) };
    if (paraMi) db.guardarRecordatorio(S.user.uid, '', datos).catch(err => toast('No se pudo guardar: ' + err.message, 'error'));
    otros.forEach(o => db.guardarRecordatorio(o.uid, '', { ...datos, de })
      .catch(err => toast(`No se pudo mandar a ${o.nombre}: ${err.code === 'permission-denied' ? 'sin permiso' : err.message}`, 'error')));
    if (otros.length) db.anotar('Recordatorio enviado', `"${texto.slice(0, 120)}" para el ${datos.fecha} → ${otros.map(o => o.nombre).join(', ')}`);
    f.reset(); f.querySelector('[name=fecha]').value = f.dataset.fecha || hoyISO(); resumenDestinatarios();
    const det = f.querySelector('[data-rec-para]'); if (det) /** @type {HTMLDetailsElement} */ (det).open = false;
    toast(otros.length ? `Recordatorio enviado a ${otros.length === 1 ? otros[0].nombre : otros.length + ' personas'}${paraMi ? ' (y a vos)' : ''}` : 'Recordatorio agregado');
    return;
  }
  if (f.dataset.form === 'login') {
    if (!d.usuario || !d.clave) return vistaLogin('Completá usuario y contraseña.');
    ocupado(true);
    try { await db.ingresar(d.usuario, d.clave); }
    catch (err) {
      const msg = /network|offline/i.test(err.code || err.message) ? 'Sin conexión. La primera vez necesitás señal para ingresar.'
        : 'Usuario o contraseña incorrectos.';
      vistaLogin(msg);
    }
    return;
  }

  if (f.dataset.form === 'emitir') {
    const elegidos = S.reclamos.filter(r => S.elegidos.has(r.id));
    if (!elegidos.length) return toast('Elegí al menos un reclamo.', 'error');
    if (!d.cuadrilla.trim()) return toast('Indicá la cuadrilla.', 'error');
    ocupado(true);
    try {
      const sec = secuenciaDeNro(d.nro) || S.secuenciaSugerida;
      await db.emitirOt({
        nro: d.nro.trim(), secuencia: sec, linea: S.lineaElegida, codigoLinea: d.codigo.trim(),
        cuadrilla: d.cuadrilla.trim(), encargados: [d.enc1.trim(), d.enc2.trim()],
        relevo: d.relevo.trim(), observacion: d.obs.trim(),
        // fecha del relevamiento más nuevo incluido: los reclamos de relevamientos posteriores se suman solos a esta OT
        relevCorte: elegidos.map(r => fechaRelevISO(r.fecha)).filter(Boolean).sort().pop() || '',
        prioritarios: [...S.prioritarios].filter(rid => S.elegidos.has(rid))
      }, elegidos, S.perfil);
      toast(`OT ${d.nro} emitida`, 'ok');
      elegidos.forEach(r => { r.otNro = d.nro.trim(); });
      S.elegidos = null;
      navegar('#/sup/ots');
    } catch (err) { toast('No se pudo emitir: ' + err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'planilla') {
    const nombre = String(d.nombre || '').trim();
    let url = String(d.url || '').trim();
    if (!nombre) return toast('Poné un nombre para la planilla.', 'error');
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch (_) { return toast('El link no es válido.', 'error'); }
    /** @type {Partial<Planilla>[]} */
    const lista = [...(S.config.planillas || [])];
    // al editar se conserva el id: los permisos de cada supervisor apuntan a ese id
    if (S.planillaEdit != null && lista[S.planillaEdit]) lista[S.planillaEdit] = { ...lista[S.planillaEdit], nombre, url };
    else lista.push({ nombre, url });
    ocupado(true);
    try { await db.guardarPlanillas(lista); S.planillaEdit = null; toast('Planilla guardada', 'ok'); }
    catch (err) { toast(err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'usr-permisos') {
    if (!esDueno()) return;
    const u = (S.usuarios || []).find(x => x.id === S.usrPermisos);
    if (!u) return;
    const marcados = new Set([...f.querySelectorAll('input[name=ver]:checked')].map(c => c.value));
    const plMarcadas = new Set([...f.querySelectorAll('input[name=planilla]:checked')].map(c => c.value));
    const claves = PERMISOS_PANEL.flatMap(g => g.items.map(([k]) => k));
    const ocultos = claves.filter(k => !PERMISOS_OPT_IN.includes(k) && !marcados.has(k));
    const habilitados = claves.filter(k => PERMISOS_OPT_IN.includes(k) && marcados.has(k));
    const planillasOcultas = (S.config.planillas || []).map(p => p.id || p.url).filter(k => !plMarcadas.has(k));
    ocupado(true);
    try {
      await db.guardarPermisos(u.id, { ocultos, planillasOcultas, habilitados });
      S.usrPermisos = null; supUsuarios();
      toast(`Permisos de ${u.nombre} guardados`, 'ok');
    } catch (err) { toast(err.message, 'error'); ocupado(false); }
    return;
  }

  if (f.dataset.form === 'usr-clave') {
    const u = (S.usuarios || []).find(x => x.id === S.usrClave);
    if (!u) return;
    if (String(d.clave || '').length < 6) return toast('La contraseña necesita al menos 6 caracteres.', 'error');
    ocupado(true); if (boton) boton.textContent = 'Guardando…';
    try {
      await db.adminUsuario('clave', u.id, d.clave);
      S.usrClave = null; supUsuarios();
      toast(`Contraseña de ${u.nombre} cambiada`, 'ok');
    } catch (err) { toast(err.message, 'error'); ocupado(false); if (boton) boton.textContent = 'Guardar contraseña'; }
    return;
  }

  if (f.dataset.form === 'usuario') {
    if (!/^[a-z0-9._-]+$/.test(d.usuario.trim().toLowerCase())) return toast('El usuario solo puede tener letras minúsculas, números, punto, guion y guion bajo.', 'error');
    if (String(d.clave).length < 6) return toast('La contraseña debe tener al menos 6 caracteres.', 'error');
    if (d.rol === 'operario' && !d.cuadrilla.trim()) return toast('Un operario necesita una cuadrilla.', 'error');
    const emp = d.rol === 'empresa' ? (S.empresasPoda || []).find(e => e.id === d.empresaId) : null;
    if (d.rol === 'empresa' && !emp) return toast('Elegí la empresa privada.', 'error');
    ocupado(true);
    try {
      await db.crearUsuario({ usuario: d.usuario.trim().toLowerCase(), clave: d.clave, nombre: d.nombre.trim(), rol: /** @type {Rol} */ (d.rol),
        cuadrilla: d.rol === 'empresa' ? '' : d.cuadrilla.trim(), empresa: emp ? emp.nombre : '', empresaId: emp ? emp.id : '' });
      toast(`Usuario ${d.usuario} creado`, 'ok');
      supUsuarios();
    } catch (err) {
      toast(err.code === 'auth/email-already-in-use' ? 'Ese usuario ya existe.' : 'No se pudo crear: ' + err.message, 'error');
      ocupado(false);
    }
    return;
  }

  if (f.dataset.form === 'ajustes-rayos') {
    const val = n => /** @type {HTMLInputElement} */ (f.querySelector(`[name=${n}]`)).value;
    const a = ajustesRayos({ km: val('km'), min: val('min') });
    try { await db.guardarAjustesRayos(a, S.perfil); toast(`Guardado: rayos a menos de ${a.km} km en los últimos ${a.min} minutos`, 'ok'); } catch (err) { toast(err.message, 'error'); }
    return;
  }
  if (f.dataset.form === 'colores') {
    const colores = [0, 1, 2, 3, 4].map(i => d['c' + i]);
    try { await db.guardarColores(colores); toast('Colores guardados', 'ok'); } catch (err) { toast(err.message, 'error'); }
  }
});
