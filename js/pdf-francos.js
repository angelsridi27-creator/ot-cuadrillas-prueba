// PDF de licencias, francos y 63o: una hoja A4 apaisada por mes, con la grilla como en la planilla
// (colores de la leyenda, feriados, fines de semana, grupos) y los totales por agente y del mes.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { limpiar } from './pdf.js';
import { TIPOS_FRANCOS, COLOR_FERIADO, contarFrancos } from './logica.js';

const W = 842, H = 595, M = 28;
const hex = h => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const TINTA = hex('#0F1A16'), SUAVE = hex('#53625C'), LINEA = hex('#B9C5C0'), LINEA_FUERTE = hex('#7F8E88');
const FONDO_CAB = hex('#E4EBE8'), FINDE = hex('#E3E7E5'), CEBRA = hex('#EEF5F1'), FINDE_CEBRA = hex('#DCE3DF'), VERDE = hex('#0B5D44'), BLANCO = rgb(1, 1, 1);
const FERIADO = hex(COLOR_FERIADO);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CODIGO = { L: 'L', F: 'F', P: '63', V: 'V' };

/** "2027-03" → "Marzo 2027" */
export function nombreMes(id) {
  const [a, m] = id.split('-').map(Number);
  const t = MESES[m - 1] || '';
  return t.charAt(0).toUpperCase() + t.slice(1) + ' ' + a;
}

/**
 * @param {FrancosMes[]} meses  uno o varios meses (una hoja cada uno)
 * @param {{autor?: string}} [opc]
 * @returns {Promise<Uint8Array>}
 */
export async function armarPdfFrancos(meses, opc = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle('Licencias, francos y 63o — ' + meses.map(d => nombreMes(d.id)).join(', '));
  doc.setCreator('Portal de Mantenimiento · CBA');
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const generado = new Date().toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  for (const d of meses) hojaDeMes(doc, d, f, fb);
  const hojas = doc.getPages();
  hojas.forEach((p, i) => {
    p.drawRectangle({ x: M, y: M - 4, width: 36, height: 2, color: VERDE });
    const izq = limpiar(`Generado el ${generado}${opc.autor ? ' por ' + opc.autor : ''} · Portal de Mantenimiento · CBA`);
    p.drawText(izq, { x: M, y: M - 16, size: 7, font: f, color: SUAVE });
    const der = `Hoja ${i + 1} de ${hojas.length}`;
    p.drawText(der, { x: W - M - f.widthOfTextAtSize(der, 7), y: M - 16, size: 7, font: f, color: SUAVE });
  });
  return doc.save();
}

