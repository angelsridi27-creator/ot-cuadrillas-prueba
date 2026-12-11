// Reconoce una línea escrita de cualquier forma y la relaciona con la geometría del mapa.
const ABREV = { VA: 'VILLA', VDA: 'VILLA', CNEL: 'CORONEL', GRAL: 'GENERAL', STA: 'SANTA', STO: 'SANTO', NVA: 'NUEVA', NVO: 'NUEVO',
  CBA: 'CORDOBA', PTE: 'PRESIDENTE', S: 'SAN', R: 'RODRIGUEZ', M: 'MERCADO', J: 'JUSTINIANO', A: 'ARROYO', V: 'VILLA' };
const SIN = { INTERFABRICAS: 'INTERFABRICA', BOUWER: 'BOWER', MERCADOABASTO: 'ABASTO', MERCADODEABASTO: 'ABASTO', RODRIGUEZDELBUSTO: 'RODRIGUEZDELBUSTO',
  CORDOBANORTE: 'NORTE', CORDOBAESTE: 'ESTE', CORDOBACENTRO: 'CENTRO', CORDOBASUR: 'SUR', CORDOBAOESTE: 'OESTE', NUEVACORDOBA: 'NUEVACORDOBA',
  GENERALPAZ: 'GENERALPAZ', TOTORALNUEVA: 'NUEVATOTORAL', VILLATOTORALNUEVA: 'NUEVATOTORAL', VILLADELTORALNUEVA: 'NUEVATOTORAL', VILLADELTOTORALNUEVA: 'NUEVATOTORAL',
  VILLADELTOTORAL: 'TOTORAL', VILLATOTORAL: 'TOTORAL', TOTORALVIEJA: 'TOTORAL', AFISACORDOBA: 'AFISA', CANTERASQUILPO: 'QUILPO', LOSCERRILLO: 'CERRILLO',
  LOSCERRILLOS: 'CERRILLO', JUSTINIANOPOSSE: 'JUSTINIANOPOSSE', JPOSSE: 'JUSTINIANOPOSSE', MONTECRISTO: 'MONTECRISTO' };
const ROMANOS = { I: 'PRIMERO', II: 'SEGUNDO', III: 'TERCERO', IV: 'CUARTO' };
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Extremos de una línea ya normalizados (ej. ["RODRIGUEZDELBUSTO", "VILLAALLENDE"]) y su tensión. */
export function partesLinea(nombre) {
  let t = norm(nombre).replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"/g, ' ');
  const mkv = t.match(/(\d{2,3})\s*KV/) || t.match(/\b(66|132)\s*$/);
  const kv = mkv ? Number(mkv[1]) : 0;
  t = t.replace(/\bLAT\b/g, ' ').replace(/(\d{2,3})\s*KV/g, ' ').replace(/\b(66|132)\s*$/, ' ')
    .replace(/\bTRAMO\s*\d+\b/g, ' ').replace(/\b(SUBT|SUBTERRANEO|AEREO)\b\.?/g, ' ')
    .replace(/E\s*\.\s*T\s*\.?/g, ' ').replace(/\bET\b\.?/g, ' ');
  if (!/[-–\/]/.test(t)) t = t.replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 - ');
  const ext = t.split(/\s*[-–]\s*|\s+\/\s+/).map(e => {
    let w = e.replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean);
    w = w.map((x, i) => (ABREV[x] && (x.length > 1 || i === 0)) ? ABREV[x] : x);
    if (w.length >= 2 && w[w.length - 2] === 'RIO' && ROMANOS[w[w.length - 1]]) w[w.length - 1] = ROMANOS[w[w.length - 1]];
    let c = w.join('').replace(/[^A-Z0-9]/g, '');
    return SIN[c] || c;
  }).filter(Boolean);
  return { kv, ext };
}

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m + n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const sinEdad = s => s.replace(/(NUEVA|NUEVO|VIEJA|VIEJO)$/, '');
/** Parecido entre dos extremos: 1 = igual. */
const SUFIJO = /^(.{4,}?)(I{1,3}|IV|\d+)$/;
function parecido(a, b) {
  if (a === b) return 1;
  // REOLIN I y REOLIN II (o PILAR 1 y PILAR 2) son líneas distintas
  const sa = a.match(SUFIJO), sb = b.match(SUFIJO);
  if (sa && sb && sa[2] !== sb[2] && (sa[1] === sb[1] || sa[1] + sa[2] === sb[1] || sb[1] + sb[2] === sa[1])) return 0;
  const a2 = sinEdad(a), b2 = sinEdad(b);
  if (a2 === b2 && a2.length >= 4) return 0.95;
  const [c, l] = a.length < b.length ? [a, b] : [b, a];
  if (c.length >= 5 && l.includes(c) && c.length / l.length >= 0.6) return 0.9;
  return 1 - lev(a2, b2) / Math.max(a2.length, b2.length);
}

/**
 * Índice de las líneas del mapa. Devuelve buscar(nombre) -> [índices de geometría] (puede haber
 * varias piezas: tramo aéreo y subterráneo), o [] si no se reconoce.
 */
export function indiceLineas(nombresGeo) {
  const geo = nombresGeo.map((n, i) => ({ i, ...partesLinea(n) })).filter(g => g.ext.length >= 2);
  const cache = new Map();
  return function buscar(nombre) {
    if (cache.has(nombre)) return cache.get(nombre);
    const p = partesLinea(nombre);
    let res = [];
    if (p.ext.length >= 2) {
      const [a, b] = p.ext;
      const puntajes = geo.filter(g => !p.kv || !g.kv || g.kv === p.kv).map(g => {
        const [x, y] = g.ext;
        const s = Math.max(Math.min(parecido(a, x), parecido(b, y)), Math.min(parecido(a, y), parecido(b, x)));
        return { i: g.i, s, n: '' };
      }).filter(z => z.s >= 0.8);
      if (puntajes.length) {
        const mejor = Math.max(...puntajes.map(z => z.s));
        res = puntajes.filter(z => z.s >= mejor - 0.001).map(z => z.i);
      }
    }
    cache.set(nombre, res);
    return res;
  };
}

/** Nombre de una estación transformadora, normalizado ("E.T. Alta Gracia norte" -> "ALTAGRACIANORTE"). */
export function claveEstacion(nombre) {
  let t = norm(nombre).replace(/\([^)]*\)/g, ' ').replace(/E\s*\.\s*T\s*\.?/g, ' ').replace(/\bET\b\.?/g, ' ').replace(/\bS\s*E\b\.?/g, ' ');
  let w = t.replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean).map((x, i) => (ABREV[x] && (x.length > 1 || i === 0)) ? ABREV[x] : x);
  if (w.length >= 2 && w[w.length - 2] === 'RIO' && ROMANOS[w[w.length - 1]]) w[w.length - 1] = ROMANOS[w[w.length - 1]];
  const c = w.join('').replace(/[^A-Z0-9]/g, '');
  return SIN[c] || c;
}
/** Índice de estaciones del mapa: buscar(nombre) -> índice o -1. */
export function indiceEstaciones(nombresGeo) {
  const geo = nombresGeo.map((n, i) => ({ i, c: claveEstacion(n) }));
  return function buscar(nombre) {
    const c = claveEstacion(nombre);
    if (!c) return -1;
    let mejor = -1, ms = 0;
    for (const g of geo) { const s = parecido(c, g.c); if (s > ms) { ms = s; mejor = g.i; } }
    return ms >= 0.85 ? mejor : -1;
  };
}
