// Maquetas 3D: estaciones armadas en 3D a partir de las fotos del dron, con sus fotos de inspección (común y térmica).
// Lista: colección maquetas. Contenido (modelo, foto del suelo y fotos): maquetas_archivos, protegido por las reglas.
// El 3D se dibuja en maqueta3d/ (un marco del mismo sitio), que pide los datos a window.maquetaAbierta.
// Ver: permiso "maquetas" (se habilita uno por uno; el administrador siempre). Cargar y borrar: solo el administrador.
import * as db from '../db.js';
import { fechaAR, leerPaqueteMaqueta } from '../logica.js';
import { S, esc, esDueno, temaActual, toast } from '../nucleo.js';
import { panelMain } from './gestion.js';

const estado = () => {
  /** @type {{lista: any[]|undefined, sub: Function|null, id: string, abierta: string, error: string, cargando: string}} */
  const st = S.maq || (S.maq = { lista: undefined, sub: null, id: '', abierta: '', error: '', cargando: '' });
  return st;
};

/** @param {string} [id] maqueta elegida (desde la dirección #/sup/maquetas/<id>) */
export function supMaquetas(id) {
  const st = estado();
  st.id = String(id || '');
  st.abierta = '';
  panelMain('<p class="nota">Cargando maquetas…</p>');
  if (!st.sub) {
    st.sub = db.escucharMaquetas(l => { st.lista = l; st.error = ''; pintar(); },
      err => { st.lista = []; st.error = err.message; st.sub = null; pintar(); });
  }
  pintar();
}

const partesFaltan = m => Math.max(0, (m.de || 1) - Object.keys(m.partes || {}).length);

function pintar() {
  const st = estado();
  if (!document.getElementById('panel-main') || !location.hash.includes('/sup/maquetas') || st.lista === undefined) return;
  const m = st.id && st.lista.find(x => x.id === st.id);
  if (m) {
    if (st.abierta === m.id) return;   // ya está abierta: no se vuelve a cargar por un cambio en la lista
    st.abierta = m.id;
    return abrir(m);
  }
  if (st.cargando && document.querySelector('[data-maq-avance]')) return;
  const lista = [...st.lista].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  panelMain(`
    <div class="panel-cab"><div><h1>Maquetas 3D</h1>
      <p class="gris">Estaciones en 3D armadas con las fotos del dron. Tocando un equipo o un punto se ven sus fotos, común y térmica.</p></div>
      ${esDueno() ? `<label class="btn btn-secundario">Cargar maqueta…<input type="file" accept=".maqueta" multiple data-maq-cargar hidden></label>` : ''}</div>
    ${st.error ? `<p class="nota">No se pudieron leer las maquetas (${esc(st.error)}). Puede faltar publicar las reglas v20 en Firebase.</p>` : ''}
    <p class="nota" data-maq-avance role="status">${esc(st.cargando)}</p>
    ${lista.length ? `<div class="maq-lista">${lista.map(x => {
      const falta = partesFaltan(x);
      return `<article class="tarjeta maq-tarjeta">
        <a class="maq-tapa" href="#/sup/maquetas/${encodeURIComponent(x.id)}" aria-label="Abrir ${esc(x.nombre)}">${x.tapa ? `<img src="data:image/jpeg;base64,${esc(x.tapa)}" alt="">` : ''}</a>
        <div class="maq-datos"><h2><a href="#/sup/maquetas/${encodeURIComponent(x.id)}">${esc(x.nombre)}</a></h2>
          <p class="chico gris">Vuelo del ${esc(fechaAR(x.fecha || ''))} · ${Number(x.nFotos) || 0} fotos con su térmica${x.nRevisar ? ` · <b class="maq-rev">${Number(x.nRevisar)} para revisar</b>` : ''}</p>
          ${falta ? `<p class="chico maq-rev">Falta${falta > 1 ? 'n' : ''} cargar ${falta} archivo${falta > 1 ? 's' : ''} de ${Number(x.de)}.</p>` : ''}
          <div class="fila-botones"><a class="btn btn-primario btn-chico" href="#/sup/maquetas/${encodeURIComponent(x.id)}">Abrir</a>
            ${esDueno() ? `<button class="btn btn-secundario btn-chico" type="button" data-maq-borrar="${esc(x.id)}">Borrar</button>` : ''}</div></div>
      </article>`;
    }).join('')}</div>`
    : st.error ? '' : `<div class="vacio"><strong>Todavía no hay maquetas</strong><span>${esDueno() ? 'Tocá "Cargar maqueta" y elegí todos los archivos .maqueta juntos.' : 'Cuando el administrador cargue una, aparece acá.'}</span></div>`}`);
  conectar();
}

