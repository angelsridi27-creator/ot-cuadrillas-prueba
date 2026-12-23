// Rayos casi en vivo (desde 1.45.0): descargas eléctricas que detecta el satélite GOES-19 de la NOAA (sensor GLM).
// Son datos públicos: un archivo cada 20 segundos en la nube de Amazon, que el navegador lee directo, sin clave.
// Ojo con lo que significan: junta descargas dentro de la nube y a tierra, ubica con unos kilómetros de error y
// no ve todas. Sirve para ver dónde está la tormenta, no para decir que un rayo pegó en una línea.

const NUBE = 'https://noaa-goes19.s3.amazonaws.com/';
const LECTOR = 'https://cdn.jsdelivr.net/npm/h5wasm@0.7.8/dist/esm/hdf5_hl.js';   // lee el formato de los archivos (netCDF-4)
/** Lo que se puede cambiar en Configuración → Opciones: [por defecto, mínimo, máximo] */
export const AJUSTES = { km: [10, 1, 50], min: [15, 5, 60] };
/**
 * Distancia (km) y tiempo (minutos) guardados; lo que falte o esté fuera de rango queda dentro de los límites.
 * @param {any} c @returns {{km: number, min: number}}
 */
export function ajustesRayos(c) {
  const n = k => { const [d, a, b] = AJUSTES[k], v = Math.round(Number(c && c[k])); return v ? Math.min(b, Math.max(a, v)) : d; };
  return { km: n('km'), min: n('min') };
}
export const CADA_MS = 20000;
/** Zona que se guarda: la provincia y sus alrededores */
const ZONA = { lon: [-70, -58], lat: [-38, -27] };

/** @typedef {{lat: number, lon: number, t: number, cerca?: [number, number][], en?: number}} Rayo  cerca: [línea, km]; en: cuándo destella en el mapa */

const dos = (n, k = 2) => String(n).padStart(k, '0');
/** Carpeta de una hora (UTC): producto/año/día del año/hora/ */
export function carpeta(ms) {
  const d = new Date(ms), a = d.getUTCFullYear();
  return `GLM-L2-LCFA/${a}/${dos(Math.floor((ms - Date.UTC(a, 0, 1)) / 86400000) + 1, 3)}/${dos(d.getUTCHours())}/`;
}
/** Nombre desde el que empiezan los archivos de un momento */
export function claveDesde(ms) {
  const d = new Date(ms), c = carpeta(ms), [, a, dia] = c.split('/');
  return `${c}OR_GLM-L2-LCFA_G19_s${a}${dia}${dos(d.getUTCHours())}${dos(d.getUTCMinutes())}${dos(d.getUTCSeconds())}`;
}
/** Momento en que empieza un archivo, sacado de su nombre (_sAAAADDDHHMMSSd) */
export function horaDeClave(clave) {
  const m = clave.match(/_s(\d{4})(\d{3})(\d{2})(\d{2})(\d{2})/);
  return m ? Date.UTC(+m[1], 0, +m[2], +m[3], +m[4], +m[5]) : 0;
}

