// Informe del perfilado de aisladores: una hoja A4 por piquete, con el valor de cada plato (aislador)
// y un gráfico por fase, para que las curvas no queden encimadas. Las lecturas no tienen unidad.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { limpiar } from './pdf.js';
import { ladosPerfilado, resumenPerfilado, escalaPerfilado, tipoCadena, conComa, fechaHoraAR, compararPiquetes, PERFILADO_FASES } from './logica.js';

const W = 595, H = 842, M = 36, CW = W - 2 * M;
const hex = h => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const TINTA = hex('#0F1A16'), SUAVE = hex('#53625C'), LINEA = hex('#D3DCD8'), FUERTE = hex('#86948E'), CAB = hex('#EEF2F0'), VERDE = hex('#0B5D44'), ROJO = hex('#B3261E'), BLANCO = rgb(1, 1, 1);
const COLOR = { F1: hex('#1F5FA8'), F2: hex('#C2570C'), F3: hex('#16855F') };
// Fondo de cada valor: de blanco a verde medio, siempre legible con texto oscuro (también impreso en blanco y negro)
const tono = t => rgb(1 - t * .47, 1 - t * .22, 1 - t * .34);

/**
 * @param {string} linea
 * @param {any[]} registros  todos los piquetes de la línea (de ahí sale la escala, igual en todas las hojas)
 * @param {{autor?: string, soloId?: string}} [opc]  soloId: arma solo la hoja de ese piquete
 * @returns {Promise<Uint8Array>}
 */
export async function armarPdfPerfilado(linea, registros, opc = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle('Perfilado de aisladores - ' + linea);
  doc.setCreator('Portal de Mantenimiento · CBA');
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo = null;
  try {
    const r = await fetch(new URL('../icons/logo-epec.png', import.meta.url));
    if (r.ok) logo = await doc.embedPng(await r.arrayBuffer());
  } catch (_) { /* sin logo: el informe sale igual */ }
  const max = escalaPerfilado(Math.max(0, ...registros.map(r => resumenPerfilado(r).maximo || 0)));
  registros.filter(r => !opc.soloId || r.id === opc.soloId)
    .sort((a, b) => compararPiquetes(a.piquete, b.piquete))
    .forEach(r => hoja(doc, linea, r, max, f, fb, logo));

  const generado = new Date().toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const hojas = doc.getPages();
  hojas.forEach((p, i) => {
    p.drawRectangle({ x: M, y: M - 6, width: 36, height: 2, color: VERDE });
    p.drawText(limpiar(`Generado el ${generado}${opc.autor ? ' por ' + opc.autor : ''} · Portal de Mantenimiento · CBA`), { x: M, y: M - 18, size: 7, font: f, color: SUAVE });
    const der = `Hoja ${i + 1} de ${hojas.length}`;
    p.drawText(der, { x: W - M - f.widthOfTextAtSize(der, 7), y: M - 18, size: 7, font: f, color: SUAVE });
  });
  return doc.save();
}

