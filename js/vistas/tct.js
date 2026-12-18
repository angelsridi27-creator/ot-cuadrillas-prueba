// Trabajos con tensión (TcT): lo que antes se anotaba en el Word "PARA TcT".
// Trabajos que la cuadrilla de TcT puede hacer sin pedir cero tensión en la línea: nidos, poda cerca, hilos…
// Ver: todos los supervisores (salvo que se lo saquen). Cargar y marcar realizado: permiso "tctCargar", uno por uno.
import * as db from '../db.js';
import { TIPOS_TCT, tipoTct, agruparTct, linkMapsTct, fechaAR, hoyISO } from '../logica.js';
import { S, esc, esDueno, puede, toast } from '../nucleo.js';
import { panelMain, kpiFijo } from './gestion.js';

const MAX_FOTOS = 8;
const LADO_FOTO = 1280;     // px del lado más largo
const CALIDAD_FOTO = 0.72;  // JPEG

const estado = () => {
  S.tct = S.tct || { lista: undefined, f: { q: '', estado: 'pendiente', tipo: '' }, edit: '', fotosNuevas: [], fotosQuitar: [], abiertas: {}, guardando: false, error: '' };
  return S.tct;
};
const puedeCargar = () => puede('tctCargar');
const tipoInfo = id => TIPOS_TCT.find(t => t.id === id) || TIPOS_TCT[TIPOS_TCT.length - 1];
const chipTipo = id => { const t = tipoInfo(id); return `<span class="chip-portal" style="--c:${t.color};--f:${t.fondo}">${esc(t.id)}</span>`; };

export function supTct() {
  const st = estado();
  panelMain('<p class="nota">Cargando trabajos TcT…</p>');
  if (!st.sub) {
    st.sub = db.escucharTct(lista => { st.lista = lista; st.error = ''; pintarTct(); },
      err => { st.lista = []; st.error = err.message; pintarTct(); });
  }
  pintarTct();
}

function pintarTct() {
  const st = estado();
  const main = document.getElementById('panel-main');
  if (!main || !location.hash.includes('/sup/tct')) return;
  if (st.lista === undefined) return;
  if (st.edit && document.querySelector('[data-form=tct]')) return; // no se pisa lo que se está escribiendo
  const todos = st.lista;
  const pend = todos.filter(t => (t.estado || 'pendiente') === 'pendiente');
  const grupos = agruparTct(todos, st.f);
  const n = grupos.reduce((a, g) => a + g.items.length, 0);
  const cuentaTipo = id => pend.filter(t => t.tipo === id).length;
  const lineasPend = new Set(pend.map(t => String(t.linea || '').trim())).size;
  const editando = st.edit ? (st.edit === 'nuevo' ? null : todos.find(t => t.id === st.edit)) : undefined;
  panelMain(`
    <div class="panel-cab"><div><h1>Trabajos con tensión (TcT)</h1>
      <p class="gris">Trabajos pendientes que la cuadrilla de TcT puede hacer sin pedir cero tensión en la línea. Reemplaza al Word "PARA TcT".</p></div>
      ${puedeCargar() && !st.edit ? '<button class="btn btn-primario" type="button" data-tct="nuevo">Nuevo trabajo</button>' : ''}</div>
    ${st.error ? `<p class="nota">No se pudieron leer los trabajos TcT (${esc(st.error)}). Puede faltar pegar las reglas v18 en Firebase.</p>` : ''}
    <div class="kpis-portal">
      ${kpiFijo('Pendientes', pend.length, '#0F1A16', `en ${lineasPend} línea${lineasPend === 1 ? '' : 's'} o E.T.`)}
      ${kpiFijo('Nidos', cuentaTipo('Nido'), tipoInfo('Nido').color)}
      ${kpiFijo('Poda', cuentaTipo('Poda'), tipoInfo('Poda').color)}
      ${kpiFijo('Otros', cuentaTipo('Hilo') + cuentaTipo('Otro'), tipoInfo('Otro').color)}
      ${kpiFijo('Realizados', todos.length - pend.length, '#1F5FA8')}
    </div>
    ${editando !== undefined ? formTct(editando) : ''}
    ${!todos.length && esDueno() && !st.edit ? `<section class="tarjeta"><h2 class="sub-portal">Carga inicial</h2>
      <p class="gris">Todavía no hay trabajos. Importá el archivo armado con el Word "PARA TcT" (con sus fotos). Se hace una sola vez.</p>
      <label class="btn btn-secundario">Importar el archivo del Word…<input type="file" accept=".json,application/json" data-tct-importar hidden></label>
      <p class="chico gris" data-tct-avance></p></section>` : ''}
    <div class="av-controles">
      <input type="search" data-tct-filtro="q" value="${esc(st.f.q)}" placeholder="Buscar por línea, apoyo, vano o trabajo…" aria-label="Buscar trabajo TcT">
      <select data-tct-filtro="estado" aria-label="Estado">
        <option value="pendiente" ${st.f.estado === 'pendiente' ? 'selected' : ''}>Pendientes</option>
        <option value="realizado" ${st.f.estado === 'realizado' ? 'selected' : ''}>Realizados</option>
        <option value="" ${!st.f.estado ? 'selected' : ''}>Todos</option></select>
      <select data-tct-filtro="tipo" aria-label="Tipo de trabajo"><option value="">Todos los tipos</option>
        ${TIPOS_TCT.map(t => `<option value="${t.id}" ${st.f.tipo === t.id ? 'selected' : ''}>${t.id}</option>`).join('')}</select>
    </div>
    <p class="chico gris">${n} trabajo${n === 1 ? '' : 's'} en ${grupos.length} línea${grupos.length === 1 ? '' : 's'} o E.T.</p>
    <div class="tct-lista">
      ${grupos.map(g => `
        <details class="tarjeta tct-linea" data-tct-linea="${esc(g.linea)}" ${st.abiertas[g.linea] || st.f.q ? 'open' : ''}>
          <summary><strong>${esc(g.linea)}</strong>
            <span class="tct-resumen">${TIPOS_TCT.map(t => { const k = g.items.filter(i => i.tipo === t.id).length; return k ? `${chipTipo(t.id)} <span class="chico gris">${k}</span>` : ''; }).join(' ')}</span></summary>
          <div class="tct-items">${g.items.map(itemTct).join('')}</div>
        </details>`).join('') || `<div class="vacio"><strong>No hay trabajos con ese filtro</strong><span>${st.f.estado === 'pendiente' && !st.f.q && !st.f.tipo ? 'No quedan trabajos TcT pendientes.' : 'Probá con otro filtro.'}</span></div>`}
    </div>`);
  conectar();
  document.querySelectorAll('.tct-linea[open]').forEach(d => cargarFotos(/** @type {HTMLElement} */ (d)));
}

