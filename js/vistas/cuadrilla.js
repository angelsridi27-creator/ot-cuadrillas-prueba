// Vistas de la cuadrilla (celular): mis OT, una OT, cierre.
import * as db from '../db.js';
import { agruparPorCategoria, jornadasDeOT, jornadaDeFecha, hoyISO, fechaAR, fondoPrioridad, avanceOT, categoriaOT, MAX_JORNADAS, estadoMarca, MOTIVOS_PROCESO, privadoDe, textoPiquete, resumenPrivados } from '../logica.js';
import { FIRMA } from '../config.js';
import { S, app, temaActual, contenidoBotonTema, esc, esSup, render, conservarScroll, pend, icono, avisoConexion, avisoInstalar } from '../nucleo.js';
import { enlaceVersion } from './novedades.js';
import { vistaCargando } from './acceso.js';
import { botonCampana } from './recordatorios.js';
import { navegar } from '../main.js';
import { mensajeHtml, iniciarMensaje } from './mensaje.js';

// ---------------- Vistas: cuadrilla ----------------

function encabezado({ titulo, sub = '', volver = '', extra = '' }) {
  return `
  <header class="barra">
    ${volver ? `<a class="btn-icono" href="${volver}" aria-label="Volver">${icono.volver}</a>` : ''}
    <div class="barra-titulo">${sub ? `<span class="barra-sub">${esc(sub)}</span>` : ''}<strong>${esc(titulo)}</strong></div>
    ${extra}
    <button class="btn-icono" data-accion="tema" aria-label="${temaActual() === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}">${contenidoBotonTema(true)}</button>
  </header>`;
}

function chipsJornadas(ot) {
  const js = jornadasDeOT(ot.marcas, S.config.colores);
  const cuenta = {};
  Object.values(ot.marcas || {}).forEach(m => { const j = m && jornadaDeFecha(js, m.fecha); if (j) cuenta[j.n] = (cuenta[j.n] || 0) + 1; });
  return js.map(j => `<span class="chip-j"><span class="cuadro" style="background:${esc(j.color)}"></span>${esc(j.texto)} · ${cuenta[j.n] || 0}</span>`).join('');
}

/** Aviso al supervisor si la poda privada de la OT tiene más de una empresa o más de un mes. */
function avisoPrivados(ot) {
  const r = resumenPrivados(ot);
  if (!r.conflicto) return '';
  return `<div class="aviso aviso-rojo" role="alert"><div><strong>Poda privada de más de una empresa o mes en esta OT</strong><span>Empresas: ${esc(r.empresas.join(', '))} · Meses: ${esc(r.meses.join(', '))}. En el PDF sale una sola leyenda con todos; revisalo.</span></div></div>`;
}

function barraAvance(ot) {
  const { total } = avanceOT(ot);
  const js = jornadasDeOT(ot.marcas, S.config.colores);
  const cuenta = {};
  Object.values(ot.marcas || {}).forEach(m => { const j = m && estadoMarca(m) === 'realizado' && jornadaDeFecha(js, m.fecha); if (j) cuenta[j.n] = (cuenta[j.n] || 0) + 1; });
  return `<div class="avance" aria-hidden="true">${js.map(j => `<span style="width:${total ? (cuenta[j.n] || 0) / total * 100 : 0}%;background:${esc(j.color)}"></span>`).join('')}</div>`;
}