function hojaDeMes(doc, d, f, fb) {
  const page = doc.addPage([W, H]);
  const texto = (t, x, y, size, font = f, color = TINTA) => page.drawText(limpiar(String(t)), { x, y, size, font, color });
  const centrado = (t, cx, y, size, font = f, color = TINTA) => {
    const s = limpiar(String(t)); page.drawText(s, { x: cx - font.widthOfTextAtSize(s, size) / 2, y, size, font, color });
  };
  const derecha = (t, xd, y, size, font = f, color = TINTA) => {
    const s = limpiar(String(t)); page.drawText(s, { x: xd - font.widthOfTextAtSize(s, size), y, size, font, color });
  };
  const cortar = (t, ancho, size, font) => {
    let s = limpiar(String(t));
    if (font.widthOfTextAtSize(s, size) <= ancho) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + '…', size) > ancho) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  };

  // ---- Encabezado ----
  let y = H - M;
  page.drawRectangle({ x: M, y: y - 29, width: 4, height: 29, color: VERDE });
  texto('Licencias, francos y permisos 63 "o"', M + 12, y - 12, 15, fb);
  texto('EPEC · Departamento Redes de Alta Tensión', M + 12, y - 25, 8.5, f, SUAVE);
  derecha(nombreMes(d.id), W - M, y - 14, 17, fb, VERDE);
  derecha(`${d.ag.length} agentes · ${d.dias} días`, W - M, y - 26, 8, f, SUAVE);
  y -= 40;

  // ---- Resumen del mes ----
  const tot = { L: 0, F: 0, P: 0, V: 0 };
  d.ag.forEach(a => { const c = contarFrancos(d.m[a.id]); Object.keys(tot).forEach(k => { tot[k] += c[k]; }); });
  const fer = d.fer || '';
  const diasFer = [...fer].map((c, i) => (c === 'F' ? i + 1 : 0)).filter(Boolean);
  const cajas = [
    ...TIPOS_FRANCOS.map(t => ({ titulo: t.nombre, valor: `${tot[t.id]} día${tot[t.id] === 1 ? '' : 's'}`, color: hex(t.color) })),
    { titulo: 'Feriados', valor: diasFer.length ? diasFer.join(', ') : 'ninguno', color: FERIADO }
  ];
  const anchoCaja = (W - 2 * M - 4 * 8) / 5;
  cajas.forEach((c, i) => {
    const x = M + i * (anchoCaja + 8);
    page.drawRectangle({ x, y: y - 30, width: anchoCaja, height: 30, color: BLANCO, borderColor: LINEA, borderWidth: 0.8 });
    page.drawRectangle({ x, y: y - 30, width: 4, height: 30, color: c.color });
    texto(c.titulo, x + 11, y - 11, 7.5, f, SUAVE);
    texto(cortar(c.valor, anchoCaja - 16, 11, fb), x + 11, y - 25, 11, fb);
  });
  y -= 42;

  // ---- Grilla ----
  const NOMBRE = 138, TOT = 25, NT = 4;
  const DIA = (W - 2 * M - NOMBRE - NT * TOT) / d.dias;
  const x0 = M, xDias = M + NOMBRE, xTot = xDias + d.dias * DIA, xFin = xTot + NT * TOT;
  const grupos = new Set(d.ag.map(a => a.g)).size;
  const SEP = 4;
  const altoDisp = y - (M + 40) - 30 - 16;              // pie, leyenda, cabecera de la grilla y fila de totales
  const FILA = Math.min(14, (altoDisp - (grupos - 1) * SEP) / d.ag.length);
  const tam = Math.min(7.5, FILA * 0.6);
  const finde = k => /[SD]/.test((d.sem || '').charAt(k - 1));
  const esFer = k => fer.charAt(k - 1) === 'F';

  // cabecera: día de la semana y número
  const CAB = 26;
  page.drawRectangle({ x: x0, y: y - CAB, width: xFin - x0, height: CAB, color: FONDO_CAB });
  for (let k = 1; k <= d.dias; k++) {
    const x = xDias + (k - 1) * DIA;
    if (esFer(k)) page.drawRectangle({ x, y: y - CAB, width: DIA, height: CAB, color: FERIADO });
    const cx = x + DIA / 2;
    centrado((d.sem || '').charAt(k - 1), cx, y - 10, 6.5, f, finde(k) ? TINTA : SUAVE);
    centrado(k, cx, y - 21, 7.5, fb, TINTA);
  }
  texto('AGENTE', x0 + 6, y - 16, 7, fb, SUAVE);
  ['LA', 'FC', '63o', 'Viaje'].forEach((t, i) => centrado(t, xTot + i * TOT + TOT / 2, y - 16, 6.5, fb, SUAVE));
  const yCab = y;
  y -= CAB;

  // filas
  let grupo = d.ag.length ? d.ag[0].g : 0, n = 0;
  const yInicio = y;
  d.ag.forEach(a => {
    if (a.g !== grupo) {
      grupo = a.g; y -= SEP;
      page.drawLine({ start: { x: x0, y: y + SEP / 2 }, end: { x: xFin, y: y + SEP / 2 }, thickness: 0.6, color: LINEA_FUERTE });
    }
    const yb = y - FILA;
    const par = n++ % 2 === 1;
    if (par) page.drawRectangle({ x: x0, y: yb, width: xFin - x0, height: FILA, color: CEBRA });
    const txt = d.m[a.id] || '';
    for (let k = 1; k <= d.dias; k++) {
      const x = xDias + (k - 1) * DIA;
      const t = TIPOS_FRANCOS.find(z => z.id === txt.charAt(k - 1));
      if (t) {
        page.drawRectangle({ x: x + 0.6, y: yb + 0.6, width: DIA - 1.2, height: FILA - 1.2, color: hex(t.color) });
        centrado(CODIGO[t.id], x + DIA / 2, yb + (FILA - tam * 0.7) / 2, Math.min(tam, 6.5), fb, hex(t.tinta));
      } else if (esFer(k)) page.drawRectangle({ x, y: yb, width: DIA, height: FILA, color: FERIADO, opacity: 0.55 });
      else if (finde(k)) page.drawRectangle({ x, y: yb, width: DIA, height: FILA, color: par ? FINDE_CEBRA : FINDE });
    }
    const base = yb + (FILA - tam * 0.7) / 2;
    texto(cortar(a.n, NOMBRE - 10, tam, f), x0 + 6, base, tam);
    const c = contarFrancos(txt);
    ['L', 'F', 'P', 'V'].forEach((k, i) => { if (c[k]) centrado(c[k], xTot + i * TOT + TOT / 2, base, tam, fb); });
    page.drawLine({ start: { x: x0, y: yb }, end: { x: xFin, y: yb }, thickness: 0.5, color: LINEA });
    y = yb;
  });

  // fila de totales
  const TF = 14;
  page.drawRectangle({ x: x0, y: y - TF, width: xFin - x0, height: TF, color: FONDO_CAB });
  texto('Total del mes', x0 + 6, y - TF + 4.5, 7, fb, TINTA);
  ['L', 'F', 'P', 'V'].forEach((k, i) => centrado(tot[k], xTot + i * TOT + TOT / 2, y - TF + 4.5, 7, fb));
  y -= TF;

  // líneas verticales de la grilla y borde
  for (let k = 0; k <= d.dias; k++) {
    const x = xDias + k * DIA;
    page.drawLine({ start: { x, y: yCab }, end: { x, y }, thickness: 0.5, color: LINEA });
  }
  for (let i = 1; i < NT; i++) page.drawLine({ start: { x: xTot + i * TOT, y: yCab }, end: { x: xTot + i * TOT, y }, thickness: 0.5, color: LINEA });
  // línea entre la fila de los días de la semana y la de los números
  page.drawLine({ start: { x: xDias, y: yCab - 13 }, end: { x: xTot, y: yCab - 13 }, thickness: 0.4, color: LINEA });
  page.drawLine({ start: { x: xDias, y: yCab }, end: { x: xDias, y }, thickness: 0.8, color: LINEA_FUERTE });
  page.drawLine({ start: { x: xTot, y: yCab }, end: { x: xTot, y }, thickness: 0.8, color: LINEA_FUERTE });
  page.drawLine({ start: { x: x0, y: yInicio }, end: { x: xFin, y: yInicio }, thickness: 0.8, color: LINEA_FUERTE });
  page.drawRectangle({ x: x0, y, width: xFin - x0, height: yCab - y, borderColor: LINEA_FUERTE, borderWidth: 0.8 });

  // ---- Leyenda ----
  y -= 16;
  let lx = x0;
  [...TIPOS_FRANCOS.map(t => ({ c: hex(t.color), t: `${CODIGO[t.id]}  ${t.nombre}` })), { c: FERIADO, t: 'Feriado' }, { c: FINDE, t: 'Sábado y domingo' }]
    .forEach(({ c, t }) => {
      page.drawRectangle({ x: lx, y: y - 1, width: 9, height: 9, color: c, borderColor: LINEA_FUERTE, borderWidth: 0.5 });
      texto(t, lx + 13, y + 0.5, 7.5, f, SUAVE);
      lx += 13 + f.widthOfTextAtSize(limpiar(t), 7.5) + 16;
    });
  derecha('LA licencia anual · FC franco compensatorio · días de cada agente en el mes', xFin, y + 0.5, 7, f, SUAVE);
}
