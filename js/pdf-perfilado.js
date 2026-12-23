// Planilla del perfilado de aisladores: una hoja A4 por piquete con recuadros (datos, lecturas de cada plato,
// un gráfico por fase, observaciones y firmas), pensada para imprimir y archivar. Las lecturas no tienen unidad.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { limpiar } from './pdf.js';
import { ladosPerfilado, resumenPerfilado, escalaPerfilado, tipoCadena, conComa, fechaHoraAR, compararPiquetes, PERFILADO_FASES } from './logica.js';

const W = 595, H = 842, M = 34, CW = W - 2 * M;
const hex = h => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const TINTA = hex('#0F1A16'), SUAVE = hex('#53625C'), LINEA = hex('#C9D3CE'), FUERTE = hex('#86948E'), CAB = hex('#EEF2F0'), VERDE = hex('#0B5D44'), ROJO = hex('#B3261E'), BLANCO = rgb(1, 1, 1);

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
    p.drawText(limpiar(`Generado el ${generado}${opc.autor ? ' por ' + opc.autor : ''} · Portal de Mantenimiento · CBA`), { x: M, y: M - 8, size: 7, font: f, color: SUAVE });
    const der = `Hoja ${i + 1} de ${hojas.length}`;
    p.drawText(der, { x: W - M - f.widthOfTextAtSize(der, 7), y: M - 8, size: 7, font: f, color: SUAVE });
  });
  return doc.save();
}

