// Perfilado de aisladores: resultados que llegan de la app de perfilado (último perfilado de cada piquete).
// Los escribe el script de la planilla App_Perfilado_v3 (Portal.gs) en portal/perfilado (índice por línea)
// y portal/perfilado_<línea> (piquetes con sus lecturas). Solo lectura. Las lecturas son adimensionales.
// Permiso "perfilado" (se habilita uno por uno; el administrador lo ve siempre).
import * as db from '../db.js';
import { ladosPerfilado, resumenPerfilado, fechaHoraAR, compararPiquetes, PERFILADO_COLORES } from '../logica.js';
import { S, esc } from '../nucleo.js';
import { panelMain, kpiFijo } from './gestion.js';

/**
 * @typedef {{id: string, piquete: string, fecha: string, division: string, responsable: string, perfilador: string,
 *   tipo: string, modo: string, cant: number, ladoA: string, ladoB: string, lat: number|null, lng: number|null,
 *   obs: string, usuario: string, lect: Record<string, (number|null)[]>}} RegPerfilado
 * @typedef {{id: string, linea: string, piquetes: number, ultima: string, conObs: number, sinLecturas: number}} LineaPerfilado
 */

const estado = () => {
  /** @type {{indice: {lineas: LineaPerfilado[]}|null|undefined, lineas: Record<string, {linea: string, registros: RegPerfilado[]}|null>,
   *   subIndice: Function|null, subLinea: Function|null, idLinea: string, abierto: string, q: string, error: string}} */
  const st = S.perf || (S.perf = { indice: undefined, lineas: {}, subIndice: null, subLinea: null, idLinea: '', abierto: '', q: '', error: '' });
  return st;
};

/** @param {string} [id] línea elegida (desde la dirección #/sup/perfilado/<id>) */
export function supPerfilado(id) {
  const st = estado();
  if (!st.subIndice) {
    st.subIndice = db.escucharPortal('perfilado', d => { st.indice = /** @type {any} */ (d); st.error = ''; pintar(); },
      err => { st.indice = null; st.error = err.message; pintar(); });
  }
  const idLinea = String(id || '');
  if (idLinea !== st.idLinea) {
    if (st.subLinea) st.subLinea();
    st.subLinea = null; st.idLinea = idLinea; st.abierto = '';
    if (idLinea) {
      st.subLinea = db.escucharPortal('perfilado_' + idLinea, d => { st.lineas[idLinea] = /** @type {any} */ (d); pintar(); },
        () => { st.lineas[idLinea] = null; pintar(); });
    }
  }
  panelMain('<p class="nota">Cargando resultados del perfilado…</p>');
  pintar();
}

function pintar() {
  const st = estado();
  if (!document.getElementById('panel-main') || !location.hash.includes('/sup/perfilado')) return;
  if (st.indice === undefined) return;
  const lineas = (st.indice && st.indice.lineas) || [];
  const totalPiq = lineas.reduce((a, l) => a + (l.piquetes || 0), 0);
  const conObs = lineas.reduce((a, l) => a + (l.conObs || 0), 0);
  const ultima = lineas.reduce((m, l) => (l.ultima > m ? l.ultima : m), '');
  const cab = `
    <div class="panel-cab"><div><h1>Perfilado de aisladores</h1>
      <p class="gris">Resultados de la app de perfilado: el último perfilado de cada piquete. Las lecturas del perfilador no tienen unidad.</p></div></div>
    ${st.error ? `<p class="nota">No se pudieron leer los resultados (${esc(st.error)}).</p>` : ''}
    <div class="kpis-portal">
      ${kpiFijo('Líneas perfiladas', lineas.length, '#0B5D44')}
      ${kpiFijo('Piquetes perfilados', totalPiq, '#1F5FA8')}
      ${kpiFijo('Con observaciones', conObs, '#8A5300')}
      ${kpiFijo('Último perfilado', ultima ? fechaHoraAR(ultima).slice(0, 10) : '—', '#53625C')}
    </div>`;
  if (!lineas.length) {
    panelMain(cab + '<div class="vacio"><strong>Todavía no llegaron resultados</strong><span>Aparecen cuando la planilla de perfilado los envía al portal (cada 10 minutos).</span></div>');
    return;
  }
  panelMain(cab + (st.idLinea ? vistaLinea(st) : vistaLineas(st, lineas)));
  conectar();
}