function hoja(doc, linea, r, max, f, fb, logo) {
  const page = doc.addPage([W, H]);
  const texto = (t, x, y, size, font = f, color = TINTA) => page.drawText(limpiar(String(t)), { x, y, size, font, color });
  const ancho = (t, size, font = f) => font.widthOfTextAtSize(limpiar(String(t)), size);
  const centrado = (t, cx, y, size, font = f, color = TINTA) => texto(t, cx - ancho(t, size, font) / 2, y, size, font, color);
  const derecha = (t, xd, y, size, font = f, color = TINTA) => texto(t, xd - ancho(t, size, font), y, size, font, color);
  const linea_ = (x1, y1, x2, y2, color = LINEA, thickness = .6) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness });
  const envolver = (t, size, font, w) => {
    const out = [];
    limpiar(String(t)).split('\n').forEach(parr => {
      let l = '';
      parr.split(/\s+/).forEach(pal => { const p = l ? l + ' ' + pal : pal; if (!l || font.widthOfTextAtSize(p, size) <= w) l = p; else { out.push(l); l = pal; } });
      out.push(l);
    });
    return out;
  };

  // ---- Encabezado ----
  let y = H - M;
  if (logo) page.drawImage(logo, { x: M, y: y - 28, width: 90, height: 28 });
  const xt = logo ? M + 104 : M;
  texto('Perfilado de aisladores', xt, y - 12, 14, fb);
  texto('Departamento Redes de Alta Tensión', xt, y - 25, 8.5, f, SUAVE);
  derecha('Piquete ' + r.piquete, W - M, y - 18, 20, fb, VERDE);
  y -= 38;
  linea_(M, y, W - M, y, VERDE, 1.4);
  y -= 16;
  envolver(linea, 11, fb, CW).forEach(l => { texto(l, M, y, 11, fb); y -= 14; });

  // ---- Datos del perfilado ----
  const gps = typeof r.lat === 'number' && typeof r.lng === 'number';
  const datos = [['Fecha', fechaHoraAR(r.fecha)], ['Cadena', tipoCadena(r.tipo)], ['Aisladores por cadena', r.cant], ['Perfilador', r.perfilador],
    ['División', r.division], ['Jefe de cuadrilla', r.responsable], ['Cargó', r.usuario === 'migracion' ? '' : r.usuario], ['Ubicación', gps ? `${r.lat}, ${r.lng}` : '']].filter(d => d[1]);
  y -= 6;
  const porFila = datos.length === 5 ? 5 : 4;
  datos.forEach(([k, v], i) => {
    const x = M + (i % porFila) * (CW / porFila);
    if (i && i % porFila === 0) y -= 26;
    texto(k, x, y, 7.5, f, SUAVE);
    texto(envolver(v, 9, fb, 400)[0], x, y - 11, 9, fb);
  });
  y -= 28;

  const lados = ladosPerfilado(r);
  const obs = String(r.obs || '').trim();
  const lineasObs = obs ? envolver(obs, 8.5, f, CW - 16) : [];
  const altoObs = lineasObs.length ? lineasObs.length * 11 + 26 : 0;
  if (!lados.length) {
    page.drawRectangle({ x: M, y: y - 40, width: CW, height: 40, color: CAB });
    centrado('Este piquete no tiene lecturas cargadas.', W / 2, y - 24, 10, fb, SUAVE);
    y -= 56;
  } else y = tabla(y) - 14;

  // ---- Observaciones ----
  if (lineasObs.length) {
    page.drawRectangle({ x: M, y: y - altoObs + 8, width: CW, height: altoObs - 8, color: CAB });
    texto('Observaciones', M + 8, y - 12, 8, fb, SUAVE);
    lineasObs.forEach((l, i) => texto(l, M + 8, y - 24 - i * 11, 8.5));
    y -= altoObs + 6;
  }
  if (lados.length) graficos(y);

  /** Valores de cada aislador: una fila por plato, de la cruceta (arriba) al conductor (abajo). */
  function tabla(y0) {
    const cols = lados.flatMap(l => l.cols.map(c => ({ ...c, lado: l.lado })));
    const cant = r.cant || Math.max(...cols.map(c => r.lect[c.key].length));
    const conInt = cols.some(c => c.cara === 'INT');
    const unico = r.modo === 'SS';
    const a0 = 74, sep = lados.length > 1 ? 8 : 0, aw = Math.min(96, (CW - a0 - sep) / cols.length), fila = cant > 10 ? 14 : 16.5;
    let yy = y0;
    texto('Valor de cada plato', M, yy - 4, 11, fb);
    derecha('Lecturas del perfilador, sin unidad', M + CW, yy - 4, 8, f, SUAVE);
    yy -= 12;
    const xDe = i => M + a0 + i * aw + (cols[i].lado === 'B' && lados.length > 1 ? sep : 0);
    const xFin = xDe(cols.length - 1) + aw;
    // Lados
    if (!unico) {
      let i = 0;
      lados.forEach(l => {
        const x = xDe(i), w = l.cols.length * aw;
        page.drawRectangle({ x, y: yy - 16, width: w, height: 16, color: VERDE });
        let t = 'Lado ' + l.lado + (l.nombre ? ' · ' + l.nombre : '');
        while (ancho(t, 8.5, fb) > w - 6 && t.length > 6) t = t.slice(0, -2).trimEnd() + '…';
        centrado(t, x + w / 2, yy - 11, 8.5, fb, BLANCO);
        i += l.cols.length;
      });
      yy -= 16;
    }
    page.drawRectangle({ x: M, y: yy - 16, width: xFin - M, height: 16, color: CAB });
    texto('Aislador N°', M + 6, yy - 11, 8, fb, SUAVE);
    cols.forEach((c, i) => {
      const t = (conInt && aw < 60 ? 'F' : 'Fase ') + c.fase.slice(1) + (conInt ? (c.cara === 'EXT' ? ' ext' : ' int') : '');
      centrado(t, xDe(i) + aw / 2, yy - 11, 8, fb, COLOR[c.fase]);
    });
    yy -= 16;
    const base = fila / 2 + 3;
    for (let n = cant; n >= 1; n--) {
      texto(String(n), M + 6, yy - base, 9, fb);
      if (n === cant) texto('cruceta', M + 24, yy - base, 7, f, SUAVE);
      if (n === 1) texto('conductor', M + 24, yy - base, 7, f, SUAVE);
      cols.forEach((c, i) => {
        const v = r.lect[c.key][n - 1], hay = typeof v === 'number', x = xDe(i);
        if (hay && v > 0) page.drawRectangle({ x: x + .7, y: yy - fila + .7, width: aw - 1.4, height: fila - 1.4, color: tono(Math.min(1, v / max)) });
        if (v === 0) page.drawRectangle({ x: x + 1.3, y: yy - fila + 1.3, width: aw - 2.6, height: fila - 2.6, borderColor: ROJO, borderWidth: 1.2, color: BLANCO });
        centrado(hay ? conComa(v) : '—', x + aw / 2, yy - base, 9.5, hay ? fb : f, v === 0 ? ROJO : hay ? TINTA : SUAVE);
      });
      yy -= fila;
      linea_(M, yy, M + a0 - 4, yy);
    }
    linea_(M, yy, xFin, yy, FUERTE, .8);
    ['Mínima', 'Máxima'].forEach(t => {
      const fn = t === 'Mínima' ? Math.min : Math.max;
      texto(t, M + 6, yy - 10, 8, f, SUAVE);
      cols.forEach((c, i) => { const vs = r.lect[c.key].filter(v => typeof v === 'number'); centrado(conComa(fn(...vs)), xDe(i) + aw / 2, yy - 10, 8.5, f, SUAVE); });
      yy -= 13;
    });
    return yy;
  }

  /** Un gráfico por fase en cada lado, todos con la misma escala. Con un solo lado, además las fases juntas. */
  function graficos(y0) {
    const conInt = lados.some(l => l.cols.some(c => c.cara === 'INT'));
    texto('Gráficos', M, y0 - 8, 11, fb);
    if (conInt) {
      const x = M + CW - 150;
      linea_(x, y0 - 5, x + 20, y0 - 5, SUAVE, 1.4); texto('Cara externa', x + 24, y0 - 8, 8, f, SUAVE);
      page.drawLine({ start: { x: x + 82, y: y0 - 5 }, end: { x: x + 102, y: y0 - 5 }, color: SUAVE, thickness: 1.4, dashArray: [4, 3] }); texto('Cara interna', x + 106, y0 - 8, 8, f, SUAVE);
    }
    let yy = y0 - 18;
    const juntas = lados.length === 1 && new Set(lados[0].cols.map(c => c.fase)).size > 1;
    const filas = lados.length + (juntas ? 1 : 0);
    const alto = Math.min(225, (yy - M - 8) / filas - 6);
    lados.forEach(l => {
      const fases = PERFILADO_FASES.filter(x => l.cols.some(c => c.fase === x)), gap = 12, w = (CW - gap * 2) / 3;
      const lado = r.modo === 'SS' ? '' : 'Lado ' + l.lado + (l.nombre ? ' · ' + l.nombre : '') + ' · ';
      fases.forEach((fa, i) => grafico(M + i * (w + gap), yy - alto, w, alto, lado + 'Fase ' + fa.slice(1), l.cols.filter(c => c.fase === fa), COLOR[fa]));
      yy -= alto + 6;
    });
    if (juntas) grafico(M, yy - alto, CW, alto, 'Las fases juntas', lados[0].cols, TINTA, true);
  }

  function grafico(x, y1, w, h, titulo, cols, color, leyenda = false) {
    let t = titulo;
    while (ancho(t, 8.5, fb) > w - 4 && t.length > 8) t = t.slice(0, -2).trimEnd() + '…';
    texto(t, x, y1 + h - 11, 8.5, fb, color);
    if (leyenda) {
      let xl = x + w;
      [...new Set(cols.map(c => c.fase))].reverse().forEach(fa => { const n = 'Fase ' + fa.slice(1); xl -= ancho(n, 8) ; texto(n, xl, y1 + h - 11, 8); xl -= 11; marca(fa, xl + 3, y1 + h - 8); xl -= 10; });
    }
    const izq = x + 18, der = x + w - 2, aba = y1 + 26, arr = y1 + h - 29, aire = 9;
    const cant = r.cant || Math.max(...cols.map(c => r.lect[c.key].length));
    const X = n => izq + aire + (cant <= 1 ? (der - izq) / 2 - aire : (n - 1) * (der - izq - aire * 2) / (cant - 1));
    const Y = v => aba + (v / max) * (arr - aba);
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4;
      linea_(izq, Y(v), der, Y(v), i ? LINEA : FUERTE, .5);
      derecha(conComa(Math.round(v * 1000) / 1000), izq - 4, Y(v) - 2.5, 7, f, SUAVE);
    }
    for (let n = 1; n <= cant; n++) centrado(String(n), X(n), aba - 10, 7, f, SUAVE);
    centrado('Aislador N° (1 = junto al conductor)', (izq + der) / 2, aba - 20, 6.5, f, SUAVE);
    cols.forEach(c => {
      const corre = leyenda ? (Number(c.fase.slice(1)) - 2) * 3 : 0;
      let antes = null;
      const pts = [];
      r.lect[c.key].slice(0, cant).forEach((v, i) => {
        if (typeof v !== 'number') { antes = null; return; }   // sin lectura: la curva se corta
        const p = { x: X(i + 1) + corre, y: Y(v), v, arriba: false };
        if (antes) page.drawLine({ start: antes, end: p, color: COLOR[c.fase], thickness: 1.5, ...(c.cara === 'INT' ? { dashArray: [4, 3] } : {}) });
        antes = p; pts.push(p);
      });
      pts.forEach(p => marca(c.fase, p.x, p.y, p.v === 0 ? ROJO : undefined));
      // El valor sobre cada punto, cuando hay una sola curva y entra
      if (cols.length === 1 && cant <= 10) pts.forEach(p => centrado(conComa(p.v), p.x - (p.v === 0 ? 6 : 0), p.y + (p.v === 0 ? 3 : 5.5), 7, fb, p.v === 0 ? ROJO : TINTA));
    });
  }

  /** Círculo, cuadrado o triángulo según la fase (se distinguen también en blanco y negro). */
  function marca(fase, x, y, color = COLOR[fase]) {
    if (fase === 'F1') page.drawCircle({ x, y, size: 2.4, color });
    else if (fase === 'F2') page.drawRectangle({ x: x - 2.2, y: y - 2.2, width: 4.4, height: 4.4, color });
    else page.drawSvgPath('M0 -3 L2.9 2.2 L-2.9 2.2 Z', { x, y, color, borderWidth: 0 });
  }
}
