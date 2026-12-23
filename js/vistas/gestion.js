// Gestión del supervisor: poda peligrosa, OT, emitir, usuarios, planillas, opciones y colores.
import * as db from '../db.js';
import { fechaAR, fondoPrioridad, avanceOT, categoriaOT, textoInicialOT, compararPiquetes, CATEGORIAS_OT, COLORES_DEFECTO, textoPiquete, excluidoDeOT, codigoDeLinea, textoRelevamiento, resumenPrivados, PODA_PELIGROSA, podaPeligrosaDe, PERMISOS_PANEL, PERMISOS_OPT_IN, PERMISOS_SOLO_ADMIN } from '../logica.js';
import { URL_APP_PODA, URL_APP_PERFILADO, CORREO_ADMIN } from '../config.js';
import { S, esc, esDueno, puede } from '../nucleo.js';
import { AJUSTES, ajustesRayos } from '../rayos.js';
import { chipsJornadas, barraAvance } from './cuadrilla.js';

// Poda peligrosa de todas las zonas, leída de la app de poda (solo lectura)
function supPeligrosa() {
  const pintar = tramos => {
    const lista = podaPeligrosaDe(tramos);
    const n = lista.reduce((a, x) => a + x.vanos.length, 0);
    const porEstado = PODA_PELIGROSA.map(e => ({ ...e, n: lista.reduce((a, x) => a + x.vanos.filter(v => v.estado === e.id).length, 0) }));
    const zonas = [...new Set(lista.map(x => x.t.zona || 'Sin zona'))];
    panelMain(`
      <div class="panel-cab"><div><h1>Poda peligrosa${n ? ' · ' + n + ' vano' + (n === 1 ? '' : 's') : ''}</h1>
        <p class="gris">Vanos en poda cerca, muy cerca y en altura de todas las zonas, según la app de poda.${puede('appPoda') ? ' Tocá un tramo para verlo en la app de poda.' : ''}</p></div></div>
      ${n ? `<div class="kpis-portal">${kpiFijo('Vanos en total', n, '#0F1A16', zonas.length + ' zona' + (zonas.length === 1 ? '' : 's'))}${porEstado.map(e => kpiFijo(e.corto, e.n, e.color)).join('')}</div>`
        : '<div class="vacio"><strong>No hay poda peligrosa</strong><span>Ningún vano de poda está en cerca, muy cerca o en altura.</span></div>'}
      ${zonas.map(z => {
        const deZona = lista.filter(x => (x.t.zona || 'Sin zona') === z);
        return `
        <section class="pel-zona">
          <h2>${esc(z)} · ${deZona.reduce((a, x) => a + x.vanos.length, 0)} vano${deZona.reduce((a, x) => a + x.vanos.length, 0) === 1 ? '' : 's'}</h2>
          <div class="pel-grilla">
          ${deZona.map(({ t, vanos }) => `
            ${puede('appPoda')
              ? `<a class="tarjeta pel-tramo" href="${URL_APP_PODA}#/t/${encodeURIComponent(t.id)}/peligrosa" target="_blank" rel="noopener">`
              : '<div class="tarjeta pel-tramo pel-sin-link">'}
              <div class="fila-esp"><strong>Tramo ${esc(t.tramoTxt || t.tramo)}</strong><span class="chico gris">${vanos.length} vano${vanos.length === 1 ? '' : 's'}${puede('appPoda') ? ' ↗' : ''}</span></div>
              <span class="chico">${esc(t.linea)}</span>
              <span class="pel-vanos">${vanos.map(v => {
                const e = PODA_PELIGROSA.find(x => x.id === v.estado);
                return `<span class="pel-chip" style="--c:${e.color}"><b>${esc(v.v)}</b> ${esc(e.corto)}${v.fecha ? ' · ' + fechaAR(v.fecha).slice(0, 5) : ''}${v.empresa ? ' · ' + esc(v.empresa) : ''}</span>`;
              }).join('')}</span>
            ${puede('appPoda') ? '</a>' : '</div>'}`).join('')}
          </div>
        </section>`;
      }).join('')}`);
  };
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPodaTramos(pintar, err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

/** Tarjeta con un número (sin filtro), del diseño nuevo. */
const kpiFijo = (nombre, valor, color, detalle = '') => `<div class="kpi-portal kpi-fijo kpi-color" style="--c:${color}"><span>${esc(nombre)}</span><strong>${valor}</strong>${detalle ? `<small>${esc(detalle)}</small>` : ''}</div>`;

const panelMain = html => { const m = document.getElementById('panel-main'); if (m) m.innerHTML = html; };

function supOts() {
  const un = db.escucharTodasLasOts(ots => {
    const abiertas = ots.filter(o => o.estado !== 'cerrada');
    const cerradas = ots.filter(o => o.estado === 'cerrada');
    const fila = ot => {
      const a = avanceOT(ot);
      return `<tr>
        <td class="mono negrita">${esc(ot.nro)}${resumenPrivados(ot).conflicto ? '<br><span class="etiqueta-proceso" title="Poda privada de más de una empresa o mes">⚠ Poda privada</span>' : ''}</td>
        <td>${esc(ot.linea)}</td>
        <td>${esc(ot.cuadrilla)}</td>
        <td>${fechaAR(ot.fechaEmision)}</td>
        <td><div class="fila-chica">${a.hechos}/${a.total} ${barraAvance(ot)}</div><div class="chips">${chipsJornadas(ot)}</div></td>
        <td class="acciones">
          <a class="btn btn-chico" href="#/ot/${esc(ot.id)}">Abrir</a>
          <button class="btn btn-chico" data-accion="pdf" data-id="${esc(ot.id)}">PDF</button>
          ${ot.estado === 'cerrada'
            ? `<button class="btn btn-chico" data-accion="estado-ot" data-id="${esc(ot.id)}" data-valor="abierta">Reabrir</button>`
            : `<button class="btn btn-chico" data-accion="estado-ot" data-id="${esc(ot.id)}" data-valor="cerrada">Cerrar</button>`}
        </td></tr>`;
    };
    const tabla = (lista) => `<div class="tabla-caja"><table class="tabla">
      <thead><tr><th>Nro.</th><th>Línea</th><th>Cuadrilla</th><th>Emitida</th><th>Avance</th><th><span class="sr">Acciones</span></th></tr></thead>
      <tbody>${lista.map(fila).join('')}</tbody></table></div>`;
    S.listaOts = ots;
    const av = abiertas.map(avanceOT);
    const tot = av.reduce((a, x) => ({ t: a.t + x.total, h: a.h + x.hechos + x.privados, p: a.p + x.prioPendientes, e: a.e + x.enProceso }), { t: 0, h: 0, p: 0, e: 0 });
    panelMain(`
      <div class="panel-cab"><div><h1>Órdenes de trabajo</h1><p class="gris">Las OT emitidas a las cuadrillas y lo que van tachando.</p></div><a class="btn btn-primario" href="#/sup/emitir">Emitir OT</a></div>
      <div class="kpis-portal">
        ${kpiFijo('OT abiertas', abiertas.length, '#0B5D44')}
        ${kpiFijo('Avance de las abiertas', (tot.t ? Math.round(tot.h / tot.t * 100) : 0) + '%', '#1F5FA8', `${tot.h} de ${tot.t} reclamos`)}
        ${kpiFijo('En proceso', tot.e, '#8A5300')}
        ${kpiFijo('Prioritarios pendientes', tot.p, tot.p ? '#B3261E' : '#53625C')}
        ${kpiFijo('OT cerradas', cerradas.length, '#53625C')}
      </div>
      <h2>Abiertas (${abiertas.length})</h2>
      ${abiertas.length ? tabla(abiertas) : '<p class="nota">No hay OT abiertas.</p>'}
      <h2>Cerradas (${cerradas.length})</h2>
      ${cerradas.length ? tabla(cerradas) : '<p class="nota">Todavía no hay OT cerradas.</p>'}`);
  }, err => panelMain(`<p class="error">No se pudieron leer las OT: ${esc(err.message)}</p>`));
  S.subs.push(un);
}

async function supEmitir(recargar = false) {
  if (!S.reclamos || recargar) {
    panelMain('<p class="nota">Leyendo reclamos pendientes…</p>');
    try {
      const todos = await db.reclamosPendientes();
      S.reclamos = todos.filter(r => !excluidoDeOT(r));
      S.excluidos = todos.length - S.reclamos.length;
    } catch (e) {
      panelMain(`<p class="error">No se pudieron leer los reclamos: ${esc(e.message)}</p>`);
      return;
    }
  }
  if (!S.usuarios) { try { S.usuarios = await db.listarUsuarios(); } catch (_) { S.usuarios = []; } }
  pintarEmitir();
}

function pintarEmitir() {
  const porLinea = {};
  for (const r of S.reclamos) (porLinea[r.linea] = porLinea[r.linea] || []).push(r);
  const lineas = Object.keys(porLinea).sort((a, b) => a.localeCompare(b, 'es'));
  if (!S.lineaElegida || !porLinea[S.lineaElegida]) S.lineaElegida = lineas[0] || '';
  const orden = Object.fromEntries(CATEGORIAS_OT.map((c, i) => [c, i]));
  const lista = (porLinea[S.lineaElegida] || []).slice().sort((a, b) =>
    (orden[categoriaOT(a.categoria)] - orden[categoriaOT(b.categoria)]) || compararPiquetes(a.piquete, b.piquete));
  if (!S.elegidos || S.elegidosLinea !== S.lineaElegida) {
    S.elegidos = new Set(lista.filter(r => !r.otNro).map(r => r.id));
    S.prioritarios = new Set();
    S.elegidosLinea = S.lineaElegida;
  }
  const cuadrillas = [...new Set((S.usuarios || []).map(u => u.cuadrilla).filter(Boolean))];
  const { nro, secuencia } = db.proximoNroOT(S.config.ultimaSecuencia);
  S.secuenciaSugerida = secuencia;
  const relevo = textoRelevamiento(lista.filter(r => S.elegidos.has(r.id)));

  panelMain(`
    <div class="panel-cab"><div><h1>Emitir orden de trabajo</h1><p class="gris">Elegí la línea, revisá los reclamos pendientes y ajustá el texto que va a la OT.</p></div>
      <button class="btn" data-accion="recargar-reclamos">Actualizar reclamos</button></div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        <label>Línea
          <select data-cambio="linea">${lineas.map(l => `<option ${l === S.lineaElegida ? 'selected' : ''} value="${esc(l)}">${esc(l)} (${porLinea[l].length})</option>`).join('')}</select>
        </label>
        ${lista.length ? `
        <div class="tabla-caja"><table class="tabla">
          <thead><tr><th><input type="checkbox" data-cambio="todos" aria-label="Incluir todos" ${lista.every(r => S.elegidos.has(r.id)) ? 'checked' : ''}></th><th>Piquete</th><th>Categoría</th><th>Prioridad</th><th title="La cuadrilla lo ve destacado para hacerlo primero">Prioritario</th><th>Observación del relevamiento</th><th>Texto en la OT</th></tr></thead>
          <tbody>${lista.map(r => `<tr>
            <td><input type="checkbox" data-cambio="elegir" data-rid="${esc(r.id)}" aria-label="Incluir ${esc(textoPiquete(r.piquete))}" ${S.elegidos.has(r.id) ? 'checked' : ''}></td>
            <td class="mono negrita">${esc(textoPiquete(r.piquete))}${r.otNro ? `<br><span class="etiqueta-ot">En OT ${esc(r.otNro)}</span>` : ''}${r.estado === 'En proceso' ? `<br><span class="etiqueta-proceso">En proceso</span>` : ''}</td>
            <td>${esc(r.categoria)}</td>
            <td><span class="prio" style="background:${fondoPrioridad(r.prioridad)}">${esc(r.prioridad || '-')}</span></td>
            <td class="centrado"><input type="checkbox" class="check-prio" data-cambio="prio" data-rid="${esc(r.id)}" aria-label="Prioritario ${esc(textoPiquete(r.piquete))}" ${S.prioritarios.has(r.id) ? 'checked' : ''}></td>
            <td class="gris">${esc(r.observacion)}<br><span class="chico">${esc(r.fecha)} · ${esc(r.responsable)}</span></td>
            <td><input class="texto-ot" data-cambio="texto" data-rid="${esc(r.id)}" value="${esc(r.textoOT || textoInicialOT(r.categoria, r.observacion))}" aria-label="Texto en la OT para ${esc(textoPiquete(r.piquete))}"></td>
          </tr>`).join('')}</tbody></table></div>
        <p class="nota">El texto editado se guarda solo. La observación original del relevamiento no se modifica.</p>
        ${S.excluidos ? `<p class="nota">No se muestran ${S.excluidos} reclamos (de todas las líneas) cuya observación es solo una ubicación o "Sin observaciones": no son trabajos para la OT.</p>` : ''}`
        : '<p class="nota">No hay reclamos pendientes.</p>'}
      </section>
      <form class="tarjeta lateral" data-form="emitir">
        <h2>Nueva OT</h2>
        <p class="fila-esp"><span class="gris">Trabajos incluidos</span><strong data-elegidos>${S.elegidos.size}</strong></p>
        <p class="fila-esp"><span class="gris">Prioritarios</span><strong data-prioritarios>${S.prioritarios.size}</strong></p>
        <label>Número de OT<input name="nro" required value="${esc(nro)}" class="mono"></label>
        <label>Código de línea<input name="codigo" value="${esc(codigoDeLinea(S.config, S.lineaElegida))}" placeholder="ej.: 66FP17" class="mono"></label>
        <label>Cuadrilla <span class="gris chico">(a quién se asigna; no se imprime en la OT)</span><input name="cuadrilla" required list="lista-cuadrillas" placeholder="ej.: RAT TcT/TsT"></label>
        <datalist id="lista-cuadrillas">${cuadrillas.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <label>Encargado 1<input name="enc1"></label>
        <label>Encargado 2<input name="enc2"></label>
        <label>Relevador (fecha del relevamiento)<input name="relevo" value="${esc(relevo)}" placeholder="ej.: Juarez P. (20/10/2026)"></label>
        <label>Observación / pendientes<textarea name="obs" rows="2"></textarea></label>
        <button class="btn btn-primario btn-grande" type="submit">Emitir y enviar a la cuadrilla</button>
      </form>
    </div>`);
}

async function supUsuarios() {
  try { S.usuarios = await db.listarUsuarios(); } catch (e) { panelMain(`<p class="error">${esc(e.message)}</p>`); return; }
  S.empresasPoda = await db.empresasPoda();
  const cuadrillas = [...new Set(S.usuarios.map(u => u.cuadrilla).filter(Boolean))];
  const verPerf = puede('appPerfilado');
  panelMain(`
    <div class="panel-cab"><div><h1>Usuarios</h1><p class="gris">Quién puede entrar al portal y a la app de cuadrillas, con qué rol y en qué cuadrilla.</p></div></div>
    <div class="kpis-portal">
      ${kpiFijo('Supervisores', S.usuarios.filter(u => u.rol === 'supervisor' && u.activo !== false).length, '#0B5D44')}
      ${kpiFijo('Operarios', S.usuarios.filter(u => !['supervisor', 'inspector', 'empresa'].includes(u.rol) && u.activo !== false).length, '#1F5FA8', cuadrillas.length + ' cuadrilla' + (cuadrillas.length === 1 ? '' : 's'))}
      ${kpiFijo('Inspectores de poda', S.usuarios.filter(u => u.rol === 'inspector' && u.activo !== false).length, '#8A5300')}
      ${kpiFijo('Empresas privadas', S.usuarios.filter(u => u.rol === 'empresa' && u.activo !== false).length, '#6A1B9A', 'solo consulta en la app de poda')}
      ${!verPerf ? '' : kpiFijo('App de perfilado', S.usuarios.filter(u => u.perfilado === true && u.rol !== 'empresa' && u.activo !== false).length, '#1D4ED8', 'habilitados')}
      ${kpiFijo('Desactivados', S.usuarios.filter(u => u.activo === false).length, '#53625C')}
    </div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        ${S.usuarios.length ? `<div class="tabla-caja"><table class="tabla">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Cuadrilla</th>${verPerf ? '<th title="Puede entrar a la app de perfilado de aisladores con este usuario y contraseña">Perfilado</th>' : ''}<th>Acciones</th></tr></thead>
          <tbody>${S.usuarios.map(u => {
            const admin = esCuentaAdmin(u), yo = u.id === S.user.uid;
            return `<tr class="${u.activo === false ? 'fila-inactiva' : ''}">
            <td class="negrita">${esc(u.nombre)}${u.activo === false ? ' <span class="chico gris">(desactivado)</span>' : ''}${u.rol === 'supervisor' && !admin && permisosLimitados(u) ? ' <span class="etiqueta-limitado">Acceso limitado</span>' : ''}</td><td class="mono">${esc(u.usuario)}</td>
            <td>${u.rol === 'supervisor' ? 'Supervisor' : u.rol === 'inspector' ? 'Inspector de poda' : u.rol === 'empresa' ? 'Empresa privada' : 'Operario'}</td><td>${esc(u.rol === 'empresa' ? u.empresa : u.cuadrilla)}</td>
            ${verPerf ? `<td>${celdaPerfilado(u, admin)}</td>` : ''}
            <td><div class="acciones-usr">${admin ? '<span class="chico gris">Administrador</span>' : `
              <button class="btn btn-chico" data-accion="activo" data-uid="${esc(u.id)}" data-valor="${u.activo === false ? '1' : '0'}">${u.activo === false ? 'Reactivar' : 'Desactivar'}</button>
              <button class="btn btn-chico" data-accion="usr-clave" data-uid="${esc(u.id)}">Contraseña</button>
              ${esDueno() && u.rol === 'supervisor' ? `<button class="btn btn-chico" data-accion="usr-permisos" data-uid="${esc(u.id)}">Permisos</button>` : ''}
              ${yo ? '' : `<button class="btn btn-chico btn-peligro" data-accion="usr-eliminar" data-uid="${esc(u.id)}">Eliminar</button>`}`}
            </div></td>
          </tr>`; }).join('')}</tbody></table></div>` : '<p class="nota">Todavía no hay usuarios. Creá el primero con el formulario.</p>'}
      </section>
      ${S.usrClave ? hojaClave(S.usuarios.find(u => u.id === S.usrClave)) : ''}
      ${S.usrPermisos && esDueno() ? hojaPermisos(S.usuarios.find(u => u.id === S.usrPermisos)) : ''}
      <form class="tarjeta lateral" data-form="usuario">
        <h2>Nuevo usuario</h2>
        <label>Nombre y apellido<input name="nombre" required placeholder="ej.: Gustavo Rojo"></label>
        <label>Usuario (para ingresar)<input name="usuario" required autocapitalize="none" spellcheck="false" placeholder="ej.: rojo.g" pattern="[a-z0-9._\\-]+"></label>
        <label>Contraseña (mínimo 6 caracteres)<input name="clave" required minlength="6"></label>
        <label>Rol<select name="rol"><option value="operario">Operario</option><option value="supervisor">Supervisor</option><option value="inspector">Inspector de poda</option><option value="empresa">Empresa privada (solo consulta)</option></select></label>
        <label>Cuadrilla<input name="cuadrilla" list="lista-cuadrillas2" placeholder="ej.: RAT TcT/TsT"></label>
        <label>Empresa privada <span class="chico gris">(solo para el rol Empresa privada)</span><select name="empresaId"><option value="">—</option>${(S.empresasPoda || []).map(e => `<option value="${esc(e.id)}">${esc(e.nombre)} · ${e.vanos} vanos</option>`).join('')}</select></label>
        ${(S.empresasPoda || []).length ? '' : '<p class="nota">Todavía no hay empresas con vanos: aparecen después de la próxima sincronización de APP_Poda.</p>'}
        <datalist id="lista-cuadrillas2">${cuadrillas.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <button class="btn btn-primario btn-grande" type="submit">Crear usuario</button>
        <p class="nota">Una empresa privada entra a la app de poda y ve solo sus vanos (estado, fecha y avance), sin poder cambiar nada. Se crea un usuario por empresa.</p>
        <p class="nota">El operario ingresa con el usuario y la contraseña. Anotáselos: la contraseña no se puede volver a ver (si se la olvida, le ponés una nueva con "Contraseña").</p>
        ${!verPerf ? '' : `<p class="nota">La <a href="${URL_APP_PERFILADO}" target="_blank" rel="noopener">app de perfilado</a> usa el mismo usuario y contraseña. Para que alguien la use, tocá "No" en la columna Perfilado (pasa a "Habilitado"); se aplica en minutos.</p>`}
      </form>
    </div>`);
}

const esCuentaAdmin = u => String(u.usuario || '').toLowerCase() === CORREO_ADMIN ||
  (u.id === S.user.uid && String(S.user.email || '').toLowerCase() === CORREO_ADMIN);

/** Columna "Perfilado": habilita o saca el acceso a la app de perfilado (mismo usuario y contraseña). */
function celdaPerfilado(u, admin) {
  if (admin) return '<span class="chico gris">Siempre</span>';
  if (u.rol === 'empresa') return '<span class="chico gris">—</span>';
  const si = u.perfilado === true;
  return `<button class="btn btn-chico ${si ? 'btn-primario' : ''}" data-accion="usr-perfilado" data-uid="${esc(u.id)}" data-valor="${si ? '0' : '1'}" aria-pressed="${si}" title="${si ? 'Tocá para sacarle el acceso' : 'Tocá para habilitarle la app de perfilado'}">${si ? 'Habilitado' : 'No'}</button>`;
}

const permisosLimitados = u => !!(u.permisos && ((u.permisos.ocultos || []).length || (u.permisos.planillasOcultas || []).length || (u.permisos.habilitados || []).length));

/** Permisos de un supervisor: qué partes del panel y qué planillas ve (solo la cuenta de administrador). */
function hojaPermisos(u) {
  if (!u) return '';
  const ocultos = (u.permisos && u.permisos.ocultos) || [];
  const plOcultas = (u.permisos && u.permisos.planillasOcultas) || [];
  const habilitados = (u.permisos && u.permisos.habilitados) || [];
  const casilla = (nombre, valor, texto, marcado) =>
    `<label class="casilla"><input type="checkbox" name="${nombre}" value="${esc(valor)}" ${marcado ? 'checked' : ''}><span>${texto}</span></label>`;
  const planillas = S.config.planillas || [];
  return `
  <div class="velo velo-fijo" data-accion="usr-permisos-cerrar">
    <form class="hoja hoja-permisos" role="dialog" aria-modal="true" aria-label="Permisos" data-form="usr-permisos" data-accion="nada">
      <div><span class="etiqueta">Permisos del panel</span><strong class="hoja-pq">${esc(u.nombre)}</strong><span class="chico gris">Tildado = lo ve. Lo que destildes desaparece de su menú.</span></div>
      <div class="grupos-permisos">
        ${PERMISOS_PANEL.map(g => `
          <fieldset><legend>${g.grupo}</legend>
            ${g.items.map(([k, t]) => PERMISOS_SOLO_ADMIN.includes(k)
              ? `<label class="casilla"><input type="checkbox" disabled><span>${esc(t)} <span class="chico gris">(por ahora solo el administrador)</span></span></label>`
              : casilla('ver', k, esc(t), PERMISOS_OPT_IN.includes(k) ? habilitados.includes(k) : !ocultos.includes(k))).join('')}
            ${g.grupo === 'Planillas' ? (planillas.length
              ? planillas.map(p => casilla('planilla', p.id || p.url, `${esc(p.nombre)} <span class="chico gris">(link)</span>`, !plOcultas.includes(p.id) && !plOcultas.includes(p.url))).join('')
              : '<span class="chico gris">Todavía no hay planillas cargadas.</span>') : ''}
          </fieldset>`).join('')}
      </div>
      <div class="fila-esp"><button class="enlace" type="button" data-accion="perm-todo">Marcar todo</button><button class="enlace" type="button" data-accion="perm-nada">Desmarcar todo</button></div>
      <p class="nota">Se aplica al instante, aunque esté usando la app. Las planillas igual dependen de los permisos de Google Drive.</p>
      <button class="btn btn-primario btn-grande" type="submit">Guardar permisos</button>
      <button class="btn btn-secundario" type="button" data-accion="usr-permisos-cerrar">Cancelar</button>
    </form>
  </div>`;
}

function hojaClave(u) {
  if (!u) return '';
  return `
  <div class="velo velo-fijo" data-accion="usr-clave-cerrar">
    <form class="hoja" role="dialog" aria-modal="true" aria-label="Cambiar contraseña" data-form="usr-clave" data-accion="nada">
      <div><span class="etiqueta">Cambiar contraseña</span><strong class="hoja-pq">${esc(u.nombre)}</strong><span class="chico gris mono">${esc(u.usuario)}</span></div>
      <label>Contraseña nueva (mínimo 6 caracteres)<input name="clave" required minlength="6" autocomplete="new-password" spellcheck="false"></label>
      <p class="nota">Pasásela a ${esc(u.nombre)}. Si tenía la app abierta en otro equipo, va a tener que ingresar de nuevo con la contraseña nueva.</p>
      <button class="btn btn-primario btn-grande" type="submit">Guardar contraseña</button>
      <button class="btn btn-secundario" type="button" data-accion="usr-clave-cerrar">Cancelar</button>
    </form>
  </div>`;
}

// Links a planillas: se ven en el menú "Planillas" del panel
function supPlanillas() {
  const lista = S.config.planillas || [];
  const ed = S.planillaEdit; // índice que se está editando (o null)
  const actual = ed != null ? lista[ed] : null;
  panelMain(`
    <div class="panel-cab"><div><h1>Planillas</h1>
      <p class="gris">Links que aparecen en el menú "Planillas" del panel. Se abren en una pestaña nueva. Solo los ve el administrador.</p></div></div>
    <div class="dos-col">
      <section class="tarjeta ancha">
        ${lista.length ? `<div class="lista-planillas">${lista.map((p, i) => `
          <div class="fila-planilla ${ed === i ? 'editando' : ''}">
            <div class="fila-planilla-texto"><strong>${esc(p.nombre)}</strong><a class="chico" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></div>
            <div class="acciones-usr">
              <button class="btn btn-chico" data-accion="pl-subir" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
              <button class="btn btn-chico" data-accion="pl-bajar" data-i="${i}" ${i === lista.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
              <button class="btn btn-chico" data-accion="pl-editar" data-i="${i}">Editar</button>
              <button class="btn btn-chico btn-peligro" data-accion="pl-borrar" data-i="${i}">Borrar</button>
            </div>
          </div>`).join('')}</div>`
        : '<div class="vacio"><strong>Todavía no hay planillas</strong><span>Agregá la primera con el formulario.</span></div>'}
      </section>
      <form class="tarjeta lateral" data-form="planilla">
        <h2>${actual ? 'Editar planilla' : 'Agregar planilla'}</h2>
        <label>Nombre<input name="nombre" required maxlength="60" placeholder="ej.: OT Cuadrillas" value="${esc(actual ? actual.nombre : '')}"></label>
        <label>Link<input name="url" required inputmode="url" placeholder="https://docs.google.com/spreadsheets/…" value="${esc(actual ? actual.url : '')}"></label>
        <button class="btn btn-primario btn-grande" type="submit">${actual ? 'Guardar cambios' : 'Agregar'}</button>
        ${actual ? '<button class="btn btn-secundario" type="button" data-accion="pl-cancelar">Cancelar</button>' : ''}
        <p class="nota">Copiá el link desde la barra del navegador con la planilla abierta. Quien la abra necesita tener permiso en Google Drive.</p>
      </form>
    </div>`);
}

/** Distancia y tiempo con que el mapa del clima cuenta los rayos cerca de cada línea */
function tarjetaRayos() {
  const a = ajustesRayos(S.config.rayos), c = S.config.rayos;
  const campo = (k, t, u) => `<label>${t}<span class="fila"><input type="number" name="${k}" value="${a[k]}" min="${AJUSTES[k][1]}" max="${AJUSTES[k][2]}" step="1" inputmode="numeric" required><span>${u}</span></span></label>`;
  return `<form class="tarjeta angosta" data-form="ajustes-rayos">
      <strong>Rayos en el mapa del clima</strong>
      <p class="gris">Cuándo un rayo cuenta como cercano a una línea o a una cuadrilla. Vale para todos los que ven el mapa.</p>
      ${campo('km', `Distancia a la línea (de ${AJUSTES.km[1]} a ${AJUSTES.km[2]})`, 'km')}
      ${campo('min', `Cuánto tiempo para atrás (de ${AJUSTES.min[1]} a ${AJUSTES.min[2]})`, 'minutos')}
      <p class="nota">El satélite ubica cada rayo con unos 4 km de error: con menos de 5 km pueden quedar afuera rayos que sí cayeron cerca. Más minutos tardan más en cargar y gastan más datos (unos 16 MB cada 15 minutos).</p>
      ${c && c.fecha ? `<p class="chico gris">Último cambio: ${fechaAR(c.fecha.slice(0, 10))}${c.porNombre ? ' · ' + esc(c.porNombre) : ''}</p>` : ''}
      <button class="btn btn-primario" type="submit">Guardar</button>
    </form>`;
}

function supOpciones() {
  const on = S.config.tachadoPodaPrivada;
  const c = S.config.tachadoPodaPrivadaCambio;
  panelMain(`
    <div class="panel-cab"><div><h1>Opciones</h1><p class="gris">Ajustes generales de las OT y del mapa del clima.</p></div></div>
    <div class="tarjeta angosta">
      <div class="fila-esp"><strong>Tachar en las OT la poda que certifican los inspectores</strong>
        <span class="estado ${on ? 'estado-cert' : ''}">${on ? 'Activado' : 'Desactivado'}</span></div>
      <p class="gris">${on
        ? 'Cuando un inspector certifica un vano en la app de poda, el reclamo de poda de ese vano se cierra como "Realizado (privado)" y en la OT de la cuadrilla aparece tachado en negro con la empresa.'
        : 'La certificación de los inspectores no toca las OT: la cuadrilla ve esos trabajos como pendientes y los marca ella. Los reclamos que estaban tachados vuelven a su estado anterior en la próxima sincronización de la planilla APP_Poda (hasta 15 minutos).'}</p>
      ${c && c.fecha ? `<p class="chico gris">Último cambio: ${fechaAR(c.fecha.slice(0, 10))}${c.porNombre ? ' · ' + esc(c.porNombre) : ''}</p>` : ''}
      ${on
        ? `<button class="btn btn-peligro" data-accion="tachado-off">Desactivar y destachar todo</button>`
        : `<button class="btn btn-secundario" disabled title="La forma de volver a activarlo se define más adelante">Volver a activar · todavía no disponible</button>`}
    </div>${puede('clima') ? tarjetaRayos() : ''}`);
}

function supColores() {
  const cs = S.config.colores;
  panelMain(`
    <div class="panel-cab"><div><h1>Colores por período</h1><p class="gris">Con qué color se tacha cada período de trabajo en las OT.</p></div></div>
    <form class="tarjeta angosta" data-form="colores">
      <p class="gris">Cada período de trabajo de una OT se tacha con un color: el primero con el 1, el segundo con el 2, y así hasta 5. Los días con menos de 3 días libres entre sí son el mismo período. La poda hecha por empresas privadas se tacha siempre en negro, así que no conviene usar negro acá.</p>
      ${[0, 1, 2, 3, 4].map(i => `<label class="fila-color">Período ${i + 1}<input type="color" name="c${i}" value="${esc(cs[i] || COLORES_DEFECTO[i])}"></label>`).join('')}
      <button class="btn btn-primario" type="submit">Guardar colores</button>
      <p class="nota">Cambiar un color modifica también el tachado de las OT ya emitidas.</p>
    </form>`);
}

export { kpiFijo, supPeligrosa, panelMain, supOts, supEmitir, supUsuarios, supPlanillas, supOpciones, supColores, pintarEmitir };