function abrir(m) {
  let datos;
  try { datos = JSON.parse(m.datos); } catch (_) { datos = null; }
  if (!datos) { panelMain('<div class="vacio"><strong>No se pudo abrir la maqueta</strong><span>Volvé a cargar sus archivos.</span></div>'); return; }
  /** @type {any} */ (window).maquetaAbierta = {
    nombre: m.nombre, base: datos.base, vistas: datos.vistas, carteles: datos.carteles, fotos: datos.fotos || [],
    oscuro: temaActual() === 'oscuro',
    modelo: async () => { const t = await db.archivoMaqueta(m.id, 'modelo'); return t ? JSON.parse(t) : null; },
    archivo: clave => db.archivoMaqueta(m.id, clave),
    pantallaCompleta: () => {
      const f = document.querySelector('.maq-marco');
      return !!f && f.classList.toggle('maq-llena');
    }
  };
  panelMain(`
    <div class="panel-cab"><div><h1>${esc(m.nombre)}</h1><p class="gris">${esc(m.nota || '')}</p></div>
      <a class="btn btn-secundario" href="#/sup/maquetas">Ver todas</a></div>
    <iframe class="maq-marco" src="maqueta3d/index.html" title="Maqueta 3D de ${esc(m.nombre)}"></iframe>`);
}

function conectar() {
  const main = document.getElementById('panel-main');
  const inp = /** @type {HTMLInputElement|null} */ (main.querySelector('[data-maq-cargar]'));
  if (inp) inp.onchange = () => { const l = [...(inp.files || [])]; inp.value = ''; if (l.length) cargar(l); };
  main.querySelectorAll('[data-maq-borrar]').forEach(b => {
    /** @type {HTMLElement} */ (b).onclick = async () => {
      const m = (estado().lista || []).find(x => x.id === b.dataset.maqBorrar);
      if (!m || !confirm(`¿Borrar la maqueta "${m.nombre}" con todas sus fotos? No se puede deshacer.`)) return;
      try { decir('Borrando…'); await db.borrarMaqueta(m); decir(''); toast('Maqueta borrada.'); }
      catch (err) { decir(''); toast('No se pudo borrar: ' + (err && err.message || err), 'error'); }
    };
  });
}

/** Avance de la carga: queda en el estado por si se cambia de pantalla y se vuelve. */
function decir(t) {
  estado().cargando = t;
  const el = document.querySelector('[data-maq-avance]');
  if (el) el.textContent = t;
  if (!t) pintar();
}

/** @param {File[]} archivos  los .maqueta elegidos (una maqueta puede venir en varios) */
async function cargar(archivos) {
  if (estado().cargando) { toast('Ya se está cargando una maqueta.', 'error'); return; }
  const salir = e => { e.preventDefault(); };
  addEventListener('beforeunload', salir);
  try {
    decir('Leyendo los archivos…');
    const partes = [];
    for (const a of archivos) partes.push(await leerPaqueteMaqueta(a));
    const total = partes.reduce((n, p) => n + p.archivos.length, 0);
    let hechos = 0;
    for (const p of partes.sort((a, b) => a.parte - b.parte)) {
      await db.cargarParteMaqueta(p, () => { hechos++; decir(`Cargando ${hechos} de ${total}… No cierres esta pestaña.`); });
    }
    decir('');
    // Las que ya estaban más las de ahora (la lista en vivo puede tardar un instante en enterarse)
    const m = (estado().lista || []).find(x => x.id === partes[0].id);
    const estan = new Set([...Object.keys((m && m.partes) || {}), ...partes.filter(p => p.id === partes[0].id).map(p => 'p' + p.parte)]);
    toast(estan.size < partes[0].de ? 'Archivo cargado. Todavía faltan otros de la misma maqueta.' : 'Maqueta cargada.', 'ok');
  } catch (err) {
    decir('');
    const sinPermiso = err && err.code === 'permission-denied';
    toast('No se pudo cargar: ' + (sinPermiso ? 'faltan las reglas v20 en Firebase.' : (err && err.message) || err), 'error');
  } finally { removeEventListener('beforeunload', salir); }
}