function itemTct(t) {
  const hecho = (t.estado || 'pendiente') === 'realizado';
  const r = t.realizado || {};
  return `<article class="tct-item ${hecho ? 'tct-hecho' : ''}">
    <div class="tct-texto">
      <div class="tct-cab"><b>${esc(t.ubicacion || 'Sin ubicación')}</b> ${chipTipo(t.tipo)}
        ${hecho ? '<span class="chip-portal" style="--c:#1F5FA8;--f:#E4EEFA">Realizado</span>' : ''}</div>
      <p>${esc(t.descripcion || '')}</p>
      <p class="chico gris">${t.fecha ? 'Relevado el ' + fechaAR(t.fecha) : 'Sin fecha'}${t.por && t.por.nombre && !t.importado ? ' · cargó ' + esc(t.por.nombre) : ''}${t.importado ? ' · del Word' : ''}
        ${t.maps ? ` · <a href="${esc(t.maps)}" target="_blank" rel="noopener">Ver en Google Maps ↗</a>` : ''}</p>
      ${hecho ? `<p class="chico">Realizado el ${esc(fechaAR(r.fecha || ''))}${r.por ? ' · marcó ' + esc(r.por) : ''}${r.obs ? ' · ' + esc(r.obs) : ''}</p>` : ''}
      ${puedeCargar() ? `<div class="tct-botones">
        ${hecho ? `<button class="btn btn-secundario btn-chico" type="button" data-tct="pendiente" data-id="${esc(t.id)}">Volver a pendiente</button>`
          : `<button class="btn btn-primario btn-chico" type="button" data-tct="realizado" data-id="${esc(t.id)}">Marcar realizado</button>`}
        <button class="btn btn-secundario btn-chico" type="button" data-tct="editar" data-id="${esc(t.id)}">Editar</button>
        ${esDueno() ? `<button class="btn btn-secundario btn-chico" type="button" data-tct="borrar" data-id="${esc(t.id)}">Borrar</button>` : ''}
      </div>` : ''}
    </div>
    ${(t.fotos || []).length ? `<div class="tct-fotos">${t.fotos.map(f => `<button type="button" class="tct-foto" data-tct-foto="${esc(f)}" aria-label="Ver la foto"><span class="chico gris">Foto…</span></button>`).join('')}</div>` : ''}
  </article>`;
}

