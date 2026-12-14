// Mapa de reclamos del portal: líneas y E.T. de Córdoba (geometría del tablero de licencias) con
// los reclamos de poda peligrosa y puntos calientes. Cada tipo de reclamo es una "capa": para sumar
// uno nuevo alcanza con agregar su función en reclamosDe() y su entrada en TIPOS.
import { indiceLineas, indiceEstaciones, norm } from './lineas-mapa.js';

const LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let geoCache = null;

export const TIPOS = {
  poda: { nombre: 'Poda peligrosa', forma: 'rombo' },
  termo: { nombre: 'Puntos calientes', forma: 'circulo' }
};
export const SEVERIDAD = {
  3: { nombre: 'Alta', color: '#C62828', detalle: 'Man. inmediato · Poda muy cerca' },
  2: { nombre: 'Media', color: '#E07B00', detalle: 'Man. programado · Poda cerca o en altura' },
  1: { nombre: 'Baja', color: '#B8960B', detalle: 'Man. preventivo' }
};

/** Carga Leaflet (una sola vez) y la geometría de líneas y E.T. */
export async function cargarRecursos() {
  if (!window.L) {
    await new Promise((ok, mal) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = LEAFLET + 'leaflet.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el mapa. Revisá la conexión.'));
      document.head.appendChild(s);
    });
  }
  if (!geoCache) {
    const r = await fetch('data/geo.json');
    if (!r.ok) throw new Error('No se pudo leer la geometría de las líneas.');
    geoCache = await r.json();
  }
  return geoCache;
}

// ---------------- Datos: reclamos de cada tipo, en un formato común ----------------

/**
 * Junta los reclamos de todas las fuentes en un formato común:
 * { tipo, sev, titulo, detalle, fecha, linea (nombre como viene), et (nombre de E.T.), ref (vano o apoyo), extra }
 */
export function reclamosDe({ tramos, termo }) {
  const out = [];
  const PODA = { 'Poda Muy Cerca': [3, 'Poda muy cerca'], 'Poda Cerca': [2, 'Poda cerca'], 'Poda en Altura': [2, 'Poda en altura'] };
  for (const t of tramos || []) {
    if (!t || t.categoria === 'limpieza') continue;
    for (const v of Object.values(t.vanos || {})) {
      if (!v || v.activo === false || !PODA[v.estado]) continue;
      out.push({ tipo: 'poda', sev: PODA[v.estado][0], titulo: PODA[v.estado][1] + ' · vano ' + v.v,
        detalle: [t.zona, 'Tramo ' + (t.tramoTxt || t.tramo), v.empresa].filter(Boolean).join(' · '),
        fecha: v.fecha || '', linea: t.linea, ref: v.v, extra: { tramoId: t.id } });
    }
  }
  const PRI = { inmediato: 3, programado: 2, preventivo: 1 };
  for (const a of (termo && termo.activos) || []) {
    for (const p of a.pend || []) {
      out.push({ tipo: 'termo', sev: PRI[p.p] || 1,
        titulo: (p.r || 'Punto caliente') + (p.dt != null ? ` · ΔT ${String(p.dt).replace('.', ',')}°` : ''),
        detalle: [p.p ? 'Man. ' + p.p : 'Sin prioridad', p.a && a.tipo === 'linea' ? 'Apoyo/vano ' + p.a : ''].filter(Boolean).join(' · '),
        fecha: p.f || '', linea: a.tipo === 'linea' ? a.nombre : '', et: a.tipo === 'et' ? a.nombre : '', ref: p.a || '',
        extra: { activoId: a.id } });
    }
  }
  return out;
}

// ---------------- Ubicación: línea, E.T. y piquete ----------------

const soloNumeros = partes => { const n = partes.map(x => (x.match(/\d+/) || [''])[0]); return n.every(Boolean) ? n.slice().sort((a, b) => a - b).join('-') : ''; };
const normPiq = s => norm(s).replace(/^(PIQ(UETE)?|APOYO|AP|TORRE)\.?\s*/, '').replace(/\s+/g, '').replace(/^0+(?=\d)/, '');

/**
 * Prepara la ubicación de los reclamos: a qué línea o E.T. del mapa corresponde cada uno y, si se puede,
 * en qué coordenada exacta (piquete de RelevamientoCBA o coordenadas escritas en el reclamo).
 */