/** @param {ReturnType<typeof estado>} st @param {LineaPerfilado[]} lineas */
function vistaLineas(st, lineas) {
  const q = st.q.trim().toLowerCase();
  const lista = lineas.filter(l => !q || l.linea.toLowerCase().includes(q)).sort((a, b) => (b.ultima || '').localeCompare(a.ultima || ''));
  return `
    <section class="tarjeta">
      <div class="fila-esp"><h2 class="sub-portal">Líneas</h2>
        <input type="search" data-perf-buscar value="${esc(st.q)}" placeholder="Buscar línea…" aria-label="Buscar línea" style="max-width:280px"></div>
      <div class="tabla-caja"><table class="tabla">
        <thead><tr><th>Línea</th><th class="num">Piquetes</th><th class="num">Con observaciones</th><th class="num">Sin lecturas</th><th>Último perfilado</th></tr></thead>
        <tbody>${lista.map(l => `<tr class="fila-click" data-perf-linea="${esc(l.id)}" tabindex="0">
          <td><a href="#/sup/perfilado/${encodeURIComponent(l.id)}"><strong>${esc(l.linea)}</strong></a></td>
          <td class="num">${l.piquetes}</td><td class="num">${l.conObs || '—'}</td><td class="num">${l.sinLecturas || '—'}</td>
          <td class="mono">${esc(fechaHoraAR(l.ultima))}</td></tr>`).join('') || '<tr><td colspan="5" class="gris">Ninguna línea coincide con la búsqueda.</td></tr>'}</tbody>
      </table></div>
    </section>`;
}

/** @param {ReturnType<typeof estado>} st */
function vistaLinea(st) {
  const doc = st.lineas[st.idLinea];
  const volver = '<a class="btn btn-secundario btn-chico" href="#/sup/perfilado">← Todas las líneas</a>';
  if (doc === undefined) return `${volver}<p class="nota">Cargando la línea…</p>`;
  if (doc === null) return `${volver}<div class="vacio"><strong>No hay resultados para esta línea</strong><span>Puede que se hayan anulado sus perfilados.</span></div>`;
  const regs = (doc.registros || []).slice().sort((a, b) => compararPiquetes(a.piquete, b.piquete));
  return `
    <section class="tarjeta">
      <div class="fila-esp"><div><h2 class="sub-portal">${esc(doc.linea)}</h2>
        <span class="chico gris">${regs.length} piquete${regs.length === 1 ? '' : 's'} perfilado${regs.length === 1 ? '' : 's'} · tocá uno para ver sus lecturas</span></div>${volver}</div>
      <div class="tabla-caja"><table class="tabla">
        <thead><tr><th>Piquete</th><th>Fecha</th><th>Cadena</th><th class="num">Aisl.</th><th class="num">Lecturas</th><th class="num">Mín.</th><th class="num">Máx.</th><th>Perfilador</th><th>Observaciones</th></tr></thead>
        <tbody>${regs.map(r => filaPiquete(r, st.abierto === r.id)).join('')}</tbody>
      </table></div>
    </section>`;
}

/** @param {RegPerfilado} r @param {boolean} abierto */
function filaPiquete(r, abierto) {
  const res = resumenPerfilado(r);
  const num = v => (v === null ? '—' : String(v));
  return `<tr class="fila-click${abierto ? ' fila-sel' : ''}" data-perf-piq="${esc(r.id)}" tabindex="0" aria-expanded="${abierto}">
      <td><strong>${esc(r.piquete)}</strong></td><td class="mono">${esc(fechaHoraAR(r.fecha))}</td>
      <td>${esc(cap(r.tipo))}</td><td class="num">${r.cant || '—'}</td>
      <td class="num">${res.lecturas || '<span class="gris">sin lecturas</span>'}</td><td class="num">${num(res.minimo)}</td><td class="num">${num(res.maximo)}</td>
      <td>${esc(r.perfilador)}</td><td>${esc(r.obs) || '<span class="gris">—</span>'}</td></tr>
    ${abierto ? `<tr class="perf-detalle"><td colspan="9">${detalle(r)}</td></tr>` : ''}`;
}

/** @param {RegPerfilado} r */
function detalle(r) {
  const lados = ladosPerfilado(r);
  const datos = [
    ['División', r.division], ['Jefe', r.responsable], ['Cargó', r.usuario],
    ['Ubicación', r.lat !== null && r.lng !== null && isFinite(Number(r.lat)) ? `<a href="https://www.google.com/maps?q=${Number(r.lat)},${Number(r.lng)}" target="_blank" rel="noopener">Ver en el mapa ↗</a>` : '']
  ].filter(d => d[1]);
  return `<div class="perf-det">
      <div class="perf-datos">${datos.map(([k, v]) => `<span><b>${k}:</b> ${k === 'Ubicación' ? v : esc(v)}</span>`).join('')}</div>
      ${r.obs ? `<p class="perf-obs"><b>Observaciones:</b> ${esc(r.obs)}</p>` : ''}
      ${lados.length ? `<div class="perf-lados">${lados.map(l => ladoHtml(r, l)).join('')}</div>`
        : '<p class="nota">Este piquete no tiene lecturas cargadas.</p>'}
    </div>`;
}

