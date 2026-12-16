// Puntos calientes, vehículos y mapa de reclamos.
import * as db from '../db.js';
import * as mapaMod from '../mapa.js';
import { fechaAR, PRIORIDAD_TERMO, diasDesde, textoAntiguedad, pendientesTermo, CATEGORIA_VEHICULO, estadoItv, tendenciaDT } from '../logica.js';
import { URL_APP_PODA } from '../config.js';
import { S, esc, puede } from '../nucleo.js';
import { panelMain } from './gestion.js';

// ================= Portal: puntos calientes, vehículos y mapa de reclamos =================

const fechaActualizado = d => {
  const t = d && d.actualizado && (d.actualizado.toDate ? d.actualizado.toDate() : new Date(d.actualizado));
  return t && !isNaN(t) ? t.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
};
const linkHoja = (planilla, gid) => planilla ? `https://docs.google.com/spreadsheets/d/${planilla}/edit${gid != null ? '#gid=' + gid : ''}` : '';
const chip = (txt, color, fondo) => `<span class="chip-portal" style="--c:${color};--f:${fondo}">${esc(txt)}</span>`;
const sinDatosPortal = (que) => `<div class="vacio"><strong>Todavía no hay datos de ${que}</strong><span>Los trae el Apps Script de la planilla APP_Poda (PortalDatos.gs) cada 3 horas. Si recién lo instalaste, ejecutá portalActivar() una vez.</span></div>`;

// ---------------- Puntos calientes (termografía) ----------------

