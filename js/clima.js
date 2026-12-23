// Clima de toda la provincia cruzado con las líneas (desde 1.43.0): cálculos, sin pantalla.
// El pronóstico es de Open-Meteo (modelo, no mediciones), en una grilla de puntos cada 0,4° (unos 40 km).
// Entre punto y punto se interpola; a cada línea se le toma el peor valor a lo largo de su traza.
// Alrededor de la provincia hay otra grilla, mucho más abierta, solo para que el fondo del mapa no quede vacío.

/** @typedef {{lon0: number, lat0: number, paso: number, nx: number, ny: number, desde: number}} Grilla  desde: posición de su primer punto */
/** La provincia y un margen: de acá salen los datos de las líneas. @type {Grilla} */
export const GRILLA = { lon0: -66.2, lat0: -35.2, paso: 0.4, nx: 13, ny: 16, desde: 0 };
/** Los alrededores. @type {Grilla} */
export const LEJOS = { lon0: -76.5, lat0: -42.5, paso: 3.5, nx: 8, ny: 7, desde: GRILLA.nx * GRILLA.ny };
export const HORAS = 48;
/** Desde estas ráfagas (km/h), o con tormenta prevista, la línea se dibuja más gruesa */
export const RAFAGA_FUERTE = 55;

/**
 * @typedef {'raf'|'tor'|'llu'|'tmp'} Capa
 * @typedef {{t: number[], raf: number[][], tor: number[][], llu: number[][], tmp: number[][], u: number[][], v: number[][]}} Clima
 *   t: hora de cada paso (segundos). Lo demás: [paso][punto de la grilla]
 */

/** Colores del mapa de calor, de menos a más */
const CALOR = [[91, 98, 184], [62, 120, 178], [58, 154, 156], [70, 165, 86], [141, 182, 60], [224, 181, 46], [224, 122, 44], [198, 59, 63], [142, 47, 122]];

/** @type {Record<Capa, {nombre: string, lista: string, unidad: string, marcas: number[], colores: number[][]}>} */
export const CAPAS = {
  raf: { nombre: 'Viento', lista: 'Más ráfagas a esta hora', unidad: ' km/h', marcas: [0, 15, 30, 45, 60, 80],
    colores: CALOR },
  tor: { nombre: 'Tormenta', lista: 'Con tormenta prevista a esta hora', unidad: '', marcas: [0, 1],
    colores: [[62, 120, 178], [198, 59, 63]] },
  llu: { nombre: 'Lluvia', lista: 'Más lluvia a esta hora', unidad: ' mm', marcas: [0, 1, 3, 6, 10, 15],
    colores: CALOR },
  tmp: { nombre: 'Temperatura', lista: 'Más calor a esta hora', unidad: '°', marcas: [0, 8, 16, 24, 32, 40],
    colores: CALOR }
};

