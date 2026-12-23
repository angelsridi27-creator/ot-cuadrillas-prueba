// Perfilado de aisladores: resultados que llegan de la app de perfilado (último perfilado de cada piquete).
// Los escribe el script de la planilla App_Perfilado_v3 (Portal.gs) en portal/perfilado (índice por línea)
// y portal/perfilado_<línea> (piquetes con sus lecturas). Solo lectura. Las lecturas son adimensionales.
// Permiso "perfilado" (se habilita uno por uno; el administrador lo ve siempre).
import * as db from '../db.js';
import { ladosPerfilado, resumenPerfilado, fechaHoraAR, compararPiquetes, escalaPerfilado, tipoCadena, conComa } from '../logica.js';
import { S, esc, toast } from '../nucleo.js';
import { bajar } from '../excel.js';
import { panelMain, kpiFijo } from './gestion.js';

/**
 * @typedef {{id: string, piquete: string, fecha: string, division: string, responsable: string, perfilador: string,
 *   tipo: string, modo: string, cant: number, ladoA: string, ladoB: string, lat: number|null, lng: number|null,
 *   obs: string, usuario: string, lect: Record<string, (number|null)[]>}} RegPerfilado
 * @typedef {{id: string, linea: string, piquetes: number, ultima: string, conObs: number, sinLecturas: number}} LineaPerfilado
 */

const estado = () => {
  /** @type {{indice: {lineas: LineaPerfilado[]}|null|undefined, lineas: Record<string, {linea: string, registros: RegPerfilado[]}|null>,
   *   subIndice: Function|null, subLinea: Function|null, idLinea: string, abierto: string, fases: string[], q: string, error: string}} */
  const st = S.perf || (S.perf = { indice: undefined, lineas: {}, subIndice: null, subLinea: null, idLinea: '', abierto: '', fases: [], q: '', error: '' });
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
  const volver = '<a class="btn btn-secundario btn-chico perf-volver" href="#/sup/perfilado">← Todas las líneas</a>';
  if (doc === undefined) return `${volver}<p class="nota">Cargando la línea…</p>`;
  if (doc === null) return `${volver}<div class="vacio"><strong>No hay resultados para esta línea</strong><span>Puede que se hayan anulado sus perfilados.</span></div>`;
  const regs = (doc.registros || []).slice().sort((a, b) => compararPiquetes(a.piquete, b.piquete));
  const sel = regs.find(r => r.id === st.abierto) || regs[0];
  // Misma escala en toda la línea, para poder comparar un piquete con otro
  const max = escalaPerfilado(Math.max(0, ...regs.map(r => resumenPerfilado(r).maximo || 0)));
  return `
    <div class="fila-esp"><h2 class="sub-portal">${esc(doc.linea)}</h2><span class="perf-acc">${volver}
      ${sel ? '<button type="button" class="btn btn-primario btn-chico" data-perf-pdf="">Informe PDF de la línea</button>' : ''}</span></div>
    <div class="perf-piquetes" role="group" aria-label="Elegir piquete"><b>Piquete</b>${regs.map(r =>
      `<button type="button" data-perf-piq="${esc(r.id)}" aria-pressed="${r === sel}">${esc(r.piquete)}</button>`).join('')}</div>
    ${sel ? detalle(sel, max) : ''}
    <section class="tarjeta">
      <h2 class="sub-portal">Todos los piquetes</h2>
      <div class="tabla-caja"><table class="tabla" data-informe="perfilado">
        <thead><tr><th>Piquete</th><th>Fecha</th><th>Cadena</th><th class="num">Aisl.</th><th class="num">Lecturas</th><th class="num">Mín.</th><th class="num">Máx.</th><th>Perfilador</th><th>Observaciones</th></tr></thead>
        <tbody>${regs.map(filaPiquete).join('')}</tbody>
      </table></div>
    </section>`;
}