function supTermo(id) {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPortal('termografia', d => { S.termo = d; id ? fichaTermo(id) : pintarTermo(); },
    err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

function pintarTermo() {
  if (!document.getElementById('panel-main')) return;
  const d = S.termo;
  if (!d) return panelMain(sinDatosPortal('termografía'));
  const f = S.termoFiltro || (S.termoFiltro = { q: '', pri: '', tipo: '', resp: '', orden: 'prioridad' });
  const todos = pendientesTermo(d);
  const cuenta = k => todos.filter(x => (x.p.p || '') === k).length;
  const resps = [...new Set(d.activos.map(a => a.resp).filter(Boolean))].sort();
  let lista = todos.filter(x => (!f.pri || (x.p.p || '') === f.pri) && (!f.tipo || x.a.tipo === f.tipo) && (!f.resp || x.a.resp === f.resp)
    && (!f.q || (x.a.nombre + ' ' + x.p.r + ' ' + x.p.a).toLowerCase().includes(f.q.toLowerCase())));
  const ord = { prioridad: (a, b) => PRIORIDAD_TERMO[b.p.p || ''].orden - PRIORIDAD_TERMO[a.p.p || ''].orden || (b.dias ?? -1) - (a.dias ?? -1),
    antiguo: (a, b) => (b.dias ?? -1) - (a.dias ?? -1), dt: (a, b) => (b.p.dt ?? -99) - (a.p.dt ?? -99),
    nombre: (a, b) => a.a.nombre.localeCompare(b.a.nombre, 'es') };
  lista.sort(ord[f.orden] || ord.prioridad);
  const tarjeta = (k) => { const pr = PRIORIDAD_TERMO[k]; return `<button class="kpi-portal ${f.pri === k ? 'activo' : ''}" data-accion="termo-pri" data-valor="${k}" style="--c:${pr.color};--f:${pr.fondo}"><span>${pr.nombre}</span><strong>${cuenta(k)}</strong></button>`; };
  panelMain(`
    <div class="panel-cab"><div><h1>Puntos calientes</h1>
      <p class="gris">Reclamos de termografía pendientes en líneas y E.T., según la planilla RAT - Termografía.${fechaActualizado(d) ? '<br><span class="chico">Actualizado ' + fechaActualizado(d) + '</span>' : ''}</p></div></div>
    <div class="kpis-portal">${['inmediato', 'programado', 'preventivo'].map(tarjeta).join('')}${cuenta('') ? tarjeta('') : ''}</div>
    <div class="av-controles">
      <input type="search" data-filtro-termo="q" placeholder="Buscar línea, E.T. o reclamo" value="${esc(f.q)}">
      <select data-filtro-termo="tipo"><option value="">Líneas y E.T.</option><option value="linea" ${f.tipo === 'linea' ? 'selected' : ''}>Solo líneas</option><option value="et" ${f.tipo === 'et' ? 'selected' : ''}>Solo E.T.</option></select>
      <select data-filtro-termo="resp"><option value="">Todas las zonas</option>${resps.map(r => `<option ${f.resp === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <select data-filtro-termo="orden">
        <option value="prioridad" ${f.orden === 'prioridad' ? 'selected' : ''}>Más urgentes primero</option>
        <option value="antiguo" ${f.orden === 'antiguo' ? 'selected' : ''}>Más antiguos primero</option>
        <option value="dt" ${f.orden === 'dt' ? 'selected' : ''}>Mayor ΔT primero</option>
        <option value="nombre" ${f.orden === 'nombre' ? 'selected' : ''}>Por nombre</option>
      </select>
    </div>
    ${lista.length ? `<div class="lista-portal">${lista.map(({ a, p, dias }) => {
      const pr = PRIORIDAD_TERMO[p.p || ''];
      return `<a class="fila-portal" href="#/sup/termo/${esc(a.id)}">
        ${chip(pr.corto, pr.color, pr.fondo)}
        <div class="fila-portal-txt"><strong>${esc(a.nombre)}</strong>
          <span>${a.tipo === 'linea' && p.a ? 'Apoyo/vano ' + esc(p.a) + ' · ' : ''}${esc(p.r)}</span>
          <span class="chico gris">${[a.resp, p.inf].filter(Boolean).map(esc).join(' · ')}</span></div>
        <div class="fila-portal-num"><strong>${p.dt != null ? 'ΔT ' + String(p.dt).replace('.', ',') + '°' : ''}</strong>
          <span class="chico ${dias != null && dias > 180 ? 'texto-rojo' : 'gris'}">${p.f ? fechaAR(p.f) : 's/fecha'}<br>${textoAntiguedad(dias)}</span></div>
      </a>`; }).join('')}</div>`
    : `<div class="vacio"><strong>${todos.length ? 'Ningún punto caliente coincide con los filtros' : 'No hay puntos calientes pendientes'}</strong></div>`}`);
}

async function fichaTermo(id) {
  if (!document.getElementById('panel-main')) return;
  const d = S.termo;
  const a = d && d.activos.find(x => x.id === id);
  if (S.termoHist && S.termoHist.id === id) return pintarFichaTermo(a, S.termoHist.datos);
  panelMain('<p class="nota">Cargando el historial…</p>');
  try {
    const h = await db.leerHistorial('termo_hist', id);
    S.termoHist = { id, datos: h };
    pintarFichaTermo(a, h);
  } catch (err) { panelMain(`<p class="error">${esc(err.message)}</p>`); }
}

function pintarFichaTermo(a, h) {
  if (!a && !h) return panelMain('<div class="vacio"><strong>No se encontró esa línea o E.T.</strong></div>');
  const nombre = (a && a.nombre) || h.nombre;
  const filas = ((h && h.filas) || []).slice().reverse();
  const pend = filas.filter(x => x.pend);
  const viejo = pend.map(x => diasDesde(x.f)).filter(x => x != null).sort((x, y) => y - x)[0];
  const ult = a && a.ultima;
  panelMain(`
    <a class="volver-portal" href="#/sup/termo">‹ Puntos calientes</a>
    <div class="panel-cab"><div><span class="etiqueta">${(a ? a.tipo : h.tipo) === 'et' ? 'Estación transformadora' : 'Línea'}</span><h1>${esc(nombre)}</h1>
      ${a && (a.mat || a.km || a.resp) ? `<p class="gris">${[a.mat && 'Material ' + a.mat, a.km && a.km + ' km', a.resp && 'Zona ' + a.resp].filter(Boolean).map(esc).join(' · ')}</p>` : ''}</div>
      ${d0(S.termo) ? `<a class="btn btn-secundario" href="${linkHoja(S.termo.planilla, a ? a.gid : h.gid)}" target="_blank" rel="noopener">Abrir hoja en la planilla ↗</a>` : ''}</div>
    <div class="kpis-portal">
      <div class="kpi-portal kpi-fijo"><span>Última inspección</span><strong>${ult ? fechaAR(ult) : 's/fecha'}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Pendientes</span><strong>${pend.length}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Pendiente más antiguo</span><strong class="${viejo > 180 ? 'texto-rojo' : ''}">${viejo != null ? textoAntiguedad(viejo).replace('hace ', '') : '—'}</strong></div>
    </div>
    ${graficoDT(filas)}
    <section class="tarjeta"><h2 class="sub-portal">Historial de relevamientos</h2>
      ${filas.length ? `<ol class="linea-tiempo">${filas.map(x => {
        const pr = PRIORIDAD_TERMO[x.p || ''];
        const estado = x.sn ? '' : x.pend ? chip(pr.corto + ' · pendiente', pr.color, pr.fondo) : chip((x.e || 'Resuelto') + (x.fr ? ' ' + (/^\d{4}-/.test(x.fr) ? fechaAR(x.fr) : x.fr) : ''), '#1E7B4F', '#E3F3EA');
        return `<li class="${x.sn ? 'lt-sn' : ''}"><div class="lt-cab"><strong>${x.f && /^\d{4}-/.test(x.f) ? fechaAR(x.f) : esc(x.f || 's/fecha')}</strong>${estado}</div>
          <div>${x.sn ? 'Sin novedad' : `${x.a ? 'Apoyo/vano ' + esc(x.a) + ' · ' : ''}${esc(x.r)}${x.tr != null && x.tp != null ? ` · ${String(x.tr).replace('.', ',')}° / ${String(x.tp).replace('.', ',')}° (ΔT ${String(x.dt).replace('.', ',')}°)` : ''}`}</div>
          ${x.inf ? `<div class="chico gris">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.inf)} ↗</a>` : esc(x.inf)}</div>` : ''}</li>`; }).join('')}</ol>`
      : '<p class="nota">Sin relevamientos cargados.</p>'}
    </section>`);
}
const d0 = x => !!(x && x.planilla);

const COLORES_DT = ['#1F5FA8', '#E07B00', '#17734A', '#8E44AD', '#C62828', '#00838F', '#6D4C41', '#5E6863'];
const num = x => String(x).replace('.', ',');

/** Tendencia del ΔT de cada punto en el tiempo: gráfico de líneas y tabla (los 8 puntos que más empeoraron). */
function graficoDT(filas) {
  const puntos = tendenciaDT(filas);
  if (!puntos.length) return '';
  const top = puntos.slice(0, 8);
  const W = 760, H = 260, L = 44, R = 16, T = 14, B = 34;
  const ms = f => Date.parse(f + 'T12:00:00');
  const fechas = top.flatMap(p => p.serie.map(s => ms(s.f)));
  let x0 = Math.min(...fechas), x1 = Math.max(...fechas);
  if (x0 === x1) { x0 -= 180 * 864e5; x1 += 180 * 864e5; }
  const yMax = Math.max(10, Math.ceil(Math.max(...top.flatMap(p => p.serie.map(s => s.dt))) / 10) * 10);
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - v / yMax) * (H - T - B);
  const pasoY = yMax <= 40 ? 10 : yMax <= 100 ? 20 : 50;
  const gridY = Array.from({ length: Math.floor(yMax / pasoY) + 1 }, (_, i) => i * pasoY);
  const anios = []; for (let a = new Date(x0).getFullYear(); a <= new Date(x1).getFullYear() + 1; a++) { const t = Date.parse(a + '-01-01T12:00:00'); if (t >= x0 && t <= x1) anios.push([a, t]); }
  const svg = `<svg class="grafico-dt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del ΔT de cada punto">
    ${gridY.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g-grilla"/><text x="${L - 8}" y="${Y(v) + 4}" class="g-eje" text-anchor="end">${v}°</text>`).join('')}
    ${anios.map(([a, t]) => `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}" class="g-grilla g-anio"/><text x="${X(t) + 4}" y="${H - B + 18}" class="g-eje">${a}</text>`).join('')}
    ${top.map((p, i) => { const c = COLORES_DT[i]; const pts = p.serie.map(s => `${X(ms(s.f)).toFixed(1)},${Y(s.dt).toFixed(1)}`);
      return `<g>${pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` : ''}
        ${p.serie.map(s => `<circle cx="${X(ms(s.f)).toFixed(1)}" cy="${Y(s.dt).toFixed(1)}" r="4.5" fill="${c}" stroke="var(--sup)" stroke-width="1.5"><title>${esc(p.punto)} · ${fechaAR(s.f)} · ΔT ${num(s.dt)}°</title></circle>`).join('')}</g>`; }).join('')}
  </svg>`;
  const cambio = p => p.cambio == null ? '<span class="gris">una sola medición</span>'
    : p.cambio > 0 ? `<b class="texto-rojo">+${num(p.cambio)}° (empeoró)</b>` : p.cambio < 0 ? `<b style="color:#17734A">${num(p.cambio)}° (bajó)</b>` : 'igual';
  return `<section class="tarjeta"><h2 class="sub-portal">Evolución del ΔT por punto</h2>
    <p class="chico gris">Cada línea es un apoyo o vano medido en más de una inspección. Arriba, los que más empeoraron.${puntos.length > 8 ? ` Se muestran 8 de ${puntos.length} puntos.` : ''}</p>
    ${svg}
    <div class="tabla-caja"><table class="tabla"><thead><tr><th></th><th>Punto</th><th>Elemento</th><th>Mediciones</th><th>Último ΔT</th><th>Cambio</th></tr></thead><tbody>
      ${top.map((p, i) => `<tr><td><i class="g-marca" style="background:${COLORES_DT[i]}"></i></td><td class="negrita">${esc(p.punto)}</td><td>${esc(p.elemento)}</td>
        <td>${p.serie.length}</td><td>${num(p.ultimo)}° <span class="chico gris">${fechaAR(p.ultimaFecha)}${p.pend ? ' · pendiente' : ''}</span></td><td>${cambio(p)}</td></tr>`).join('')}
    </tbody></table></div></section>`;
}

// ---------------- Vehículos ----------------

function supVehiculos(id) {
  panelMain('<p class="nota">Cargando…</p>');
  S.subs.push(db.escucharPortal('vehiculos', d => { S.veh = d; id ? fichaVehiculo(id) : pintarVehiculos(); },
    err => panelMain(`<p class="error">${esc(err.message)}</p>`)));
}

function pintarVehiculos() {
  if (!document.getElementById('panel-main')) return;
  const d = S.veh;
  if (!d) return panelMain(sinDatosPortal('vehículos'));
  const f = S.vehFiltro || (S.vehFiltro = { q: '', cat: '', tipo: '', grupo: '', rto: '', bajas: false });
  const flota = d.flota.map(v => ({ ...v, r: estadoItv(v) }));
  const activos = flota.filter(v => v.cat !== 'baja');
  const cuenta = c => flota.filter(v => v.cat === c).length;
  const tipos = [...new Set(flota.map(v => v.tipo).filter(Boolean))].sort();
  const grupos = [...new Set(flota.map(v => v.grupo).filter(Boolean))];
  const rtoMal = activos.filter(v => v.r.cat === 'vencida' || v.r.cat === 'no_apto').length;
  const rtoPronto = activos.filter(v => v.r.cat === 'por_vencer').length;
  let lista = flota.filter(v => (f.bajas || f.cat === 'baja' || v.cat !== 'baja') && (!f.cat || v.cat === f.cat) && (!f.tipo || v.tipo === f.tipo)
    && (!f.grupo || v.grupo === f.grupo)
    && (!f.rto || (f.rto === 'mal' ? (v.r.cat === 'vencida' || v.r.cat === 'no_apto') : v.r.cat === f.rto))
    && (!f.q || [v.interno, v.patente, v.modelo, v.asignada, v.ubicacion].join(' ').toLowerCase().includes(f.q.toLowerCase())));
  const kpi = (clave, valor, nombre, color, fondo, accion = 'veh-cat') => `<button class="kpi-portal ${(accion === 'veh-cat' ? f.cat : f.rto) === clave ? 'activo' : ''}" data-accion="${accion}" data-valor="${clave}" style="--c:${color};--f:${fondo}"><span>${nombre}</span><strong>${valor}</strong></button>`;
  const C = CATEGORIA_VEHICULO;
  panelMain(`
    <div class="panel-cab"><div><h1>Vehículos</h1>
      <p class="gris">Estado de la flota según la planilla LISTADO DE VEHÍCULO RAT NUEVO.${fechaActualizado(d) ? '<br><span class="chico">Actualizado ' + fechaActualizado(d) + '</span>' : ''}</p></div>
      <a class="btn btn-secundario" href="${linkHoja(d.planilla)}" target="_blank" rel="noopener">Abrir planilla ↗</a></div>
    <div class="kpis-portal">
      ${kpi('operativo', cuenta('operativo'), C.operativo.nombre, C.operativo.color, C.operativo.fondo)}
      ${kpi('no_operativo', cuenta('no_operativo'), C.no_operativo.nombre, C.no_operativo.color, C.no_operativo.fondo)}
      ${kpi('turno', cuenta('turno'), C.turno.nombre, C.turno.color, C.turno.fondo)}
      ${kpi('mal', rtoMal, 'ITV vencida o no apto', '#C62828', '#FDECEC', 'veh-rto')}
      ${kpi('por_vencer', rtoPronto, 'ITV vence en 30 días', '#B45309', '#FFF3DC', 'veh-rto')}
    </div>
    <div class="av-controles">
      <input type="search" data-filtro-veh="q" placeholder="Buscar interno, patente, modelo o asignado" value="${esc(f.q)}">
      <select data-filtro-veh="tipo"><option value="">Todos los tipos</option>${tipos.map(t => `<option ${f.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select data-filtro-veh="grupo"><option value="">Todos los sectores</option>${grupos.map(t => `<option ${f.grupo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <label class="casilla-chica"><input type="checkbox" data-filtro-veh="bajas" ${f.bajas ? 'checked' : ''}> Mostrar bajas (${cuenta('baja')})</label>
    </div>
    ${lista.length ? `<div class="tabla-caja"><table class="tabla tabla-veh"><thead><tr><th>Interno</th><th>Vehículo</th><th>Asignado / ubicación</th><th>Estado</th><th>ITV</th><th>Última intervención</th></tr></thead>
      <tbody>${lista.map(v => { const c = C[v.cat] || C.sin_dato; return `<tr class="fila-click" data-accion="veh-abrir" data-id="${esc(v.id)}">
        <td class="negrita mono">${esc(v.interno)}<br><span class="chico gris">${esc(v.patente)}</span></td>
        <td>${esc(v.tipo)}<br><span class="chico gris">${esc([v.modelo, v.anio].filter(Boolean).join(' · '))}${v.equipo ? ' · ' + esc(v.equipo) : ''}</span></td>
        <td>${esc(v.asignada || '—')}<br><span class="chico gris">${esc(v.ubicacion)}</span></td>
        <td>${chip(v.estado || c.nombre, c.color, c.fondo)}</td>
        <td>${chip(v.r.texto, v.r.color, v.r.fondo)}${v.r.vto ? `<br><span class="chico gris">${fechaAR(v.r.vto)}</span>` : ''}</td>
        <td class="chico">${v.ultimaInterv ? esc(v.ultimaInterv.motivo) + '<br><span class="gris">' + (/^\d{4}-/.test(v.ultimaInterv.es) ? 'Entregado ' + fechaAR(v.ultimaInterv.es) : /^\d{4}-/.test(v.ultimaInterv.fs) ? 'Fuera de servicio desde ' + fechaAR(v.ultimaInterv.fs) : '') + '</span>' : '<span class="gris">—</span>'}</td>
      </tr>`; }).join('')}</tbody></table></div>`
    : '<div class="vacio"><strong>Ningún vehículo coincide con los filtros</strong></div>'}`);
}

async function fichaVehiculo(id) {
  if (!document.getElementById('panel-main')) return;
  const v = S.veh && S.veh.flota.find(x => x.id === id);
  if (S.vehHist && S.vehHist.id === id) return pintarFichaVehiculo(v, S.vehHist.datos);
  panelMain('<p class="nota">Cargando el historial…</p>');
  try {
    const h = await db.leerHistorial('veh_hist', id);
    S.vehHist = { id, datos: h };
    pintarFichaVehiculo(v, h);
  } catch (err) { panelMain(`<p class="error">${esc(err.message)}</p>`); }
}

// Historial de reparaciones en columnas, como la hoja del vehículo en la planilla (lo más nuevo arriba)
function tablaReparaciones(filas) {
  const f = x => x && /^\d{4}-/.test(x) ? fechaAR(x) : esc(x || '—');
  const hayTotal = filas.some(x => x.total != null);
  return `<div class="tabla-caja"><table class="tabla tabla-rep">
    <thead><tr><th class="num">N°</th><th>Turno</th><th>Fuera de servicio</th><th>Entregado</th><th>Motivo / trabajo realizado</th><th>Taller</th><th>Remito</th><th class="num">Días F/S</th>${hayTotal ? '<th class="num">Días total</th>' : ''}</tr></thead>
    <tbody>${filas.map(x => `<tr${x.es && /^\d{4}-/.test(x.es) ? '' : ' class="fila-abierta"'}>
      <td class="num mono">${esc(x.n)}</td><td class="mono">${f(x.turno)}</td><td class="mono">${f(x.fs)}</td>
      <td class="mono">${x.es && /^\d{4}-/.test(x.es) ? fechaAR(x.es) : '<span class="chico">En taller</span>'}</td>
      <td class="rep-motivo">${esc(x.motivo || '—')}</td><td>${esc(x.taller || '—')}</td>
      <td class="mono">${x.remito && x.remito !== '-' ? esc(x.remito) : '—'}</td>
      <td class="num mono">${x.dias ?? '—'}</td>${hayTotal ? `<td class="num mono">${x.total ?? '—'}</td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}

function pintarFichaVehiculo(v, h) {
  if (!v) return panelMain('<a class="volver-portal" href="#/sup/vehiculos">‹ Vehículos</a><div class="vacio"><strong>No se encontró ese vehículo</strong></div>');
  const c = CATEGORIA_VEHICULO[v.cat] || CATEGORIA_VEHICULO.sin_dato;
  const r = estadoItv(v);
  const filas = ((h && h.filas) || []).slice().reverse();
  const anio = String(new Date().getFullYear());
  const diasAnio = filas.filter(x => String(x.fs || x.es).startsWith(anio)).reduce((s, x) => s + (x.dias || 0), 0);
  const diasTot = filas.reduce((s, x) => s + (x.dias || 0), 0);
  const dato = (t, x) => x ? `<div><span class="chico gris">${t}</span><strong>${esc(x)}</strong></div>` : '';
  panelMain(`
    <a class="volver-portal" href="#/sup/vehiculos">‹ Vehículos</a>
    <div class="panel-cab"><div><span class="etiqueta">${esc(v.tipo)}</span><h1>${esc(v.interno)} · ${esc(v.patente)}</h1>
      <p>${chip(v.estado || c.nombre, c.color, c.fondo)} ${chip('ITV: ' + r.texto, r.color, r.fondo)}</p></div>
      ${S.veh.planilla ? `<a class="btn btn-secundario" href="${linkHoja(S.veh.planilla, v.gid)}" target="_blank" rel="noopener">Abrir hoja del vehículo ↗</a>` : ''}</div>
    <section class="tarjeta datos-veh">
      ${dato('Modelo', [v.marca, v.modelo].filter(Boolean).join(' '))}${dato('Año', v.anio)}${dato('Km / horas', v.km)}
      ${dato('Asignado', v.asignada)}${dato('Ubicación', v.ubicacion)}${dato('Sector', v.grupo)}
      ${dato('Equipo', [v.equipo, v.eqMarca, v.capacidad].filter(Boolean).join(' · '))}${dato('Vence la ITV', v.itvVto ? fechaAR(v.itvVto) : (r.cat === 'no_apto' ? 'Sin fecha cargada en la planilla' : ''))}${dato('Formulario', v.form)}
    </section>
    <div class="kpis-portal">
      <div class="kpi-portal kpi-fijo"><span>Intervenciones</span><strong>${filas.length}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Días fuera de servicio en ${anio}</span><strong>${diasAnio}</strong></div>
      <div class="kpi-portal kpi-fijo"><span>Días fuera de servicio en total</span><strong>${diasTot}</strong></div>
    </div>
    <section class="tarjeta"><h2 class="sub-portal">Historial de reparaciones</h2>
      ${filas.length ? tablaReparaciones(filas) : '<p class="nota">Este vehículo no tiene historial de reparaciones cargado.</p>'}
    </section>`);
}

// ---------------- Mapa de reclamos ----------------

function supMapa() {
  const f = S.mapaFiltro || (S.mapaFiltro = { poda: true, termo: true, sev: { 3: true, 2: true, 1: true }, calles: false });
  panelMain(`
    <div class="panel-cab"><div><h1>Mapa de reclamos</h1>
      <p class="gris">Líneas y estaciones de Córdoba con sus reclamos. Tocá una línea, una E.T. o un punto para ver el detalle.</p></div></div>
    <div class="mapa-filtros">
      ${Object.entries(mapaMod.TIPOS).map(([k, t]) => `<label class="casilla-chica"><input type="checkbox" data-mapa-tipo="${k}" ${f[k] ? 'checked' : ''}> <i class="mapa-icono mapa-${t.forma}"></i>${t.nombre}</label>`).join('')}
      <span class="mapa-sep"></span>
      ${[3, 2, 1].map(s => `<label class="casilla-chica"><input type="checkbox" data-mapa-sev="${s}" ${f.sev[s] ? 'checked' : ''}> <i class="mapa-color" style="background:${mapaMod.SEVERIDAD[s].color}"></i>${mapaMod.SEVERIDAD[s].nombre}</label>`).join('')}
      <span class="mapa-sep"></span>
      <label class="casilla-chica"><input type="checkbox" data-mapa-calles ${f.calles ? 'checked' : ''}> Calles</label>
    </div>
    <div class="mapa-cuerpo"><div id="mapa-reclamos" class="mapa-reclamos"><p class="nota">Cargando el mapa…</p></div><aside id="mapa-panel" class="mapa-panel"></aside></div>
    <p class="chico gris">Severidad: ${[3, 2, 1].map(s => `<b style="color:${mapaMod.SEVERIDAD[s].color}">${mapaMod.SEVERIDAD[s].nombre}</b> ${mapaMod.SEVERIDAD[s].detalle}`).join(' · ')}. Los reclamos se ubican en el piquete exacto cuando está en RelevamientoCBA; si no, figuran en la lista de su línea.</p>`);
  const fuentes = { tramos: null, termo: null, piquetes: null };
  let ctl = null, geo = null;
  const recalcular = () => {
    if (!geo || !ctl || fuentes.tramos == null) return;
    const todos = mapaMod.ubicar(mapaMod.reclamosDe({ tramos: fuentes.tramos, termo: fuentes.termo }), geo, (fuentes.piquetes && fuentes.piquetes.lista) || []);
    S.mapaTodos = todos;
    S.mapaVisibles = todos.filter(r => f[r.tipo] && f.sev[r.sev]);
    ctl.actualizar(S.mapaVisibles);
    if (!S.mapaSel) panelMapaResumen();
  };
  S.mapaRecalcular = recalcular;
  S.mapaSel = null;
  mapaMod.cargarRecursos().then(g => {
    geo = g;
    const cont = document.getElementById('mapa-reclamos');
    if (!cont) return;
    cont.innerHTML = '';
    ctl = mapaMod.crearMapa(cont, geo, { onSeleccion: sel => { S.mapaSel = sel; sel ? panelMapaSeleccion(sel) : panelMapaResumen(); } });
    S.mapaCtl = ctl;
    ctl.calles(f.calles);
    S.subs.push(() => { try { ctl.destruir(); } catch (_) { /* ya no está */ } S.mapaCtl = null; });
    recalcular();
  }).catch(err => { const c = document.getElementById('mapa-reclamos'); if (c) c.innerHTML = `<p class="error">${esc(err.message)}</p>`; });
  const fallo = err => console.warn('mapa', err);
  S.subs.push(db.escucharPodaTramos(t => { fuentes.tramos = puede('peligrosa') || puede('avance') || puede('mapa') ? t : []; recalcular(); }, err => { fuentes.tramos = []; fallo(err); recalcular(); }));
  S.subs.push(db.escucharPortal('termografia', d => { fuentes.termo = d; recalcular(); }, fallo));
  S.subs.push(db.escucharPortal('piquetes', d => { fuentes.piquetes = d; recalcular(); }, fallo));
}

function reclamoHtml(r) {
  const sv = mapaMod.SEVERIDAD[r.sev];
  const accion = r.tipo === 'termo' && r.extra.activoId
    ? `<a href="#/sup/termo/${esc(r.extra.activoId)}">Ver ficha ›</a>`
    : r.tipo === 'poda' && puede('appPoda') ? `<a href="${URL_APP_PODA}#/t/${encodeURIComponent(r.extra.tramoId)}/peligrosa" target="_blank" rel="noopener">Ver en la app de poda ↗</a>` : '';
  return `<li class="mapa-rec" style="--c:${sv.color}">
    <div class="mapa-rec-cab"><i class="mapa-icono mapa-${mapaMod.TIPOS[r.tipo].forma}" style="--c:${sv.color}"></i><strong>${esc(r.titulo)}</strong></div>
    <span class="chico">${esc(r.detalle)}${r.fecha ? ' · ' + fechaAR(r.fecha) : ''}</span>
    <span class="chico gris">${r.pos ? 'Ubicado por ' + esc(r.como) : 'Sin ubicación exacta (el piquete no está en RelevamientoCBA)'}</span>
    ${accion ? `<span class="chico">${accion}</span>` : ''}</li>`;
}

function panelMapaSeleccion(sel) {
  const p = document.getElementById('mapa-panel');
  if (!p) return;
  const porTipo = Object.keys(mapaMod.TIPOS).map(k => [k, sel.reclamos.filter(r => r.tipo === k).sort((a, b) => b.sev - a.sev)]).filter(([, l]) => l.length);
  p.innerHTML = `
    <button class="enlace" data-accion="mapa-cerrar">‹ Volver al resumen</button>
    <span class="etiqueta">${sel.tipo === 'linea' ? 'Línea' + (sel.kv ? ' ' + sel.kv + ' kV' : '') : 'Estación transformadora'}</span>
    <h2 class="sub-portal">${esc(sel.nombre)}</h2>
    ${porTipo.length ? porTipo.map(([k, l]) => `<h3 class="mapa-h3">${mapaMod.TIPOS[k].nombre} · ${l.length}</h3><ul class="mapa-lista">${l.map(reclamoHtml).join('')}</ul>`).join('')
      : '<p class="nota">Sin reclamos con los filtros elegidos.</p>'}`;
}

function panelMapaResumen() {
  const p = document.getElementById('mapa-panel');
  if (!p) return;
  const vis = S.mapaVisibles || [];
  const geo = S.mapaCtl ? true : false;
  if (!geo) { p.innerHTML = ''; return; }
  const ubic = vis.filter(r => r.pos).length;
  const sinLinea = vis.filter(r => r.et ? r.etIdx < 0 : !(r.lineas && r.lineas.length));
  const porLinea = new Map();
  vis.forEach(r => { const k = r.et || r.linea; if (!porLinea.has(k)) porLinea.set(k, { nombre: k, l: [], sel: r.et ? (r.etIdx >= 0 ? { tipo: 'et', idx: r.etIdx } : null) : (r.lineas && r.lineas.length ? { tipo: 'linea', idx: r.lineas[0] } : null) }); porLinea.get(k).l.push(r); });
  const top = [...porLinea.values()].filter(x => x.sel).sort((a, b) => Math.max(...b.l.map(r => r.sev)) - Math.max(...a.l.map(r => r.sev)) || b.l.length - a.l.length).slice(0, 12);
  S.mapaTop = top;
  p.innerHTML = `
    <h2 class="sub-portal">Resumen</h2>
    <div class="mapa-resumen">${Object.entries(mapaMod.TIPOS).map(([k, t]) => `<div><span class="chico gris">${t.nombre}</span><strong>${vis.filter(r => r.tipo === k).length}</strong></div>`).join('')}
      <div><span class="chico gris">En el punto exacto</span><strong>${ubic}</strong></div></div>
    <h3 class="mapa-h3">Líneas y E.T. con reclamos</h3>
    ${top.length ? `<ul class="mapa-top">${top.map((x, i) => { const s = Math.max(...x.l.map(r => r.sev)); return `<li><button class="enlace-fila" data-accion="mapa-ir" data-i="${i}"><i class="mapa-color" style="background:${mapaMod.SEVERIDAD[s].color}"></i><span>${esc(x.nombre)}</span><b>${x.l.length}</b></button></li>`; }).join('')}</ul>` : '<p class="nota">Sin reclamos con los filtros elegidos.</p>'}
    ${sinLinea.length ? `<details class="mapa-sin"><summary>${sinLinea.length} reclamo${sinLinea.length === 1 ? '' : 's'} de líneas que no están en el mapa</summary><ul class="mapa-lista">${sinLinea.map(r => `<li class="chico"><strong>${esc(r.et || r.linea)}</strong><br>${esc(r.titulo)}</li>`).join('')}</ul></details>` : ''}`;
}

export { chip, supTermo, supVehiculos, supMapa, fechaActualizado, linkHoja, pintarTermo, pintarVehiculos };