/** Archivos que hay desde un momento, del más nuevo al más viejo */
async function listar(desde, ahora) {
  const carpetas = [...new Set([carpeta(desde), carpeta(ahora)])];
  const claves = await Promise.all(carpetas.map(async c => {
    const r = await fetch(`${NUBE}?list-type=2&prefix=${c}&start-after=${claveDesde(Math.max(desde, 0))}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('satélite ' + r.status);
    return [...(await r.text()).matchAll(/<Key>([^<]+\.nc)<\/Key>/g)].map(m => m[1]);
  }));
  return claves.flat().sort((a, b) => horaDeClave(b) - horaDeClave(a));
}

/** @type {Promise<any>|null} */
let lector = null;
const cargarLector = () => lector || (lector = import(LECTOR).then(async h => ({ h, fs: (await h.ready).FS })).catch(e => { lector = null; throw e; }));

/** Baja un archivo y devuelve las descargas de la zona. @returns {Promise<Rayo[]>} */
async function leerArchivo(clave) {
  const { h, fs } = await cargarLector();
  const r = await fetch(NUBE + clave);
  if (!r.ok) throw new Error('satélite ' + r.status);
  const nombre = clave.split('/').pop(), t = horaDeClave(clave);
  fs.writeFile(nombre, new Uint8Array(await r.arrayBuffer()));
  try {
    const f = new h.File(nombre, 'r');
    try {
      const la = f.get('flash_lat').value, lo = f.get('flash_lon').value, cal = f.get('flash_quality_flag'), q = cal ? cal.value : null;
      const out = [];
      for (let i = 0; i < la.length; i++) {
        if (q && Number(q[i]) !== 0) continue;   // el propio satélite la marca como dudosa
        if (la[i] > ZONA.lat[0] && la[i] < ZONA.lat[1] && lo[i] > ZONA.lon[0] && lo[i] < ZONA.lon[1]) out.push({ lat: la[i], lon: lo[i], t });
      }
      return out;
    } finally { f.close(); }
  } finally { fs.unlink(nombre); }
}

const KM_LAT = 111.2;
/** Distancia en km de un punto a una traza (partes de [lon, lat]) */
export function distanciaKm(lat, lon, g) {
  const kx = KM_LAT * Math.cos(lat * Math.PI / 180);
  let min = Infinity;
  for (const parte of g) for (let i = 0; i < parte.length; i++) {
    const bx = (parte[i][0] - lon) * kx, by = (parte[i][1] - lat) * KM_LAT;
    let d = bx * bx + by * by;
    if (i) {
      const ax = (parte[i - 1][0] - lon) * kx, ay = (parte[i - 1][1] - lat) * KM_LAT, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      if (l) { const f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)); d = Math.min(d, (ax + f * dx) ** 2 + (ay + f * dy) ** 2); }
    }
    if (d < min) min = d;
  }
  return Math.sqrt(min);
}

/** Prepara las trazas para buscar rápido qué líneas tiene cerca un punto. @param {number[][][][]} trazas @param {number} radio km */
export function buscadorDeLineas(trazas, radio) {
  const my = radio / 110, mx = radio / 88;   // el radio en grados, con un poco de aire
  const cajas = trazas.map(g => { const p = g.flat(), x = p.map(a => a[0]), y = p.map(a => a[1]); return [Math.min(...x) - mx, Math.max(...x) + mx, Math.min(...y) - my, Math.max(...y) + my]; });
  return (lat, lon) => {
    /** @type {[number, number][]} */
    const out = [];
    cajas.forEach((c, i) => { if (lon >= c[0] && lon <= c[1] && lat >= c[2] && lat <= c[3]) { const km = distanciaKm(lat, lon, trazas[i]); if (km <= radio) out.push([i, km]); } });
    return out;
  };
}

/** Por línea: cuántas descargas tuvo cerca y cuál fue la última. @param {Rayo[]} rayos */
export function resumenPorLinea(rayos) {
  /** @type {Map<number, {n: number, t: number, km: number}>} */
  const m = new Map();
  for (const r of rayos) for (const [i, km] of r.cerca || []) {
    const x = m.get(i);
    if (!x) m.set(i, { n: 1, t: r.t, km });
    else { x.n++; if (r.t > x.t || (r.t === x.t && km < x.km)) { x.t = r.t; x.km = km; } }
  }
  return m;
}

/**
 * Sigue al satélite mientras haga falta. Avisa con cada archivo leído; frena con la pestaña oculta.
 * @param {number[][][][]} trazas
 * @param {{km: number, min: number}} ajustes
 * @param {(estado: {rayos: Rayo[], nuevos: Rayo[], ultimo: number, error: string, cargando: boolean}) => void} alCambiar
 */
export function seguirRayos(trazas, ajustes, alCambiar) {
  const cerca = buscadorDeLineas(trazas, ajustes.km), leidos = new Set();
  /** @type {Rayo[]} */
  let rayos = [];
  let ultimo = 0, reloj, vivo = true, ocupado = false;
  const avisar = (nuevos = [], error = '', cargando = false) => { if (vivo) alCambiar({ rayos, nuevos, ultimo, error, cargando }); };
  async function vuelta() {
    clearTimeout(reloj);
    if (!vivo || ocupado || document.hidden) return;
    ocupado = true;
    try {
      const ahora = Date.now(), desde = ahora - ajustes.min * 60000;
      rayos = rayos.filter(r => r.t >= desde);
      for (const k of leidos) if (horaDeClave(k) < desde - 120000) leidos.delete(k);
      const primera = !ultimo, claves = (await listar(desde, ahora)).filter(k => !leidos.has(k));
      if (!claves.length) avisar();
      // de a 5, primero lo más nuevo: el mapa muestra algo enseguida
      for (let i = 0; i < claves.length && vivo && !document.hidden; i += 5) {
        const tanda = claves.slice(i, i + 5), res = await Promise.allSettled(tanda.map(leerArchivo)), nuevos = [];
        res.forEach((x, k) => { if (x.status === 'fulfilled') { leidos.add(tanda[k]); ultimo = Math.max(ultimo, horaDeClave(tanda[k])); nuevos.push(...x.value); } });
        if (res.every(x => x.status === 'rejected')) throw /** @type {any} */ (res[0]).reason;
        for (const r of nuevos) r.cerca = cerca(r.lat, r.lon);
        rayos = rayos.concat(nuevos);
        avisar(primera ? [] : nuevos, '', i + 5 < claves.length);
      }
    } catch (err) { console.warn('rayos', err); avisar([], 'No se pudo leer el satélite.'); }
    ocupado = false;
    if (vivo) reloj = setTimeout(vuelta, CADA_MS);
  }
  const alVolver = () => { if (!document.hidden) vuelta(); };
  document.addEventListener('visibilitychange', alVolver);
  avisar([], '', true); vuelta();
  return () => { vivo = false; clearTimeout(reloj); document.removeEventListener('visibilitychange', alVolver); };
}