/** Las fotos se piden recién cuando se abre la línea. */
function cargarFotos(cont) {
  cont.querySelectorAll('[data-tct-foto]:not([data-cargada])').forEach(b => {
    const el = /** @type {HTMLElement} */ (b);
    el.dataset.cargada = '1';
    db.fotoTct(el.dataset.tctFoto || '').then(url => {
      el.innerHTML = url ? `<img src="${url}" alt="Foto del trabajo" loading="lazy">` : '<span class="chico gris">Sin foto</span>';
    }).catch(() => { el.innerHTML = '<span class="chico gris">No se pudo cargar</span>'; delete el.dataset.cargada; });
  });
}

function verFoto(url) {
  const fondo = document.createElement('div');
  fondo.className = 'tct-visor';
  fondo.innerHTML = `<img src="${url}" alt="Foto del trabajo"><button class="btn btn-secundario" type="button">Cerrar</button>`;
  fondo.addEventListener('click', () => fondo.remove());
  document.body.append(fondo);
}

// ---------------- Formulario ----------------

function formTct(t) {
  const st = estado();
  const x = t || { linea: '', ubicacion: '', tipo: '', descripcion: '', fecha: hoyISO(), maps: '', fotos: [] };
  const lineas = [...new Set((st.lista || []).map(i => String(i.linea || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const quedan = (x.fotos || []).filter(f => !st.fotosQuitar.includes(f));
  const total = quedan.length + st.fotosNuevas.length;
  return `<form class="tarjeta form-tct" data-form="tct">
    <h2 class="sub-portal">${t ? 'Editar trabajo TcT' : 'Nuevo trabajo TcT'}</h2>
    <div class="grilla-form">
      <label>Línea o E.T.<input name="linea" list="tct-lineas" value="${esc(x.linea)}" required maxlength="120" placeholder="Ej.: GENERAL PAZ – JESUS MARIA"></label>
      <datalist id="tct-lineas">${lineas.map(l => `<option value="${esc(l)}"></option>`).join('')}</datalist>
      <label>Apoyo, vano o lugar<input name="ubicacion" value="${esc(x.ubicacion)}" maxlength="80" placeholder="Ej.: Apoyo 306 RT · Vano 324-325 · E.T."></label>
      <label>Tipo<select name="tipo"><option value="">Según la descripción</option>${TIPOS_TCT.map(i => `<option value="${i.id}" ${x.tipo === i.id ? 'selected' : ''}>${i.id}</option>`).join('')}</select></label>
      <label>Fecha del relevamiento<input type="date" name="fecha" value="${esc(x.fecha || '')}"></label>
      <label class="ancho">Qué hay que hacer<textarea name="descripcion" rows="2" maxlength="600" required placeholder="Ej.: Nido muy grande en cadena fase superior">${esc(x.descripcion)}</textarea></label>
      <label class="ancho">Ubicación en el mapa<span class="fila-botones"><input name="maps" value="${esc(x.maps)}" maxlength="300" placeholder="Link de Google Maps o coordenadas (-31.76, -62.60)">
        <button class="btn btn-secundario btn-chico" type="button" data-tct="gps">Usar mi ubicación</button></span></label>
    </div>
    <div>
      <p class="chico"><b>Fotos</b> <span class="gris">(hasta ${MAX_FOTOS}; se achican solas para que pesen poco)</span></p>
      <div class="tct-fotos tct-fotos-form">
        ${quedan.map(f => `<span class="tct-foto-form"><button type="button" class="tct-foto" data-tct-foto="${esc(f)}" aria-label="Ver la foto"><span class="chico gris">Foto…</span></button>
          <button class="btn btn-secundario btn-chico" type="button" data-tct="quitar-foto" data-id="${esc(f)}">Quitar</button></span>`).join('')}
        ${st.fotosNuevas.map((b64, i) => `<span class="tct-foto-form"><span class="tct-foto"><img src="data:image/jpeg;base64,${b64}" alt="Foto nueva"></span>
          <button class="btn btn-secundario btn-chico" type="button" data-tct="quitar-nueva" data-i="${i}">Quitar</button></span>`).join('')}
      </div>
      ${total < MAX_FOTOS ? `<label class="btn btn-secundario btn-chico">Agregar fotos…<input type="file" accept="image/*" multiple data-tct-fotos hidden></label>` : ''}
    </div>
    <div class="fila-botones">
      <button class="btn btn-primario" type="submit" ${st.guardando ? 'disabled' : ''}>${st.guardando ? 'Guardando…' : 'Guardar'}</button>
      <button class="btn btn-secundario" type="button" data-tct="cancelar">Cancelar</button>
    </div>
  </form>`;
}

/** Achica una imagen a JPEG (lado mayor LADO_FOTO) y devuelve el base64 sin el encabezado. */
async function achicarFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la imagen')); i.src = url; });
    const k = Math.min(1, LADO_FOTO / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let q = CALIDAD_FOTO, data = c.toDataURL('image/jpeg', q);
    while (data.length > 650000 && q > 0.35) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
    return data.split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

/** Repinta el formulario conservando lo escrito. */
function repintarForm() {
  const st = estado();
  const f = /** @type {HTMLFormElement|null} */ (document.querySelector('[data-form=tct]'));
  if (!f) return;
  const datos = Object.fromEntries(new FormData(f));
  const base = st.edit === 'nuevo' ? null : (st.lista || []).find(t => t.id === st.edit);
  f.outerHTML = formTct({ ...(base || { fotos: [] }), ...datos });
  conectar();
  const nuevo = document.querySelector('[data-form=tct]');
  if (nuevo) cargarFotos(/** @type {HTMLElement} */ (nuevo));
}

async function guardar(form) {
  const st = estado();
  const d = Object.fromEntries(new FormData(form));
  const maps = linkMapsTct(String(d.maps || ''));
  if (String(d.maps || '').trim() && !maps) { toast('La ubicación tiene que ser un link (https://…) o coordenadas como -31.76, -62.60.', 'error'); return; }
  /** @type {Record<string, any>} */
  const datos = { ...d, maps, tipo: d.tipo || tipoTct(String(d.descripcion || '')) };
  const base = st.edit === 'nuevo' ? null : (st.lista || []).find(t => t.id === st.edit);
  const quedan = base ? (base.fotos || []).filter(f => !st.fotosQuitar.includes(f)) : [];
  st.guardando = true; repintarForm();
  try {
    await db.guardarTct(base ? base.id : '', datos, st.fotosNuevas, quedan);
    if (st.fotosQuitar.length) await db.borrarFotosTct(st.fotosQuitar);
    toast(base ? 'Trabajo modificado.' : 'Trabajo TcT cargado.');
    st.edit = ''; st.fotosNuevas = []; st.fotosQuitar = [];
    st.abiertas[String(datos.linea).trim()] = true;
  } catch (err) {
    toast('No se pudo guardar: ' + (err && err.message ? err.message : err), 'error');
  } finally {
    st.guardando = false;
    if (st.edit) repintarForm(); else pintarTct();
  }
}

// ---------------- Eventos ----------------

function conectar() {
  const st = estado();
  const main = document.getElementById('panel-main');
  if (!main) return;
  main.querySelectorAll('[data-tct-filtro]').forEach(el => {
    const i = /** @type {HTMLInputElement} */ (el);
    i.oninput = () => {
      st.f[i.dataset.tctFiltro || 'q'] = i.value;
      if (i.type === 'search') { clearTimeout(st.tBuscar); st.tBuscar = setTimeout(() => { pintarTct(); const b = /** @type {HTMLInputElement|null} */ (document.querySelector('[data-tct-filtro=q]')); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 250); }
      else pintarTct();
    };
  });
  main.querySelectorAll('.tct-linea').forEach(d => {
    const det = /** @type {HTMLDetailsElement} */ (d);
    det.ontoggle = () => { st.abiertas[det.dataset.tctLinea || ''] = det.open; if (det.open) cargarFotos(det); };
  });
  main.querySelectorAll('[data-tct-foto]').forEach(b => {
    /** @type {HTMLElement} */ (b).onclick = () => { const img = b.querySelector('img'); if (img) verFoto(img.src); };
  });
  main.querySelectorAll('[data-tct]').forEach(b => { /** @type {HTMLElement} */ (b).onclick = () => accion(/** @type {HTMLElement} */ (b)); });
  const form = /** @type {HTMLFormElement|null} */ (main.querySelector('[data-form=tct]'));
  if (form) form.onsubmit = e => { e.preventDefault(); if (!st.guardando) guardar(form); };
  const fotos = /** @type {HTMLInputElement|null} */ (main.querySelector('[data-tct-fotos]'));
  if (fotos) fotos.onchange = async () => {
    const lista = [...(fotos.files || [])];
    const base = st.edit === 'nuevo' ? null : (st.lista || []).find(t => t.id === st.edit);
    const hay = (base ? (base.fotos || []).filter(f => !st.fotosQuitar.includes(f)).length : 0) + st.fotosNuevas.length;
    for (const a of lista.slice(0, Math.max(0, MAX_FOTOS - hay))) {
      try { st.fotosNuevas.push(await achicarFoto(a)); } catch (err) { toast('No se pudo leer ' + a.name, 'error'); }
    }
    if (lista.length > MAX_FOTOS - hay) toast(`Se cargan hasta ${MAX_FOTOS} fotos por trabajo.`, 'error');
    repintarForm();
  };
  const imp = /** @type {HTMLInputElement|null} */ (main.querySelector('[data-tct-importar]'));
  if (imp) imp.onchange = async () => {
    const a = imp.files && imp.files[0];
    if (!a) return;
    const av = document.querySelector('[data-tct-avance]');
    try {
      const archivo = JSON.parse(await a.text());
      if (!archivo || !Array.isArray(archivo.items)) throw new Error('El archivo no es el de los trabajos TcT.');
      const n = await db.importarTct(archivo, (k, tot) => { if (av) av.textContent = `Importando ${k} de ${tot}…`; });
      toast(`Listo: ${n} trabajos TcT importados con sus fotos.`);
    } catch (err) {
      toast('No se pudo importar: ' + (err && err.message ? err.message : err), 'error');
      if (av) av.textContent = '';
    }
  };
}

async function accion(b) {
  const st = estado();
  const que = b.dataset.tct;
  const t = (st.lista || []).find(x => x.id === b.dataset.id);
  if (que === 'nuevo') { st.edit = 'nuevo'; st.fotosNuevas = []; st.fotosQuitar = []; pintarTct(); scrollTo({ top: 0 }); return; }
  if (que === 'editar' && t) { st.edit = t.id; st.fotosNuevas = []; st.fotosQuitar = []; pintarTct(); scrollTo({ top: 0 }); const f = document.querySelector('[data-form=tct]'); if (f) cargarFotos(/** @type {HTMLElement} */ (f)); return; }
  if (que === 'cancelar') { st.edit = ''; st.fotosNuevas = []; st.fotosQuitar = []; pintarTct(); return; }
  if (que === 'quitar-foto') { st.fotosQuitar.push(b.dataset.id || ''); repintarForm(); return; }
  if (que === 'quitar-nueva') { st.fotosNuevas.splice(Number(b.dataset.i), 1); repintarForm(); return; }
  if (que === 'gps') {
    if (!navigator.geolocation) { toast('Este dispositivo no da la ubicación.', 'error'); return; }
    b.textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition(p => {
      const i = /** @type {HTMLInputElement|null} */ (document.querySelector('[data-form=tct] [name=maps]'));
      if (i) i.value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`;
      b.textContent = 'Usar mi ubicación';
    }, () => { toast('No se pudo obtener la ubicación.', 'error'); b.textContent = 'Usar mi ubicación'; }, { enableHighAccuracy: true, timeout: 15000 });
    return;
  }
  if (!t) return;
  try {
    if (que === 'realizado') {
      const obs = prompt(`Marcar como realizado: ${t.linea} · ${t.ubicacion || ''}\nObservación (opcional):`, '');
      if (obs === null) return;
      await db.marcarTct(t, true, obs);
      toast('Marcado como realizado.');
    } else if (que === 'pendiente') {
      await db.marcarTct(t, false);
      toast('Volvió a pendiente.');
    } else if (que === 'borrar') {
      if (!confirm(`¿Borrar el trabajo de ${t.linea} · ${t.ubicacion || ''}? Se borran también sus fotos. Para lo que ya se hizo, mejor marcarlo realizado.`)) return;
      await db.borrarTct(t);
      toast('Trabajo borrado.');
    }
  } catch (err) {
    toast('No se pudo: ' + (err && err.message ? err.message : err), 'error');
  }
}