function vistaMisOts() {
  const p = S.perfil;
  iniciarMensaje();
  /** @param {OT[]|null} ots */
  const pintar = (ots, cargando = false) => {
    const abiertas = (ots || []).filter(o => o.estado !== 'cerrada');
    render(`
    <div class="pantalla">
      <div class="firma-barra">${FIRMA}</div>
      ${encabezado({
        titulo: 'Mis órdenes de trabajo',
        sub: p.cuadrilla ? `${p.cuadrilla} · ${p.nombre || ''}` : (p.nombre || ''),
        extra: `${esSup() ? '<a class="btn-icono texto" href="#/sup/ots">Panel</a>' : ''}${botonCampana()}<button class="btn-icono" data-accion="salir" aria-label="Salir">${icono.salir}</button>`
      })}
      <div data-avisos>${avisoConexion()}${avisoInstalar()}</div>
      <main class="scroll contenido">
        <div data-mensaje>${mensajeHtml()}</div>
        ${cargando ? '<p class="nota">Cargando órdenes…</p>' : ''}
        ${!cargando && !abiertas.length ? '<div class="vacio"><strong>No tenés órdenes asignadas</strong><span>Cuando el supervisor emita una OT para tu cuadrilla, aparece acá.</span></div>' : ''}
        ${abiertas.map(ot => {
          const a = avanceOT(ot);
          return `
          <a class="tarjeta tarjeta-ot" href="#/ot/${esc(ot.id)}">
            <div class="fila-esp"><span class="mono verde">OT ${esc(ot.nro)}</span><span class="estado ${a.hechos || a.enProceso || a.privados ? 'estado-curso' : ''}">${a.hechos || a.enProceso || a.privados ? 'En curso' : 'Sin empezar'}</span></div>
            <strong class="tarjeta-titulo">${esc(ot.linea)}</strong>
            <span class="gris">${ot.codigoLinea ? `Línea ${esc(ot.codigoLinea)} · ` : ''}Emitida ${fechaAR(ot.fechaEmision)}</span>
            <div class="fila-esp chico"><span>${a.hechos} de ${a.total} realizados${a.enProceso ? ` · ${a.enProceso} en proceso` : ''}${a.privados ? ` · ${a.privados} poda privada` : ''}</span><span class="gris">${a.pct}%</span></div>
            ${a.prioPendientes ? `<span class="marca-prio">${icono.bandera}${a.prioPendientes} prioritario${a.prioPendientes > 1 ? 's' : ''} sin terminar</span>` : ''}
            ${barraAvance(ot)}
            <div class="chips">${chipsJornadas(ot)}</div>
          </a>`;
        }).join('')}
        <p class="pie-version">${enlaceVersion('#/novedades')}</p>
      </main>
    </div>`);
  };
  pintar([], true);
  if (!p.cuadrilla && !esSup()) return;
  let llego = false;
  const recibir = ots => { llego = true; pintar(ots); };
  const un = esSup()
    ? db.escucharTodasLasOts(recibir, errorDeCarga)
    : db.escucharOtsDeCuadrilla(p.cuadrilla, recibir, errorDeCarga);
  S.subs.push(un);
  const t = setTimeout(() => {
    if (llego) return;
    const m = app.querySelector('main');
    if (m) m.insertAdjacentHTML('beforeend', `<div class="aviso aviso-ambar"><div><strong>Está tardando más de lo normal</strong><span>Si no carga, tocá Reintentar.</span></div><button class="btn btn-chico" data-accion="reiniciar">Reintentar</button></div>`);
  }, 10000);
  S.subs.push(() => clearTimeout(t));
}

function errorDeCarga(err) {
  console.error(err);
  const m = app.querySelector('main') || app;
  m.insertAdjacentHTML('afterbegin', `<div class="aviso aviso-rojo"><div><strong>No se pudieron cargar los datos</strong><span>${esc(err && err.message || err)}</span></div><button class="btn btn-chico" data-accion="reiniciar">Reintentar</button></div>`);
}

function vistaOt(id) {
  vistaCargando('Abriendo la OT…');
  const un = db.escucharOt(id, (ot, meta) => {
    if (!ot) { render(`<div class="centro"><h1>OT no encontrada</h1><a class="btn" href="#/">Volver</a></div>`); return; }
    S.ot = ot; S.otMeta = meta;
    if (!meta.pendiente && !meta.desdeCache) pend.limpiar(id);
    conservarScroll(pintarOt);
  }, err => {
    render(`<div class="centro"><h1>No se pudo abrir la OT</h1><p>${esc(err.message)}</p><a class="btn" href="#/">Volver</a></div>`);
  });
  S.subs.push(un);
}

function datosHoy(ot) {
  const hoy = hoyISO();
  const js = jornadasDeOT(ot.marcas, S.config.colores, hoy);
  return { hoy, js, jHoy: jornadaDeFecha(js, hoy) };
}