/** @param {RegPerfilado} r */
function filaPiquete(r) {
  const res = resumenPerfilado(r);
  return `<tr><td><strong>${esc(r.piquete)}</strong></td><td class="mono">${esc(fechaHoraAR(r.fecha))}</td>
      <td>${esc(tipoCadena(r.tipo))}</td><td class="num">${r.cant || '—'}</td>
      <td class="num">${res.lecturas || '<span class="gris">sin lecturas</span>'}</td><td class="num">${conComa(res.minimo)}</td><td class="num">${conComa(res.maximo)}</td>
      <td>${esc(r.perfilador)}</td><td>${esc(r.obs) || '<span class="gris">—</span>'}</td></tr>`;
}

/** El piquete elegido: sus datos, las cadenas dibujadas y las curvas de cada lado. */
/** @param {RegPerfilado} r @param {number} max */
function detalle(r, max) {
  const lados = ladosPerfilado(r);
  const datos = [r.cant ? `${r.cant} aisladores por cadena` : '', r.perfilador && 'Perfilador ' + r.perfilador, r.division, r.responsable && 'Jefe: ' + r.responsable, r.usuario && r.usuario !== 'migracion' && 'Cargó: ' + r.usuario].filter(Boolean);
  const gps = typeof r.lat === 'number' && typeof r.lng === 'number';
  const ceros = Object.values(r.lect || {}).some(c => c.includes(0));
  const faltan = lados.some(l => l.cols.some(c => r.lect[c.key].some(v => typeof v !== 'number')));
  return `<section class="perf-det">
      <div class="perf-datos"><h2 class="sub-portal">Piquete ${esc(r.piquete)} · ${esc(tipoCadena(r.tipo))}</h2>
        ${datos.map(d => `<span>${esc(d)}</span>`).join('')}<span class="mono">${esc(fechaHoraAR(r.fecha))}</span>
        ${gps ? `<a href="https://www.google.com/maps?q=${Number(r.lat)},${Number(r.lng)}" target="_blank" rel="noopener">Ver en el mapa ↗</a>` : ''}
        <button type="button" class="btn btn-secundario btn-chico" data-perf-pdf="${esc(r.id)}">PDF de este piquete</button></div>
      ${r.obs ? `<p class="perf-obs"><b>Observaciones:</b> ${esc(r.obs)}</p>` : ''}
      ${lados.length ? `<div class="perf-lados">${lados.map(l => ladoHtml(r, l, max)).join('')}</div>
      <div class="perf-leyenda"><span>0 <i class="perf-escala"></i> ${conComa(max)}</span>
        ${ceros ? '<span><i class="perf-muestra cero"></i>Lectura en 0</span>' : ''}${faltan ? '<span><i class="perf-muestra falta"></i>Sin lectura</span>' : ''}
        <span>Arriba, la cruceta. Abajo, el conductor (aislador 1).</span></div>`
        : '<p class="nota">Este piquete no tiene lecturas cargadas.</p>'}
    </section>`;
}