function hoja(doc, linea, r, max, f, fb, logo) {
  const page = doc.addPage([W, H]);
  const texto = (t, x, y, size, font = f, color = TINTA) => page.drawText(limpiar(String(t)), { x, y, size, font, color });
  const ancho = (t, size, font = f) => font.widthOfTextAtSize(limpiar(String(t)), size);
  const centrado = (t, cx, y, size, font = f, color = TINTA) => texto(t, cx - ancho(t, size, font) / 2, y, size, font, color);
  const derecha = (t, xd, y, size, font = f, color = TINTA) => texto(t, xd - ancho(t, size, font), y, size, font, color);
  const raya = (x1, y1, x2, y2, thickness = .7, color = TINTA) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness });
  const caja = (x, yArriba, w, h, op = {}) => page.drawRectangle({ x, y: yArriba - h, width: w, height: h, borderColor: TINTA, borderWidth: 1, ...op });
  const entra = (t, w, size, font) => { let o = String(t); while (ancho(o, size, font) > w && o.length > 4) o = o.slice(0, -2).trimEnd() + '…'; return o; };
  const envolver = (t, size, font, w) => {
    const out = [];
    limpiar(String(t)).split('\n').forEach(parr => {
      let l = '';
      parr.split(/\s+/).forEach(pal => { const p = l ? l + ' ' + pal : pal; if (!l || font.widthOfTextAtSize(p, size) <= w) l = p; else { out.push(l); l = pal; } });
      out.push(l);
    });
    return out;
  };
  const SEP = 7, BARRA = 17, PAD = 9;
  /** Recuadro numerado, como en la planilla en papel. Devuelve dónde empieza el contenido. */
  const seccion = (titulo, yArriba, alto) => {
    page.drawRectangle({ x: M, y: yArriba - BARRA, width: CW, height: BARRA, color: CAB });
    texto(titulo, M + PAD, yArriba - 12, 9, fb);
    raya(M, yArriba - BARRA, M + CW, yArriba - BARRA);
    caja(M, yArriba, CW, alto);
    return yArriba - BARRA;
  };

  // ---- Encabezado ----
  let y = H - M;
  const AC = 112, HC = 50;
  caja(M, y, CW, HC);
  raya(M + AC, y, M + AC, y - HC); raya(M + CW - AC, y, M + CW - AC, y - HC);
  if (logo) page.drawImage(logo, { x: M + 12, y: y - 39, width: 88, height: 27.5 });
  else centrado('EPEC', M + AC / 2, y - 31, 16, fb, VERDE);
  centrado('Planilla de perfilado de aisladores', W / 2, y - 22, 13.5, fb);
  centrado('Departamento Redes de Alta Tensión', W / 2, y - 36, 9);
  centrado('Piquete', M + CW - AC / 2, y - 15, 8.5);
  const pq = String(r.piquete); let tp = 22; while (ancho(pq, tp, fb) > AC - 12 && tp > 9) tp--;
  centrado(pq, M + CW - AC / 2, y - 38, tp, fb);
  y -= HC + SEP;

  // ---- 1. Datos ----
  const gps = typeof r.lat === 'number' && typeof r.lng === 'number';
  const col = (CW - PAD * 2) / 4;
  const filasDatos = [
    [['Línea', linea, 3], ['Fecha y hora', fechaHoraAR(r.fecha), 1]],
    [['Tipo de cadena', tipoCadena(r.tipo), 1], ['Platos por cadena', r.cant || '', 1], ['Perfilador', r.perfilador, 1], ['Cargó', r.usuario === 'migracion' ? '' : r.usuario, 1]],
    [['División', r.division, 1], ['Jefe de cuadrilla', r.responsable, 1], ['Ubicación', gps ? `${r.lat}, ${r.lng}` : '', 2]]
  ];
  const altoDatos = BARRA + 8 + filasDatos.length * 26;
  let yy = seccion('1. Datos', y, altoDatos) - 13;
  filasDatos.forEach(fila => {
    let x = M + PAD;
    fila.forEach(([k, v, n]) => {
      const w = col * Number(n) - 10;
      texto(k, x, yy, 7.5, f, SUAVE);
      if (v) texto(entra(v, w, 9.5, fb), x, yy - 11, 9.5, fb);
      else raya(x, yy - 13, x + Math.min(w, 110), yy - 13, .5, FUERTE);   // sin dato: una línea para completarlo a mano
      x += col * Number(n);
    });
    yy -= 26;
  });
  y -= altoDatos + SEP;

  // ---- 2. Lecturas ----
  const lados = ladosPerfilado(r);
  const unico = r.modo === 'SS';
  const conInt = lados.some(l => l.cols.some(c => c.cara === 'INT'));
  const cant = r.cant || Math.max(1, ...lados.flatMap(l => l.cols.map(c => r.lect[c.key].length)));
  const nombreLado = l => (unico ? 'Cadena' : 'Lado ' + l.lado + (l.nombre ? ': ' + l.nombre : ''));
  const fila = cant > 10 ? 12.5 : 15;
  if (lados.length) {
    const altoLect = BARRA + 21 + 14 + cant * fila + 10;
    const y2 = seccion('2. Lecturas del perfilador (sin unidad; el plato 1 es el más cercano al conductor)', y, altoLect);
    const gap = 15, wT = (CW - PAD * 2 - gap * (lados.length - 1)) / lados.length;
    lados.forEach((l, i) => tabla(l, M + PAD + i * (wT + gap), y2 - 14, wT));
    y -= altoLect + SEP;
  } else {
    const y2 = seccion('2. Lecturas del perfilador', y, BARRA + 34);
    texto('Este piquete no tiene lecturas cargadas.', M + PAD, y2 - 20, 10, fb, SUAVE);
    y -= BARRA + 34 + SEP;
  }

  // ---- 4 y firmas: se reservan antes, para que los gráficos usen lo que queda ----
  const obs = String(r.obs || '').trim();
  let to = 9, lineasObs = obs ? envolver(obs, to, f, CW - PAD * 2) : [];
  if (lineasObs.length > 8) { to = 7.5; lineasObs = envolver(obs, to, f, CW - PAD * 2); }
  const altoObs = Math.max(BARRA + 34, BARRA + 12 + lineasObs.length * (to + 2.5));
  const yFirmas = M + 30;

  // ---- 3. Gráficos ----
  if (lados.length) {
    const libre = y - (yFirmas + 32) - SEP - altoObs - BARRA - 12 - (conInt ? 11 : 0);
    const altoG = Math.max(62, Math.min(lados.length > 1 ? 145 : 235, libre / lados.length));
    const altoGr = BARRA + 10 + (conInt ? 11 : 0) + altoG * lados.length;
    let y3 = seccion('3. Gráficos', y, altoGr) - 5;
    if (conInt) {
      raya(M + PAD, y3 - 6, M + PAD + 22, y3 - 6, 1.4); texto('Cara externa', M + PAD + 27, y3 - 9, 7.5, f, SUAVE);
      page.drawLine({ start: { x: M + PAD + 90, y: y3 - 6 }, end: { x: M + PAD + 112, y: y3 - 6 }, color: TINTA, thickness: 1.2, dashArray: [3, 2.5] }); texto('Cara interna', M + PAD + 117, y3 - 9, 7.5, f, SUAVE);
      y3 -= 11;
    }
    lados.forEach(l => {
      const g = 11, w = (CW - PAD * 2 - g * 2) / 3;
      PERFILADO_FASES.filter(x => l.cols.some(c => c.fase === x)).forEach((fa, i) =>
        grafico(M + PAD + i * (w + g), y3 - altoG, w, altoG, unico ? 'Fase ' + fa.slice(1) : `Lado ${l.lado}, fase ${fa.slice(1)}`, l.cols.filter(c => c.fase === fa)));
      y3 -= altoG;
    });
    y -= altoGr + SEP;
  }

  // ---- 4. Observaciones (ocupa el lugar que sobra: también sirve para escribir a mano) ----
  const y4 = seccion(`${lados.length ? 4 : 3}. Observaciones`, y, Math.max(altoObs, y - (yFirmas + 32)));
  lineasObs.forEach((l, i) => texto(l, M + PAD, y4 - 12 - i * (to + 2.5), to));

  // ---- Firmas ----
  const wF = (CW - 42) / 3;
  ['Perfiló', 'Revisó', 'Aprobó'].forEach((t, i) => {
    const x = M + i * (wF + 21);
    raya(x, yFirmas, x + wF, yFirmas);
    texto(t + ': firma y aclaración', x, yFirmas - 10, 7.5, f, SUAVE);
  });

  /** Una tabla por lado: un renglón por plato, de la cruceta (arriba) al conductor (abajo). */
  function tabla(l, x, yT, w) {
    const w0 = Math.max(38, w * (l.cols.length > 3 ? .15 : .25)), wc = (w - w0) / l.cols.length;
    texto(entra(nombreLado(l), w, 9.5, fb), x, yT, 9.5, fb);
    let yf = yT - 7;
    const alto = 14 + cant * fila, arriba = yf;
    centrado(l.cols.length > 3 ? 'Plato' : 'Plato N°', x + w0 / 2, yf - 10, 8, fb);
    l.cols.forEach((c, i) => centrado((wc < 48 && conInt ? 'F' : 'Fase ') + c.fase.slice(1) + (conInt ? (c.cara === 'EXT' ? ' ext' : ' int') : ''), x + w0 + wc * (i + .5), yf - 10, 8, fb));
    yf -= 14;
    for (let n = cant; n >= 1; n--) {
      raya(x, yf, x + w, yf);
      const base = yf - fila / 2 - 3.3;
      centrado(String(n), x + w0 / 2, base, 9, fb);
      l.cols.forEach((c, i) => {
        const v = r.lect[c.key][n - 1], hay = typeof v === 'number', cx = x + w0 + wc * (i + .5);
        if (v === 0) page.drawRectangle({ x: cx - wc / 2 + 1.6, y: yf - fila + 1.6, width: wc - 3.2, height: fila - 3.2, borderColor: ROJO, borderWidth: 1.2 });
        centrado(hay ? conComa(v) : '—', cx, base, 9.5, v === 0 ? fb : f, v === 0 ? ROJO : hay ? TINTA : SUAVE);
      });
      yf -= fila;
    }
    caja(x, arriba, w, alto, { borderWidth: .8 });
    for (let i = 0; i < l.cols.length; i++) raya(x + w0 + wc * i, arriba, x + w0 + wc * i, arriba - alto);
  }

  /** Gráfico de una fase, en negro para que se lea igual impreso o fotocopiado. */
  function grafico(x, y1, w, h, titulo, cols) {
    texto(titulo, x, y1 + h - 11, 8.5, fb);
    const izq = x + 15, der = x + w - 2, aba = y1 + 16, arr = y1 + h - (h > 80 ? 30 : 23), aire = 9;
    const X = n => izq + aire + (cant <= 1 ? (der - izq) / 2 - aire : (n - 1) * (der - izq - aire * 2) / (cant - 1));
    const Y = v => aba + (v / max) * (arr - aba);
    const pasos = arr - aba < 34 ? 2 : 4;   // con poco alto, menos divisiones
    for (let i = 0; i <= pasos; i++) {
      const v = max * i / pasos;
      raya(izq, Y(v), der, Y(v), .5, i ? LINEA : FUERTE);
      derecha(conComa(Math.round(v * 1000) / 1000), izq - 4, Y(v) - 2.5, 7, f, SUAVE);
    }
    for (let n = 1; n <= cant; n++) centrado(String(n), X(n), aba - 10, 7, f, SUAVE);
    cols.forEach(c => {
      const interna = c.cara === 'INT', pts = [];
      let antes = null;
      r.lect[c.key].slice(0, cant).forEach((v, i) => {
        if (typeof v !== 'number') { antes = null; return; }   // sin lectura: la curva se corta
        const p = { x: X(i + 1), y: Y(v), v };
        if (antes) page.drawLine({ start: antes, end: p, color: TINTA, thickness: interna ? 1.1 : 1.5, ...(interna ? { dashArray: [3, 2.5] } : {}) });
        antes = p; pts.push(p);
      });
      // Externa: punto lleno. Interna: punto vacío.
      pts.forEach(p => page.drawCircle({ x: p.x, y: p.y, size: 2.3, color: p.v === 0 ? ROJO : interna ? BLANCO : TINTA, borderColor: p.v === 0 ? ROJO : TINTA, borderWidth: interna ? .9 : 0 }));
      // El valor sobre cada punto, cuando hay una sola curva y entra
      if (cols.length === 1 && cant <= 10) pts.forEach(p => centrado(conComa(p.v), p.x + (p.v === 0 ? 7 : 0), p.y + (p.v === 0 ? 1.5 : 5), 7.5, fb, p.v === 0 ? ROJO : TINTA));
    });
  }
}
