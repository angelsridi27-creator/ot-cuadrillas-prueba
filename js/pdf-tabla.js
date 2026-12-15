// Cualquier tabla del panel como PDF (desde 1.30.0): A4 apaisado, encabezado repetido en cada hoja.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { limpiar } from './pdf.js';

const W = 842, H = 595, M = 30, CW = W - 2 * M;
const GRIS = rgb(0.86, 0.88, 0.87), CLARO = rgb(0.965, 0.97, 0.968), TEXTO = rgb(0.06, 0.1, 0.09), SUAVE = rgb(0.33, 0.38, 0.36);
const VERDE = rgb(0.043, 0.365, 0.267);

/**
 * @param {string} titulo
 * @param {string[]} encabezados
 * @param {string[][]} filas
 * @returns {Promise<Uint8Array>}
 */
export async function armarPdfTabla(titulo, encabezados, filas) {
  const doc = await PDFDocument.create();
  doc.setTitle(titulo);
  doc.setCreator('Portal de Mantenimiento · CBA');
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const T = 7.5, HT = 7, LH = 9.5, PAD = 4;
  const n = encabezados.length || (filas[0] || []).length;
  const enc = Array.from({ length: n }, (_, i) => limpiar(encabezados[i] || ''));
  const datos = filas.map(r => Array.from({ length: n }, (_, i) => limpiar(r[i] || '')));

  // Ancho de cada columna según lo que ocupa su texto (con mínimo y máximo), escalado al ancho de la hoja
  const largo = i => Math.min(220, Math.max(fb.widthOfTextAtSize(enc[i], HT), ...datos.slice(0, 300).map(r => f.widthOfTextAtSize(r[i].split('\n')[0], T)), 24) + 2 * PAD);
  const base = enc.map((_, i) => largo(i));
  const total = base.reduce((a, b) => a + b, 0);
  const anchos = base.map(w => w * CW / total);

  const envolver = (texto, fuente, size, ancho) => {
    const out = [];
    String(texto).split('\n').forEach(parrafo => {
      let linea = '';
      parrafo.split(/\s+/).forEach(pal => {
        const prueba = linea ? linea + ' ' + pal : pal;
        if (fuente.widthOfTextAtSize(prueba, size) <= ancho || !linea) linea = prueba;
        else { out.push(linea); linea = pal; }
      });
      out.push(linea);
    });
    // una palabra más larga que la columna se corta
    return out.flatMap(l => {
      if (fuente.widthOfTextAtSize(l, size) <= ancho) return [l];
      const partes = []; let p = '';
      for (const ch of l) { if (fuente.widthOfTextAtSize(p + ch, size) > ancho && p) { partes.push(p); p = ch; } else p += ch; }
      return partes.concat(p);
    });
  };

  let page, y;
  const hoy = new Date().toLocaleDateString('es-AR');
  const cabecera = primera => {
    page = doc.addPage([W, H]);
    y = M;
    if (primera) {
      page.drawText(limpiar(titulo), { x: M, y: H - y - 14, size: 13, font: fb, color: TEXTO });
      page.drawText(`EPEC - Dpto. Redes Alta Tensión · ${hoy} · ${datos.length} fila${datos.length === 1 ? '' : 's'}`, { x: M, y: H - y - 28, size: 8, font: f, color: SUAVE });
      y += 38;
    }
    const lineasEnc = enc.map((t, i) => envolver(t.toUpperCase(), fb, HT, anchos[i] - 2 * PAD));
    const alto = Math.max(...lineasEnc.map(l => l.length)) * 8.5 + 2 * PAD;
    page.drawRectangle({ x: M, y: H - y - alto, width: CW, height: alto, color: GRIS });
    let x = M;
    lineasEnc.forEach((ls, i) => { ls.forEach((l, k) => page.drawText(l, { x: x + PAD, y: H - y - PAD - 7 - k * 8.5, size: HT, font: fb, color: SUAVE })); x += anchos[i]; });
    y += alto;
  };
  cabecera(true);
  datos.forEach((r, k) => {
    const ls = r.map((t, i) => envolver(t, i === 0 ? fb : f, T, anchos[i] - 2 * PAD));
    const alto = Math.max(1, ...ls.map(l => l.length)) * LH + 2 * PAD - 2;
    if (y + alto > H - M - 14) cabecera(false);
    if (k % 2) page.drawRectangle({ x: M, y: H - y - alto, width: CW, height: alto, color: CLARO });
    let x = M;
    ls.forEach((l, i) => { l.forEach((t, j) => page.drawText(t, { x: x + PAD, y: H - y - PAD - 7 - j * LH, size: T, font: i === 0 ? fb : f, color: TEXTO })); x += anchos[i]; });
    y += alto;
    page.drawLine({ start: { x: M, y: H - y }, end: { x: M + CW, y: H - y }, thickness: 0.4, color: GRIS });
  });
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 6 }, end: { x: M + 40, y: M - 6 }, thickness: 1.5, color: VERDE });
    const t = `Portal de Mantenimiento · CBA — Página ${i + 1} de ${paginas.length}`;
    p.drawText(t, { x: W - M - f.widthOfTextAtSize(t, 7), y: M - 18, size: 7, font: f, color: SUAVE });
  });
  return doc.save();
}