/** Dirección del pedido: todos los puntos de las dos grillas en una sola consulta */
export function urlClima(horas = HORAS + 6) {
  const lat = [], lon = [];
  for (const g of [GRILLA, LEJOS]) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    lat.push((g.lat0 + j * g.paso).toFixed(1)); lon.push((g.lon0 + i * g.paso).toFixed(1));
  }
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.join(',')}&longitude=${lon.join(',')}`
    + '&hourly=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
    + `&forecast_hours=${horas}&timeformat=unixtime`;
}

/**
 * Pasa la respuesta de Open-Meteo a [paso][punto]. Un dato que falta repite el de la hora anterior.
 * @param {any} json @returns {Clima}
 */
export function leerClima(json) {
  const n = GRILLA.nx * GRILLA.ny + LEJOS.nx * LEJOS.ny;
  if (!Array.isArray(json) || json.length !== n || !json[0].hourly || !json[0].hourly.time.length) throw new Error('El pronóstico llegó incompleto.');
  const t = json[0].hourly.time;
  /** @type {any} */
  const d = { t };
  for (const k of ['raf', 'tor', 'llu', 'tmp', 'u', 'v']) d[k] = t.map(() => new Array(n).fill(0));
  const r = (x, dec = 1) => Math.round(x * 10 ** dec) / 10 ** dec + 0;   // + 0: sin ceros negativos
  json.forEach((p, c) => {
    const h = p.hourly, ant = {};
    const dato = (campo, k) => { const x = h[campo] && h[campo][k]; if (typeof x === 'number') ant[campo] = x; return ant[campo] || 0; };
    t.forEach((_, k) => {
      const vel = dato('wind_speed_10m', k), dir = dato('wind_direction_10m', k) * Math.PI / 180, cod = dato('weather_code', k);
      d.raf[k][c] = r(dato('wind_gusts_10m', k), 0);
      d.tor[k][c] = cod >= 95 && cod <= 99 ? 1 : 0;
      d.llu[k][c] = r(dato('precipitation', k));
      d.tmp[k][c] = r(dato('temperature_2m', k));
      d.u[k][c] = r(-vel * Math.sin(dir));   // la dirección es de dónde viene: va para el otro lado
      d.v[k][c] = r(-vel * Math.cos(dir));
    });
  });
  return d;
}

/** Valor en un lugar, interpolado entre los cuatro puntos que lo rodean (afuera de la grilla, el del borde) */
export function valorEn(paso, lon, lat, grilla = GRILLA) {
  const { lon0, lat0, paso: p, nx, ny, desde } = grilla;
  const x = Math.min(nx - 1, Math.max(0, (lon - lon0) / p)), y = Math.min(ny - 1, Math.max(0, (lat - lat0) / p));
  const i = Math.min(nx - 2, Math.floor(x)), j = Math.min(ny - 2, Math.floor(y)), a = x - i, b = y - j, k = desde + j * nx + i;
  return (paso[k] * (1 - a) + paso[k + 1] * a) * (1 - b) + (paso[k + nx] * (1 - a) + paso[k + nx + 1] * a) * b;
}

/** Como valorEn pero con una curva suave entre puntos (para pintar sin quiebres; no para los datos) */
function valorSuave(paso, lon, lat) {
  const { lon0, lat0, paso: p, nx, ny } = GRILLA;
  const x = Math.min(nx - 1, Math.max(0, (lon - lon0) / p)), y = Math.min(ny - 1, Math.max(0, (lat - lat0) / p));
  const i = Math.min(nx - 2, Math.floor(x)), j = Math.min(ny - 2, Math.floor(y)), a = x - i, b = y - j;
  const cub = (q, r, s, t, f) => r + 0.5 * f * (s - q + f * (2 * q - 5 * r + 4 * s - t + f * (3 * (r - s) + t - q)));
  const en = (u, w) => paso[Math.min(ny - 1, Math.max(0, w)) * nx + Math.min(nx - 1, Math.max(0, u))];
  const fila = w => cub(en(i - 1, w), en(i, w), en(i + 1, w), en(i + 2, w), a);
  return cub(fila(j - 1), fila(j), fila(j + 1), fila(j + 2), b);
}

/** Valor para pintar el mapa: el detallado en la provincia, que pasa de a poco al de los alrededores */
export function valorCampo(paso, lon, lat) {
  const { lon0, lat0, paso: p, nx, ny } = GRILLA;
  const f = Math.max(0, Math.min(1, Math.min(lon - lon0, lon0 + p * (nx - 1) - lon, lat - lat0, lat0 + p * (ny - 1) - lat) / 0.6));
  if (f === 1) return valorSuave(paso, lon, lat);
  const lejos = valorEn(paso, lon, lat, LEJOS);
  return f === 0 ? lejos : lejos + (valorSuave(paso, lon, lat) - lejos) * f;
}

/** Color de un valor: su lugar entre las marcas, llevado a la escala de colores. @param {Capa} capa @returns {number[]} */
export function colorDe(capa, v) {
  const { marcas: m, colores: c } = CAPAS[capa];
  let i = 0;
  while (i < m.length - 2 && v > m[i + 1]) i++;
  const p = (i + Math.min(1, Math.max(0, (v - m[i]) / (m[i + 1] - m[i])))) / (m.length - 1) * (c.length - 1);
  const k = Math.min(c.length - 2, Math.floor(p)), f = p - k;
  return c[k].map((x, j) => Math.round(x + (c[k + 1][j] - x) * f));
}

/** Puntos a lo largo de una traza, uno cada 0,1° como mucho, con los extremos. @param {number[][][]} g */
export function muestrasDe(g) {
  const out = [];
  for (const parte of g) {
    let ant = null;
    parte.forEach((p, k) => {
      if (!ant || k === parte.length - 1 || Math.hypot(p[0] - ant[0], p[1] - ant[1]) >= 0.1) {
        // un tramo recto largo no tiene vértices en el medio: se agregan
        if (ant) { const n = Math.floor(Math.hypot(p[0] - ant[0], p[1] - ant[1]) / 0.2); for (let q = 1; q <= n; q++) out.push([ant[0] + (p[0] - ant[0]) * q / (n + 1), ant[1] + (p[1] - ant[1]) * q / (n + 1)]); }
        out.push(p); ant = p;
      }
    });
  }
  return out;
}

/** El peor valor de cada dato a lo largo de una línea, a una hora. @param {Clima} d @param {number[][]} muestras */
export function climaDeLinea(d, muestras, h) {
  const peor = k => Math.max(...muestras.map(p => valorEn(d[k][h], p[0], p[1])));
  return { raf: Math.round(peor('raf')), tor: peor('tor') >= 0.5, llu: Math.round(peor('llu') * 10) / 10, tmp: Math.round(peor('tmp')) };
}

/** Lo que viene en una línea: la ráfaga máxima y los ratos con tormenta, desde el paso h0 */
export function loQueViene(d, muestras, h0) {
  let max = { v: -1, h: h0 };
  /** @type {[number, number][]} */
  const tormentas = [];
  for (let h = h0; h < Math.min(d.t.length, h0 + HORAS + 1); h++) {
    const c = climaDeLinea(d, muestras, h);
    if (c.raf > max.v) max = { v: c.raf, h };
    if (c.tor) { const u = tormentas[tormentas.length - 1]; if (u && u[1] === h - 1) u[1] = h; else tormentas.push([h, h]); }
  }
  return { max, tormentas };
}

/** Paso que corresponde a este momento (el último que ya empezó) */
export function pasoActual(d, ahora = Date.now()) {
  let h = 0;
  while (h < d.t.length - 1 && d.t[h + 1] * 1000 <= ahora) h++;
  return h;
}

/** "LAT 132 kV E.T. CORDOBA NORTE - E.T. MALVINAS - TRAMO 1 (SUBT.)" → "Cordoba Norte – Malvinas" */
export function nombreCorto(n) {
  const t = String(n).replace(/^LAT\s*\d+\s*KV\s*-?\s*/i, '').replace(/E\.\s?T\.?\s*|\bET\.\s*/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\s*-?\s*TRAMO \d+/i, '').replace(/\s+/g, ' ').trim();
  return t.split(' - ').map(s => s.trim().toLowerCase().replace(/(^|[\s.(])([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(Ii|Iii)\b/g, m => m.toUpperCase()).replace(/ (De|Del) /g, m => m.toLowerCase())).join(' – ');
}
