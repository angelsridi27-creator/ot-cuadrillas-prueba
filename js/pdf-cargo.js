// Informe en PDF de las herramientas que tiene a cargo una persona (o depósito / taller).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Lienzo, ANCHO_PAGINA as W, ALTO_PAGINA as H } from './pdf.js';
import { fechaAR, diasDesde, textoAntiguedad } from './logica.js';

const M = 34, CW = W - 2 * M;
const GRIS = rgb(0.86, 0.86, 0.86);
const GRIS_CLARO = rgb(0.96, 0.96, 0.96);
const GRIS_TEXTO = rgb(0.35, 0.35, 0.35);
const minus = t => { const s = String(t || ''); return s ? s.charAt(0) + s.slice(1).toLowerCase() : ''; };

/**
 * @param {{ lugar: string, grupo: string, lista: any[], emitidoPor?: string }} datos
 * @returns {Promise<Uint8Array>}
 */
export async function generarPdfCargo({ lugar, grupo, lista, emitidoPor = '' }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Herramientas a cargo de ${lugar}`);
  doc.setCreator('Portal de Mantenimiento · CBA');
  const fuentes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique)
  };
  let logo = null;
  try {
    const resp = await fetch(new URL('../icons/logo-epec.png', import.meta.url));
    if (resp.ok) logo = await doc.embedPng(new Uint8Array(await resp.arrayBuffer()));
  } catch (_) { /* sin logo */ }
  const L = new Lienzo(doc, fuentes);
  const hoy = new Date().toISOString().slice(0, 10);

  // columnas: N°, código, herramienta, tipo, estado, desde, movimiento
  /** @type {[string, number, string][]} */
  const cols = [['N°', 24, 'centro'], ['CÓDIGO', 66, 'izq'], ['HERRAMIENTA', 0, 'izq'], ['TIPO', 84, 'izq'], ['ESTADO', 62, 'izq'], ['DESDE', 78, 'izq'], ['MOV.', 40, 'centro']];
  cols[2][1] = CW - cols.reduce((a, c) => a + c[1], 0);
  const xs = []; cols.reduce((x, c) => { xs.push(x); return x + c[1]; }, M);

  const encabezado = primera => {
    let y = M;
    if (primera) {
      L.rect(M, y, CW, 78, { grosor: 0.8 });
      if (logo) {
        const k = Math.min(96 / logo.width, 48 / logo.height);
        L.page.drawImage(logo, { x: M + 10, y: H - y - 15 - logo.height * k, width: logo.width * k, height: logo.height * k });
      } else L.texto('EPEC', M + 10, y + 15, 96, 48, { size: 24, bold: true });
      L.texto('INFORME DE HERRAMIENTAS A CARGO', M + 120, y + 10, CW - 130, 16, { size: 12, bold: true, alinear: 'izq', pad: 0 });
      L.texto('EPEC - Dpto. Redes Alta Tensión · Pañol', M + 120, y + 27, CW - 130, 12, { size: 8.5, alinear: 'izq', pad: 0, color: GRIS_TEXTO });
      L.texto(`Fecha del informe: ${fechaAR(hoy)}${emitidoPor ? '   ·   Emitido por: ' + emitidoPor : ''}`, M + 120, y + 42, CW - 130, 12, { size: 8.5, alinear: 'izq', pad: 0 });
      L.texto(`Total: ${lista.length} herramienta${lista.length === 1 ? '' : 's'} (sin contar las bajas)`, M + 120, y + 56, CW - 130, 12, { size: 8.5, bold: true, alinear: 'izq', pad: 0 });
      y += 86;
      L.rect(M, y, CW, 34, { grosor: 0.8 });
      L.texto('A cargo de:', M + 10, y + 5, 70, 12, { size: 8, bold: true, alinear: 'izq', pad: 0 });
      L.texto(lugar, M + 80, y + 3, CW - 90, 16, { size: 12, bold: true, alinear: 'izq', pad: 0 });
      L.texto(grupo || '', M + 80, y + 19, CW - 90, 11, { size: 8.5, alinear: 'izq', pad: 0, color: GRIS_TEXTO });
      y += 42;
    } else {
      L.texto(`Herramientas a cargo de ${lugar} (continuación)`, M, y, CW, 14, { size: 9, bold: true, alinear: 'izq', pad: 0 });
      y += 18;
    }
    L.rect(M, y, CW, 16, { fill: GRIS, grosor: 0.8 });
    cols.forEach(([t, w, al], i) => L.texto(t, xs[i], y, w, 16, { size: 7, bold: true, alinear: al, pad: 4 }));
    return y + 16;
  };

  const filas = lista.map((h, i) => {
    const dias = h.um && h.um.f ? diasDesde(h.um.f) : null;
    const celdas = [String(i + 1), h.c || '', h.d || '', h.tipo || '', minus(h.e || ''),
      h.um && h.um.f ? `${fechaAR(h.um.f)}\n${textoAntiguedad(dias)}` : '—', h.um && h.um.n ? String(h.um.n) : '—'];
    const n = Math.max(...celdas.map((c, k) => L.envolver(c, fuentes.normal, 8, cols[k][1] - 8).length));
    return { celdas, alto: Math.max(18, n * 9.5 + 7) };
  });

  const ALTO_FIRMAS = 110;
  const LIMITE = H - M - 20;
  let y = encabezado(true);
  filas.forEach((f, k) => {
    if (y + f.alto > LIMITE) { L.nuevaPagina(); y = encabezado(false); }
    if (k % 2 === 1) L.rect(M, y, CW, f.alto, { fill: GRIS_CLARO, borde: false });
    f.celdas.forEach((c, i) => L.texto(c, xs[i], y, cols[i][1], f.alto, { size: 8, bold: i === 1, alinear: cols[i][2], pad: 4, min: 6 }));
    L.linea(M, y + f.alto, M + CW, y + f.alto, GRIS, 0.5);
    y += f.alto;
  });
  if (!filas.length) { L.texto('No tiene herramientas a cargo.', M, y + 6, CW, 16, { size: 9, italic: true }); y += 28; }
  L.linea(M, y, M + CW, y, rgb(0, 0, 0), 0.8);

  // Firmas
  if (y + ALTO_FIRMAS > LIMITE) { L.nuevaPagina(); y = M; }
  y += 66;
  const anchoF = (CW - 60) / 2;
  /** @type {[string, number][]} */ ([['Firma y aclaración de quien tiene a cargo', M], ['Firma y aclaración del responsable del pañol', M + anchoF + 60]]).forEach(([t, x]) => {
    L.linea(x, y, x + anchoF, y, rgb(0, 0, 0), 0.6, [2, 2]);
    L.texto(t, x, y + 3, anchoF, 12, { size: 8, color: GRIS_TEXTO });
  });

  // Pie con número de página
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    L.page = p;
    L.texto(`Portal de Mantenimiento · CBA — Página ${i + 1} de ${paginas.length}`, M, H - M + 6, CW, 12, { size: 7, alinear: 'der', color: GRIS_TEXTO, pad: 0 });
  });
  return doc.save();
}