function pintarOt() {
  const ot = S.ot;
  const { hoy, jHoy } = datosHoy(ot);
  const jsReales = jornadasDeOT(ot.marcas, S.config.colores);
  const colorDe = Object.fromEntries(jsReales.map(j => [j.fecha, j.color]));
  const marcas = ot.marcas || {};
  const prio = ot.prioritarios || {};
  const cerrada = ot.estado === 'cerrada';
  const hechosHoy = Object.values(marcas).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'realizado').length;
  const procesoHoy = Object.values(marcas).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'proceso').length;
  const pendientes = pend.leer(ot.id).length;
  const av = avanceOT(ot);
  const f = S.filtro;
  const pasa = it => {
    const e = estadoMarca(marcas[it.rid]);
    const priv = !!privadoDe(ot, it.rid) && e !== 'realizado';
    return f === 'todos' || (f === 'prio' && prio[it.rid] && !priv) || (f === 'pend' && e === 'pendiente' && !priv) ||
      (f === 'proceso' && e === 'proceso' && !priv) || (f === 'hechos' && (e === 'realizado' || priv));
  };
  const grupos = agruparPorCategoria(ot.items).map(g => ({
    ...g,
    // dentro de cada categoría, los prioritarios primero
    items: g.items.filter(pasa).sort((x, y) => (prio[y.rid] ? 1 : 0) - (prio[x.rid] ? 1 : 0))
  })).filter(g => g.items.length);

  const filtros = [['todos', 'Todos'], ['prio', `Prioritarios${av.prioPendientes ? ' · ' + av.prioPendientes : ''}`], ['pend', 'Pendientes'], ['proceso', 'En proceso'], ['hechos', 'Realizados']];
  render(`
  <div class="pantalla">
    ${encabezado({ titulo: ot.linea, sub: `OT ${ot.nro}${ot.codigoLinea ? ' · ' + ot.codigoLinea : ''}`, volver: esSup() ? '#/sup/ots' : '#/' })}
    <div class="jornada-hoy">
      ${cerrada
        ? '<div class="aviso aviso-gris"><div><strong>OT cerrada</strong><span>Solo se puede consultar.</span></div></div>'
        : jHoy && !jHoy.excedida
          ? `<span class="cuadro grande" style="background:${esc(jHoy.color)}"></span><div><strong>Período ${jHoy.n} · ${esc(jHoy.texto)}</strong><span class="gris">Lo que marques hoy se tacha en este color${jHoy.fechas.length > 1 ? ' (sigue el período de los días anteriores)' : ''}</span></div>`
          : `<div class="aviso aviso-rojo"><div><strong>La OT ya completó sus ${MAX_JORNADAS} períodos de trabajo</strong><span>No entran más fechas en el formulario. Pedile al supervisor una OT nueva.</span></div></div>`}
    </div>
    ${esSup() ? avisoPrivados(ot) : ''}
    ${av.prioPendientes && !cerrada ? `<button class="aviso aviso-prio" data-accion="filtro" data-valor="prio">${icono.bandera}<div><strong>${av.prioPendientes} trabajo${av.prioPendientes > 1 ? 's' : ''} prioritario${av.prioPendientes > 1 ? 's' : ''} sin terminar</strong><span>Hacelos primero. Tocá para verlos.</span></div></button>` : ''}
    <div data-avisos>${avisoConexion()}</div>
    <nav class="filtros" aria-label="Filtro">
      ${filtros.map(([k, t]) => `<button class="pill ${f === k ? 'activo' : ''}" data-accion="filtro" data-valor="${k}" aria-pressed="${f === k}">${t}</button>`).join('')}
    </nav>
    <main class="scroll contenido">
      ${grupos.length ? '' : '<p class="nota">No hay trabajos en este filtro.</p>'}
      ${grupos.map(g => `
        <section class="grupo">
          <h2>${esc(g.nombre)} · ${g.items.length}</h2>
          <div class="grilla">
            ${g.items.map(it => {
              const m = marcas[it.rid];
              /** @type {string} */
              let e = estadoMarca(m);
              const pv = e !== 'realizado' ? privadoDe(ot, it.rid) : null;
              if (pv) e = 'privado';
              const color = pv ? '#7A8580' : m ? colorDe[m.fecha] : '';
              const esPrio = !!prio[it.rid] && !pv;
              const textoEstado = e === 'realizado' ? 'realizado el ' + fechaAR(m.fecha) : e === 'proceso' ? 'en proceso desde el ' + fechaAR(m.fecha)
                : e === 'privado' ? `poda hecha por ${pv.empresa || 'una empresa privada'}, certificada el ${fechaAR(pv.fecha)}` : 'pendiente';
              return `<button class="celda ${esPrio ? 'celda-prio' : ''} ${e === 'proceso' ? 'celda-proceso' : ''} ${pv ? 'celda-privada' : ''}" style="--fp:${pv ? '#EEF1F0' : fondoPrioridad(it.prio)};--c:${esc(color || 'transparent')}" data-accion="abrir" data-rid="${esc(it.rid)}"
                aria-label="${esc(textoPiquete(it.pq))}, ${esc(it.txt)}, ${esPrio ? 'prioritario, ' : ''}${textoEstado}">
                ${esPrio ? `<span class="marca-prio">${icono.bandera}Prioritario</span>` : ''}
                <strong>${esc(textoPiquete(it.pq))}</strong><span>${esc(it.txt)}</span>
                ${e === 'proceso' ? '<span class="marca-proceso">En proceso</span>' : ''}
                ${pv ? `<span class="marca-privada">Poda privada${pv.empresa ? ' · ' + esc(pv.empresa) : ''}</span>` : ''}
                ${e === 'realizado' || pv ? '<i class="tachado" aria-hidden="true"></i>' : ''}
                ${e === 'proceso' ? '<i class="tachado-medio" aria-hidden="true"></i>' : ''}
              </button>`;
            }).join('')}
          </div>
        </section>`).join('')}
    </main>
    <footer class="pie">
      <div class="pie-texto"><strong>${hechosHoy} realizado${hechosHoy === 1 ? '' : 's'} hoy${procesoHoy ? ` · ${procesoHoy} en proceso` : ''}</strong>
        <span class="${pendientes ? 'ambar' : 'verde'}">${pendientes ? `${pendientes} sin enviar · se envían al volver la señal` : (S.otMeta && S.otMeta.desdeCache && !navigator.onLine ? 'Sin señal · nada pendiente' : 'Todo enviado')}</span></div>
      <a class="btn btn-primario" href="#/ot/${esc(ot.id)}/cierre">Cerrar jornada</a>
    </footer>
    ${S.seleccion ? hojaDetalle(ot, S.seleccion, { hoy, jHoy, cerrada }) : ''}
  </div>`);
}