/** @param {RegPerfilado} r @param {ReturnType<typeof ladosPerfilado>[number]} l @param {number} max */
function ladoHtml(r, l, max) {
  const cant = r.cant || Math.max(...l.cols.map(c => (r.lect[c.key] || []).length));
  const conInt = l.cols.some(c => c.cara === 'INT');
  const unico = r.modo === 'SS';
  const elegidas = fasesElegidas(r);
  const nombre = c => 'Fase ' + c.fase.slice(1) + (conInt ? (c.cara === 'EXT' ? ' ext' : ' int') : '');
  return `<article class="tarjeta perf-lado${unico ? ' perf-unico' : ''}">
      <h3>${unico ? 'Cadena' : 'Lado ' + l.lado + (l.nombre ? ' · ' + esc(l.nombre) : '')}</h3>
      <div class="perf-cadenas">${l.cols.map(c => cadena(r.lect[c.key] || [], cant, max, nombre(c))).join('')}</div>
      <div class="perf-curvas"><div class="perf-refs" role="group" aria-label="Fases que se ven en el gráfico">
        <button type="button" data-perf-fase="" aria-pressed="${!elegidas.length}">Todas</button>${l.cols.map(c => `<button type="button" data-perf-fase="${c.fase}_${c.cara}" aria-pressed="${elegidas.includes(c.fase + '_' + c.cara)}"><svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true"><line x1="0" x2="28" y1="7" y2="7" class="perf-s-${c.fase}" ${c.cara === 'INT' ? 'stroke-dasharray="5 3"' : ''}></line>${marca(c.fase, 14, 7)}</svg>${nombre(c)}</button>`).join('')}</div>
      ${grafico(r, { ...l, cols: elegidas.length ? l.cols.filter(c => elegidas.includes(c.fase + '_' + c.cara)) : l.cols }, cant, max)}</div>
    </article>`;
}

/** Fases elegidas para el gráfico (vacío = todas). Vale para los dos lados y se mantiene al cambiar de piquete. */
/** @param {RegPerfilado} r */
function fasesElegidas(r) {
  const hay = ladosPerfilado(r).flatMap(l => l.cols.map(c => c.fase + '_' + c.cara));
  return estado().fases.filter(f => hay.includes(f));
}

/** Una cadena dibujada, de la cruceta (arriba) al conductor (abajo). */
/** @param {(number|null)[]} lect @param {number} cant @param {number} max @param {string} nombre */
function cadena(lect, cant, max, nombre) {
  const filas = [];
  for (let n = cant; n >= 1; n--) {
    const v = lect[n - 1], hay = typeof v === 'number';
    filas.push(`<div class="perf-ais${!hay ? ' falta' : v === 0 ? ' cero' : ''}" style="--t:${hay ? Math.round((v / max) * 100) : 0}%" title="Aislador ${n}">
        <svg width="78" height="45" viewBox="0 0 108 62" aria-hidden="true"><rect x="45" y="0" width="18" height="15" rx="3" class="perf-metal"></rect><rect x="51" y="44" width="6" height="18" class="perf-metal"></rect>
        <path class="perf-vidrio" d="M42 15 C30 17 14 23 5 30 Q3 33 7 34 Q12 36 17 36 Q19 41 24 41 Q29 41 30 36 Q35 35.5 39 36 Q41 44 54 44.5 Q67 44 69 36 Q73 35.5 78 36 Q79 41 84 41 Q89 41 91 36 Q96 36 101 34 Q105 33 103 30 C94 23 78 17 66 15 Z"></path></svg>
        <span class="mono"><span class="sr-perf">Aislador ${n}: </span>${hay ? conComa(v) : '—'}</span></div>`);
  }
  return `<div class="perf-cadena"><b>${nombre}</b><i class="perf-cruceta"></i>${filas.join('')}<i class="perf-conductor"></i></div>`;
}

/** Marca de cada fase: círculo, cuadrado o triángulo (no depende solo del color). */
/** @param {string} fase @param {number} x @param {number} y */
function marca(fase, x, y) {
  const c = `class="perf-m-${fase}"`;
  return fase === 'F1' ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" ${c}></circle>`
    : fase === 'F2' ? `<rect x="${(x - 3.6).toFixed(1)}" y="${(y - 3.6).toFixed(1)}" width="7.2" height="7.2" ${c}></rect>`
      : `<path d="M${x.toFixed(1)} ${(y - 5).toFixed(1)} l4.8 8.6 h-9.6 Z" ${c}></path>`;
}