export function ubicar(reclamos, geo, piquetesLista) {
  const buscarLinea = indiceLineas(geo.lines.map(l => l.n));
  const buscarEt = indiceEstaciones(geo.stations.map(s => s.n));
  // Piquetes (o vanos) con coordenadas por línea del mapa: "19RT", "2/3", "19 -20"
  const partesDe = t => String(t || '').split(/\s*[-\/]\s*|\s+y\s+/i).map(normPiq).filter(Boolean);
  const piq = new Map();
  for (const txt of piquetesLista || []) {
    const [linea, p, lat, lng] = String(txt).split('|');
    const partes = partesDe(p);
    if (!partes.length) continue;
    const pos = [Number(lat), Number(lng)];
    for (const g of buscarLinea(linea)) {
      piq.set(g + '|' + partes.join('-'), pos);
      if (partes.length === 2) piq.set(g + '|' + partes[1] + '-' + partes[0], pos);
      // también solo con los números ("19/20 rt" sirve para "19RT-20RT")
      const nums = soloNumeros(partes);
      if (nums && !piq.has(g + '|#' + nums)) piq.set(g + '|#' + nums, pos);
    }
  }
  const coordDe = (lineas, ref) => {
    const t = String(ref || '');
    const m = t.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
    if (m) return { p: [Number(m[1]), Number(m[2])], como: 'coordenadas del reclamo' };
    const partes = partesDe(t);
    if (!partes.length) return null;
    // 1) el vano o piquete tal cual figura en el relevamiento
    for (const g of lineas) { const c = piq.get(g + '|' + partes.join('-')); if (c) return { p: c, como: (partes.length > 1 ? 'vano ' : 'piquete ') + t }; }
    const nums = soloNumeros(partes);
    if (nums) for (const g of lineas) { const c = piq.get(g + '|#' + nums); if (c) return { p: c, como: (partes.length > 1 ? 'vano ' : 'piquete ') + t }; }
    // 2) los piquetes de cada extremo del vano (punto medio)
    const hallados = [];
    for (const x of partes) {
      for (const g of lineas) { const c = piq.get(g + '|' + x); if (c) { hallados.push(c); break; } }
    }
    if (!hallados.length) return null;
    if (hallados.length === 1) return { p: hallados[0], como: 'piquete cercano ' + t };
    const a = hallados[0], b = hallados[hallados.length - 1];
    return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], como: 'vano ' + t };
  };
  for (const r of reclamos) {
    if (r.et) {
      const i = buscarEt(r.et);
      r.etIdx = i;
      if (i >= 0) { const [lng, lat] = geo.stations[i].p; r.pos = [lat, lng]; r.como = 'E.T.'; }
    } else {
      r.lineas = buscarLinea(r.linea);
      const c = r.lineas.length ? coordDe(r.lineas, r.ref) : null;
      if (c) { r.pos = c.p; r.como = c.como; }
    }
  }
  return reclamos;
}

// ---------------- Dibujo ----------------

/**
 * Dibuja el mapa en `cont`. opciones: { onSeleccion(sel) } donde sel = { tipo: 'linea'|'et', idx, nombre, reclamos }.
 * Devuelve un controlador { actualizar(reclamos, filtros), seleccionar(sel), destruir() }.
 */