function hojaDetalle(ot, rid, { hoy, jHoy, cerrada }) {
  const it = (ot.items || []).find(x => x.rid === rid);
  if (!it) return '';
  const m = (ot.marcas || {})[rid];
  const e = estadoMarca(m);
  const pv = e !== 'realizado' ? privadoDe(ot, rid) : null;
  const esPrio = !!(ot.prioritarios || {})[rid] && !pv;
  const hayJornada = jHoy && !jHoy.excedida;
  const puedeRealizar = !cerrada && hayJornada && e !== 'realizado' && !pv;
  const puedeProceso = !cerrada && hayJornada && e === 'pendiente' && !pv;
  const puedeDeshacer = !cerrada && m && (m.fecha === hoy || esSup());
  const coord = String(it.coord || '').replace(/\s/g, '');

  if (S.modoProceso && puedeProceso) {
    return `
    <div class="velo" data-accion="cerrar-hoja">
      <div class="hoja" role="dialog" aria-modal="true" aria-label="Marcar en proceso" data-accion="nada">
        <div><span class="etiqueta">Marcar en proceso</span><strong class="hoja-pq">${esc(textoPiquete(it.pq))}</strong></div>
        <p class="gris">¿Por qué no se pudo terminar?</p>
        <div class="chips-motivo">${MOTIVOS_PROCESO.map(mo => `<button class="pill" data-accion="motivo" data-valor="${esc(mo)}">${esc(mo)}</button>`).join('')}</div>
        <label>Motivo<textarea rows="2" data-motivo placeholder="Ej.: falta grúa alta para la copa del álamo">${esc(S.motivo || '')}</textarea></label>
        <button class="btn btn-proceso btn-grande" data-accion="confirmar-proceso" data-rid="${esc(rid)}">Guardar como en proceso</button>
        <button class="btn btn-secundario" data-accion="cancelar-proceso">Volver</button>
      </div>
    </div>`;
  }

  return `
  <div class="velo" data-accion="cerrar-hoja">
    <div class="hoja" role="dialog" aria-modal="true" aria-label="Detalle del trabajo" data-accion="nada">
      <div class="fila-esp arriba">
        <div><span class="etiqueta">${esc(it.fila || categoriaOT(it.categoria))} · piquete</span><strong class="hoja-pq">${esc(textoPiquete(it.pq))}</strong></div>
        <span class="prio" style="background:${fondoPrioridad(it.prio)}">${esc(it.prio && it.prio !== 'N/A' ? it.prio : 'Sin color')}</span>
      </div>
      ${esPrio ? `<p class="marca-prio grande">${icono.bandera}Trabajo prioritario</p>` : ''}
      <p class="hoja-texto">${esc(it.txt)}</p>
      ${pv ? `<div class="aviso aviso-privado"><div><strong>Poda hecha por ${esc(pv.empresa || 'una empresa privada')}</strong><span>Certificada por EPEC el ${fechaAR(pv.fecha)}${pv.porNombre ? ' (' + esc(pv.porNombre) + ')' : ''}${pv.vano ? ' · vano ' + esc(pv.vano) : ''}. No hace falta que la cuadrilla la haga.</span></div></div>` : ''}
      ${e === 'proceso' ? `<div class="aviso aviso-proceso"><div><strong>En proceso desde el ${fechaAR(m.fecha)}</strong><span>${esc(m.motivo || '')}${m.nombre ? ' · ' + esc(m.nombre) : ''}</span></div></div>` : ''}
      ${e === 'realizado' ? `<p class="${m.fecha === hoy ? 'verde' : 'gris'} negrita">Realizado el ${fechaAR(m.fecha)}${m.nombre ? ' · ' + esc(m.nombre) : ''}</p>${m.proceso ? `<p class="gris chico">Estuvo en proceso el ${fechaAR(m.proceso.fecha)}: ${esc(m.proceso.motivo || '')}</p>` : ''}` : ''}
      ${puedeRealizar ? `<button class="btn btn-primario btn-grande" data-accion="marcar" data-rid="${esc(rid)}"><span class="cuadro" style="background:${esc(jHoy.color)}"></span>${e === 'proceso' ? 'Terminado hoy' : 'Marcar realizado hoy'}</button>` : ''}
      ${puedeProceso ? `<button class="btn btn-proceso btn-grande" data-accion="proceso" data-rid="${esc(rid)}">Quedó en proceso (a medias)</button>` : ''}
      ${puedeDeshacer ? `<button class="btn btn-peligro btn-grande" data-accion="desmarcar" data-rid="${esc(rid)}">${m.fecha === hoy ? 'Deshacer' : 'Quitar marca (supervisor)'}</button>` : ''}
      ${m && !puedeDeshacer && !cerrada && e === 'realizado' ? '<p class="gris">Es de una jornada anterior. Solo el supervisor puede corregirlo.</p>' : ''}
      ${esSup() && !cerrada && !pv ? `<button class="btn btn-secundario" data-accion="prioritario" data-rid="${esc(rid)}" data-valor="${esPrio ? '0' : '1'}">${icono.bandera}${esPrio ? 'Quitar prioridad' : 'Marcar como prioritario'}</button>` : ''}
      ${coord ? `<a class="btn btn-secundario" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coord)}" target="_blank" rel="noopener">Ver ubicación del piquete</a>` : ''}
      <button class="btn btn-secundario" data-accion="cerrar-hoja">Cerrar</button>
    </div>
  </div>`;
}

function vistaCierre(id) {
  vistaCargando();
  const un = db.escucharOt(id, (ot, meta) => {
    if (!ot) return navegar('#/');
    S.ot = ot; S.otMeta = meta;
    if (!meta.pendiente && !meta.desdeCache) pend.limpiar(id);
    if (app.querySelector('[data-vista="cierre"]')) actualizarCierre();
    else pintarCierre();
  }, err => errorDeCarga(err));
  S.subs.push(un);
}

function zonaListaCierre(ot, hoy) {
  const marcas = ot.marcas || {};
  const deHoy = (ot.items || []).filter(it => marcas[it.rid] && marcas[it.rid].fecha === hoy);
  return `<ul class="lista">${deHoy.map(it => {
    const m = marcas[it.rid];
    return estadoMarca(m) === 'proceso'
      ? `<li class="li-proceso"><strong>${esc(textoPiquete(it.pq))}</strong><span><b>En proceso:</b> ${esc(m.motivo || '')}</span></li>`
      : `<li><strong>${esc(textoPiquete(it.pq))}</strong><span class="gris">${esc(it.txt)}</span></li>`;
  }).join('') || '<li class="gris">Todavía no marcaste trabajos hoy.</li>'}</ul>`;
}

function zonaEnvioCierre(ot) {
  const pendientes = pend.leer(ot.id).length;
  return pendientes
    ? `<div class="aviso aviso-ambar" role="status">${icono.sinSenal}<div><strong>${pendientes} cambio${pendientes > 1 ? 's' : ''} todavía sin enviar</strong><span>Están guardados en el teléfono. Mantené la app abierta en un lugar con señal y se envían solos.</span></div></div>`
    : `<div class="aviso aviso-verde" role="status">${icono.ok}<div><strong>Todo enviado</strong><span>La OT está actualizada para el supervisor.</span></div></div>`;
}

function actualizarCierre() {
  const ot = S.ot; const hoy = hoyISO();
  const l = app.querySelector('[data-zona="lista"]'); if (l) l.innerHTML = zonaListaCierre(ot, hoy);
  const e = app.querySelector('[data-zona="envio"]'); if (e) e.innerHTML = zonaEnvioCierre(ot);
}

function pintarCierre() {
  const ot = S.ot;
  const { hoy, jHoy } = datosHoy(ot);
  const nHoy = Object.values(ot.marcas || {}).filter(m => m && m.fecha === hoy && estadoMarca(m) === 'realizado').length;
  render(`
  <div class="pantalla" data-vista="cierre">
    ${encabezado({ titulo: 'Cierre de jornada', sub: `OT ${ot.nro}`, volver: `#/ot/${esc(ot.id)}` })}
    <main class="scroll contenido">
      <section class="tarjeta">
        <div class="fila"><span class="cuadro grande" style="background:${esc(jHoy ? jHoy.color : '#999')}"></span>
          <div><strong class="tarjeta-titulo">Jornada del ${fechaAR(hoy)} · período ${jHoy ? jHoy.n : '-'}</strong><span class="gris">${nHoy} trabajo${nHoy === 1 ? '' : 's'} realizado${nHoy === 1 ? '' : 's'} hoy</span></div></div>
        <div data-zona="lista">${zonaListaCierre(ot, hoy)}</div>
        <label>Observaciones de la jornada (opcional)
          <textarea name="obs" rows="3" data-escribir="obs" placeholder="Ej.: 220RT-224 sin acceso por camino anegado">${esc((ot.obsJornadas || {})[hoy] || '')}</textarea>
        </label>
        <span class="nota" data-zona="obs-estado"></span>
      </section>
      <div data-zona="envio">${zonaEnvioCierre(ot)}</div>
      ${esSup() ? `<button class="btn btn-secundario btn-grande" data-accion="pdf" data-id="${esc(ot.id)}">Descargar PDF de la OT</button>` : ''}
      <a class="btn btn-primario btn-grande" href="#/">Terminar</a>
    </main>
  </div>`);
}

export { encabezado, chipsJornadas, barraAvance, pintarOt, zonaEnvioCierre, vistaMisOts, vistaOt, vistaCierre };