/** @param {RegPerfilado} r @param {ReturnType<typeof ladosPerfilado>[number]} l */
function ladoHtml(r, l) {
  const cant = r.cant || Math.max(...l.cols.map(c => (r.lect[c.key] || []).length));
  const filas = [];
  for (let n = cant; n >= 1; n--) {
    filas.push(`<tr><td class="num"><b>${n}</b></td>${l.cols.map(c => {
      const v = (r.lect[c.key] || [])[n - 1];
      return `<td class="num mono">${typeof v === 'number' ? v : '<span class="gris">·</span>'}</td>`;
    }).join('')}</tr>`);
  }
  return `<div class="perf-lado">
      <h3>Lado ${l.lado}${l.nombre ? ' · ' + esc(l.nombre) : ''}</h3>
      <div class="tabla-caja"><table class="tabla perf-tabla">
        <thead><tr><th class="num">Aisl.</th>${l.cols.map(c => `<th class="num"><span class="perf-punto" style="--c:${PERFILADO_COLORES[c.fase]}"></span>${esc(c.nombre)}</th>`).join('')}</tr></thead>
        <tbody>${filas.join('')}</tbody></table></div>
      ${grafico(r, l, cant)}
      <p class="chico gris">Aislador 1 = el más cercano al conductor.</p>
    </div>`;
}

/** Curvas del lado: una línea por fase y cara (ext llena, int punteada). */
/** @param {RegPerfilado} r @param {ReturnType<typeof ladosPerfilado>[number]} l @param {number} cant */
function grafico(r, l, cant) {
  const W = 360, H = 190, izq = 34, der = 10, arr = 12, abj = 30;
  const vals = l.cols.flatMap(c => (r.lect[c.key] || []).filter(v => typeof v === 'number'));
  const max = escala(Math.max(...vals, 0));
  const X = n => izq + (cant <= 1 ? (W - izq - der) / 2 : (n - 1) * (W - izq - der) / (cant - 1));
  const Y = v => H - abj - (v / max) * (H - abj - arr);
  const grilla = [0, 1, 2, 3, 4].map(i => {
    const v = (max * i) / 4, y = Y(v).toFixed(1);
    return `<line x1="${izq}" x2="${W - der}" y1="${y}" y2="${y}" class="perf-grilla"></line><text x="${izq - 6}" y="${y}" text-anchor="end" dominant-baseline="middle">${Math.round(v * 100) / 100}</text>`;
  }).join('');
  const ejeX = Array.from({ length: cant }, (_, i) => `<text x="${X(i + 1).toFixed(1)}" y="${H - abj + 14}" text-anchor="middle">${i + 1}</text>`).join('');
  const series = l.cols.map(c => {
    const pts = (r.lect[c.key] || []).map((v, i) => (typeof v === 'number' ? [X(i + 1), Y(v)] : null)).filter(Boolean);
    const col = PERFILADO_COLORES[c.fase];
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" ${c.cara === 'INT' ? 'stroke-dasharray="6 4"' : ''}></path>` +
      pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="${col}"></circle>`).join('');
  }).join('');
  return `<svg class="perf-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Curvas del lado ${l.lado}: lectura de cada aislador por fase">
      ${grilla}${ejeX}<text x="${(izq + W - der) / 2}" y="${H - 2}" text-anchor="middle">Aislador N° (desde el conductor)</text>${series}</svg>`;
}

/** @param {number} max */
function escala(max) {
  if (!(max > 0)) return 5;
  const paso = Math.pow(10, Math.floor(Math.log10(max)));
  const m = Math.ceil((max * 1.15) / paso) * paso;
  return m <= max ? m + paso : m;
}

const cap = (/** @type {string} */ s) => String(s || '').toLowerCase().replace(/^./, c => c.toUpperCase());

function conectar() {
  const st = estado();
  const main = document.getElementById('panel-main');
  if (!main) return;
  const buscar = /** @type {HTMLInputElement|null} */ (main.querySelector('[data-perf-buscar]'));
  if (buscar) buscar.oninput = () => {
    st.q = buscar.value;
    pintar();
    const b = /** @type {HTMLInputElement|null} */ (document.querySelector('[data-perf-buscar]'));
    if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  };
  main.querySelectorAll('[data-perf-linea]').forEach(tr => {
    const fila = /** @type {HTMLElement} */ (tr);
    const ir = () => { location.hash = '#/sup/perfilado/' + encodeURIComponent(fila.dataset.perfLinea || ''); };
    fila.onclick = e => { if (!/** @type {HTMLElement} */ (e.target).closest('a')) ir(); };
    fila.onkeydown = e => { if (e.key === 'Enter') ir(); };
  });
  main.querySelectorAll('[data-perf-piq]').forEach(tr => {
    const fila = /** @type {HTMLElement} */ (tr);
    const alternar = () => { const id = fila.dataset.perfPiq || ''; st.abierto = st.abierto === id ? '' : id; pintar(); };
    fila.onclick = alternar;
    fila.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(); } };
  });
}