export function crearMapa(cont, geo, opciones = {}) {
  const L = window.L;
  const mapa = L.map(cont, { preferCanvas: true, zoomControl: true, attributionControl: false, minZoom: 6, maxZoom: 18 });
  const rend = L.canvas({ padding: 0.3, tolerance: 6 });
  const bounds = L.latLngBounds([[-35.1, -66.0], [-29.4, -61.7]]);
  mapa.fitBounds(bounds);
  /** @type {(c: number[]) => [number, number]} */
  const ll = c => [c[1], c[0]];
  const conv = g => g.type === 'MultiPolygon' ? g.coordinates.map(p => p.map(r => r.map(ll)))
    : g.type === 'Polygon' ? g.coordinates.map(r => r.map(ll))
    : g.type === 'MultiLineString' ? g.coordinates.map(l => l.map(ll)) : g.coordinates.map(ll);

  // Base: provincia, departamentos, lagos, rutas y localidades
  const base = L.layerGroup().addTo(mapa);
  geo.base.prov.forEach(g => L.polygon(conv(g), { renderer: rend, stroke: false, fillColor: '#F3F1EA', fillOpacity: 1, interactive: false }).addTo(base));
  geo.base.dept.forEach(g => L.polygon(conv(g), { renderer: rend, color: '#D9D5C8', weight: 0.7, fill: false, interactive: false }).addTo(base));
  geo.base.lakes.forEach(g => L.polygon(conv(g), { renderer: rend, stroke: false, fillColor: '#BFD9EC', fillOpacity: 1, interactive: false }).addTo(base));
  geo.base.roads.forEach(r => L.polyline(conv(r.g), { renderer: rend, color: r.t === 'n' ? '#E3CFA8' : '#ECE2CC', weight: r.t === 'n' ? 1.6 : 1, interactive: false }).addTo(base));
  L.polyline(conv(geo.base.provline), { renderer: rend, color: '#9E9A8C', weight: 1.4, interactive: false }).addTo(base);
  const pueblos = L.layerGroup();
  geo.base.towns.forEach(t => L.marker(ll(t.p), { interactive: false, icon: L.divIcon({ className: 'map-pueblo', html: `<span>${t.n}</span>`, iconSize: [0, 0] }) }).addTo(pueblos));
  const zoomPueblos = () => { if (mapa.getZoom() >= 8) pueblos.addTo(mapa); else pueblos.remove(); };
  mapa.on('zoomend', zoomPueblos); zoomPueblos();
  const calles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, opacity: 0.85 });

  // Líneas y estaciones
  const capaLineas = L.layerGroup().addTo(mapa);
  const capaEt = L.layerGroup().addTo(mapa);
  const capaPuntos = L.layerGroup().addTo(mapa);
  const trazos = geo.lines.map((l, i) => {
    const pl = L.polyline(l.g.map(seg => seg.map(ll)), { renderer: rend, color: '#8C9590', weight: l.v === 132 ? 2.4 : 1.6, opacity: 0.9 });
    pl.on('click', () => seleccionar({ tipo: 'linea', idx: i }));
    pl.bindTooltip(l.n, { sticky: true, className: 'map-tip' });
    pl.addTo(capaLineas);
    return pl;
  });
  const ets = geo.stations.map((s, i) => {
    const m = L.circleMarker(ll(s.p), { renderer: rend, radius: s.c ? 3.5 : 4, color: '#5E6863', weight: 1.2, fillColor: '#fff', fillOpacity: 1 });
    m.on('click', () => seleccionar({ tipo: 'et', idx: i }));
    m.bindTooltip(s.n, { className: 'map-tip' });
    m.addTo(capaEt);
    return m;
  });

  let actual = { reclamos: [], porLinea: new Map(), porEt: new Map() };
  let sel = null;

  function avisar() {
    if (!opciones.onSeleccion) return;
    if (!sel) return opciones.onSeleccion(null);
    const nombre = sel.tipo === 'linea' ? geo.lines[sel.idx].n : geo.stations[sel.idx].n;
    const lista = (sel.tipo === 'linea' ? actual.porLinea : actual.porEt).get(sel.idx) || [];
    opciones.onSeleccion({ ...sel, nombre, kv: sel.tipo === 'linea' ? geo.lines[sel.idx].v : null, reclamos: lista });
  }

  function seleccionar(s) {
    sel = s;
    pintar();
    if (s && s.tipo === 'linea') mapa.fitBounds(trazos[s.idx].getBounds(), { maxZoom: 12, padding: [30, 30] });
    else if (s) mapa.setView(ets[s.idx].getLatLng(), Math.max(mapa.getZoom(), 11));
    avisar();
  }

  function pintar() {
    trazos.forEach((pl, i) => {
      const lista = actual.porLinea.get(i);
      const sev = lista && lista.length ? Math.max(...lista.map(r => r.sev)) : 0;
      const elegido = sel && sel.tipo === 'linea' && sel.idx === i;
      pl.setStyle({ color: sev ? SEVERIDAD[sev].color : '#8C9590', weight: (geo.lines[i].v === 132 ? 2.4 : 1.6) + (sev ? 1.6 : 0) + (elegido ? 3 : 0), opacity: elegido || sev ? 1 : 0.75 });
      if (sev || elegido) pl.bringToFront();
    });
    ets.forEach((m, i) => {
      const lista = actual.porEt.get(i);
      const sev = lista && lista.length ? Math.max(...lista.map(r => r.sev)) : 0;
      const elegido = sel && sel.tipo === 'et' && sel.idx === i;
      m.setStyle({ fillColor: sev ? SEVERIDAD[sev].color : '#fff', color: elegido ? '#111' : '#5E6863', weight: elegido ? 3 : 1.2 });
      m.setRadius(sev ? 6 : 4);
      if (sev) m.bringToFront();
    });
  }

  function actualizar(reclamos) {
    capaPuntos.clearLayers();
    const porLinea = new Map(), porEt = new Map();
    for (const r of reclamos) {
      if (r.et && r.etIdx >= 0) { if (!porEt.has(r.etIdx)) porEt.set(r.etIdx, []); porEt.get(r.etIdx).push(r); }
      for (const g of r.lineas || []) { if (!porLinea.has(g)) porLinea.set(g, []); porLinea.get(g).push(r); }
      if (r.pos && !r.et) {
        const color = SEVERIDAD[r.sev].color;
        const icono = L.divIcon({ className: 'map-punto map-' + TIPOS[r.tipo].forma, html: `<i style="--c:${color}"></i>`, iconSize: [16, 16] });
        const mk = L.marker(r.pos, { icon: icono, riseOnHover: true });
        mk.bindTooltip(`<strong>${esc(r.titulo)}</strong><br>${esc(r.detalle)}`, { className: 'map-tip' });
        mk.on('click', () => { const g = (r.lineas || [])[0]; if (g != null) seleccionar({ tipo: 'linea', idx: g }); });
        mk.addTo(capaPuntos);
      }
    }
    actual = { reclamos, porLinea, porEt };
    pintar();
    if (sel) avisar(); // refresca el panel sin mover el mapa
  }

  return {
    actualizar, seleccionar,
    calles(on) { if (on) calles.addTo(mapa).bringToBack(); else calles.remove(); base.eachLayer((/** @type {any} */ l) => l.setStyle && l.setStyle({ fillOpacity: on ? 0.15 : 1 })); },
    encuadrar() { mapa.fitBounds(bounds); },
    destruir() { mapa.remove(); },
    mapa
  };
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