/** Curvas del lado: una por fase y cara (la interna, punteada). */
/** @param {RegPerfilado} r @param {ReturnType<typeof ladosPerfilado>[number]} l @param {number} cant @param {number} max */
function grafico(r, l, cant, max) {
  const W = 420, H = 210, izq = 32, der = 8, arr = 12, abj = 38, aire = 14;
  const X = n => izq + aire + (cant <= 1 ? (W - izq - der) / 2 - aire : ((n - 1) * (W - izq - der - aire * 2)) / (cant - 1));
  const Y = v => H - abj - (v / max) * (H - abj - arr);
  const grilla = [0, 1, 2, 3, 4].map(i => {
    const v = (max * i) / 4, y = Y(v).toFixed(1);
    return `<line x1="${izq}" x2="${W - der}" y1="${y}" y2="${y}" class="perf-grilla"></line><text x="${izq - 7}" y="${y}" text-anchor="end" dominant-baseline="middle">${conComa(Math.round(v * 100) / 100)}</text>`;
  }).join('');
  const ejeX = Array.from({ length: cant }, (_, i) => `<text x="${X(i + 1).toFixed(1)}" y="${H - abj + 16}" text-anchor="middle">${i + 1}</text>`).join('');
  const series = l.cols.map(c => {
    const corre = l.cols.length === 1 ? 0 : (Number(c.fase.slice(1)) - 2) * 4;   // apenas corridas, para que dos fases iguales no se tapen
    let d = '', antes = false, puntos = '';
    (r.lect[c.key] || []).forEach((v, i) => {
      if (typeof v !== 'number') { antes = false; return; }   // sin lectura: la curva se corta
      d += `${antes ? 'L' : 'M'}${(X(i + 1) + corre).toFixed(1)} ${Y(v).toFixed(1)} `; antes = true;
      puntos += marca(c.fase, X(i + 1) + corre, Y(v));
    });
    return `<path d="${d.trim()}" fill="none" stroke-linejoin="round" class="perf-s-${c.fase}" ${c.cara === 'INT' ? 'stroke-dasharray="6 4"' : ''}></path>${puntos}`;
  }).join('');
  return `<svg class="perf-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Curvas del lado ${l.lado}: lectura de cada aislador por fase">
      ${grilla}${ejeX}<text x="${(izq + W - der) / 2}" y="${H - 5}" text-anchor="middle">Aislador (el 1 es el más cercano al conductor)</text>${series || `<text x="${(izq + W - der) / 2}" y="${(H - abj) / 2}" text-anchor="middle">Este lado no tiene lecturas de esa fase</text>`}</svg>`;
}

/**
 * Informe en PDF: una hoja por piquete, con el valor de cada aislador y los gráficos.
 * @param {string} [soloId]  solo ese piquete (vacío = toda la línea)
 */
export async function bajarInformePerfilado(soloId) {
  const st = estado(), doc = st.lineas[st.idLinea];
  if (!doc) return;
  const { armarPdfPerfilado } = await import('../pdf-perfilado.js');
  const bytes = await armarPdfPerfilado(doc.linea, doc.registros || [], { autor: (S.perfil && S.perfil.nombre) || '', soloId });
  const reg = soloId && doc.registros.find(r => r.id === soloId);
  toast('Descargado: ' + bajar(bytes, 'Perfilado ' + doc.linea + (reg ? ' - Piquete ' + reg.piquete : ''), 'pdf', 'application/pdf'));
}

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
  main.querySelectorAll('[data-perf-pdf]').forEach(x => {
    const boton = /** @type {HTMLButtonElement} */ (x);
    boton.onclick = async () => {
      const antes = boton.textContent;
      boton.disabled = true; boton.textContent = 'Armando el PDF…';
      try { await bajarInformePerfilado(boton.dataset.perfPdf || ''); }
      catch (err) { toast('No se pudo armar el PDF: ' + err.message, 'error'); }
      boton.disabled = false; boton.textContent = antes;
    };
  });
  main.querySelectorAll('[data-perf-fase]').forEach((x, n) => {
    const boton = /** @type {HTMLElement} */ (x);
    boton.onclick = () => {
      const f = boton.dataset.perfFase || '';
      const reg = ((st.lineas[st.idLinea] || {}).registros || []).find(r => r.id === (main.querySelector('.perf-piquetes [aria-pressed=true]')?.getAttribute('data-perf-piq')));
      const ahora = reg ? fasesElegidas(reg) : [];
      // "Todas" limpia; una fase se suma o se saca; al sacar la última se vuelve a ver todas
      st.fases = !f ? [] : ahora.includes(f) ? ahora.filter(z => z !== f) : [...ahora, f];
      pintar();
      const b = /** @type {HTMLElement|undefined} */ (document.querySelectorAll('[data-perf-fase]')[n]); if (b) b.focus();
    };
  });
  main.querySelectorAll('[data-perf-piq]').forEach(x => {
    const boton = /** @type {HTMLElement} */ (x);
    boton.onclick = () => {
      st.abierto = boton.dataset.perfPiq || ''; pintar();
      const b = /** @type {HTMLElement|null} */ (document.querySelector('.perf-piquetes [aria-pressed=true]')); if (b) b.focus();
    };
  });
}
