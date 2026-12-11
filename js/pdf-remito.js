// PDF del remito con el formato de siempre (encabezado EPEC, Señor/es, artículos, nota y firmas).
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { Lienzo, ANCHO_PAGINA as W, ALTO_PAGINA as H } from './pdf.js';
import { fechaAR } from './logica.js';

const M = 34, CW = W - 2 * M;
const GRIS = rgb(0.86, 0.86, 0.86);
const GRIS_TEXTO = rgb(0.35, 0.35, 0.35);
const EMPRESA = [
  ['Razón Social', 'EPEC - DPTO. REDES ALTA TENSION'], ['Teléfono', '4296671'], ['Fax', ''],
  ['Cód. Postal', '5000'], ['Dirección', 'Colonia Impira 2350'], ['Localidad', 'Córdoba']
];
const NOTA = 'NOTA IMPORTANTE: La perdida, hurto, robo o rotura sin la debida justificación será considerada como una Falta Leve o Grave según corresponda y será suceptible de sanciones de acuerdo a lo indicado en el Art. 52 del CCT con su correspondiente afectacion a la Bonificación Anual de acuerdo a lo indicado en el Art. 78 del CCT. ' +
  'En el caso de traspaso de responsabilidad por prestamos/licencias/etc. el equipo de trabajo deberá resolver internamente el registro de dicho traspaso, de lo contrario se mantendrá como responsable a quien recibe en el presente el material/equipamiento.\n' +
  'El presente material / equipamiento podrá ser inspeccionado en su totalidad de manera periodica no anunciada por la jefatura o por parte de la Div. Seguridad Industrial';

/** Texto de cada artículo: descripción y, en otra línea, el código o la matrícula. */
export function lineasArticulo(it) {
  if (it.k === 'hta') {
    const desc = [it.d, it.det].filter(Boolean).join(' - ');
    return { desc, cod: `Código Interno: ${it.c}${it.nr ? '   ·   Remito ' + it.nr : ''}`, cant: '1' };
  }
  if (it.k === 'panol') return { desc: it.d, cod: `Matrícula: ${it.m}`, cant: `${it.q}${it.un ? ' ' + it.un : ''}` };
  return { desc: it.d, cod: '', cant: `${it.q}${it.un ? ' ' + it.un : ''}` };
}

export async function generarPdfRemito(r) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Remito ${r.nro}`);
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
  const cursiva = fn => { const f = L.f; L.f = { ...f, normal: fuentes.italic }; try { fn(); } finally { L.f = f; } };
  const items = r.items || [];
  const dst = r.destino || {};
  const paginas = [];

  const encabezado = () => {
    paginas.push(L.page);
    let y = M;
    // Empresa
    L.rect(M, y, CW - 150, 96, { grosor: 0.8 });
    if (logo) {
      const k = Math.min(110 / logo.width, 56 / logo.height);
      L.page.drawImage(logo, { x: M + 10, y: H - y - 20 - logo.height * k, width: logo.width * k, height: logo.height * k });
    } else L.texto('EPEC', M + 10, y + 20, 110, 50, { size: 26, bold: true });
    EMPRESA.forEach(([t, v], i) => {
      L.texto(t, M + 132, y + 8 + i * 13.5, 70, 13, { size: 8, bold: true, alinear: 'izq', pad: 0 });
      L.texto(v, M + 200, y + 8 + i * 13.5, CW - 360, 13, { size: 8, alinear: 'izq', pad: 0 });
    });
    // Número y fecha
    const xr = W - M - 142;
    L.rect(xr, y, 142, 96, { grosor: 0.8 });
    L.texto('REMITO', xr + 8, y + 8, 126, 16, { size: 12, bold: true, alinear: 'izq', pad: 0 });
    L.texto('Nro', xr + 8, y + 28, 126, 11, { size: 8, alinear: 'izq', pad: 0 });
    L.texto(r.nro || '', xr + 8, y + 40, 126, 16, { size: 11, bold: true, alinear: 'izq', pad: 0 });
    L.texto(`FECHA: ${r.fecha ? fechaAR(r.fecha) : ''}`, xr + 8, y + 62, 126, 12, { size: 8.5, alinear: 'izq', pad: 0 });
    L.texto(r.tipoNombre || '', xr + 8, y + 76, 126, 12, { size: 8, bold: true, alinear: 'izq', pad: 0, color: GRIS_TEXTO });
    y += 104;
    // Señor/es
    L.rect(M, y, CW, 84, { grosor: 0.8 });
    const fila = (t, v, x, yy, w, negrita) => {
      L.texto(t, x, yy, 62, 13, { size: 8, bold: true, alinear: 'izq', pad: 0 });
      L.texto(v || '', x + 62, yy, w - 62, 13, { size: negrita ? 10 : 9, bold: !!negrita, alinear: 'izq', pad: 0 });
    };
    L.texto('Señor/es:', M + 10, y + 6, 60, 13, { size: 8, bold: true, alinear: 'izq', pad: 0 });
    L.texto(dst.senor || '', M + 72, y + 5, 330, 14, { size: 10, bold: true, alinear: 'izq', pad: 0 });
    fila('Nombre', dst.nombre, M + 10, y + 21, 330, true);
    fila('Domicilio', dst.domicilio, M + 10, y + 35, 300);
    fila('Localidad', dst.localidad, M + 10, y + 49, 300);
    fila('CUIT', dst.cuit, M + 10, y + 63, 300);
    fila('Tel.', dst.tel, M + 350, y + 21, CW - 360);
    fila('C.P.', dst.cp, M + 350, y + 35, CW - 360);
    fila('Provincia', dst.provincia, M + 350, y + 49, CW - 360);
    if (dst.ubic) fila('Destino', dst.ubic, M + 350, y + 63, CW - 360);
    return y + 92;
  };

  const cA = 58, cC = 70, cB = CW - cA - cC;
  const cabTabla = y => {
    L.rect(M, y, CW, 16, { fill: GRIS, grosor: 0.8 });
    L.linea(M + cA, y, M + cA, y + 16); L.linea(M + cA + cB, y, M + cA + cB, y + 16);
    L.texto('ARTICULO', M, y, cA, 16, { size: 7.5, bold: true });
    L.texto('DESCRIPCION', M + cA, y, cB, 16, { size: 7.5, bold: true, alinear: 'izq', pad: 4 });
    L.texto('CANTIDAD', M + cA + cB, y, cC, 16, { size: 7.5, bold: true });
    return y + 16;
  };

  // Alto de cada artículo según su texto
  const filas = items.map((it, i) => {
    const t = lineasArticulo(it);
    const nDesc = L.envolver(t.desc, fuentes.italic, 9, cB - 10).length;
    const nCod = t.cod ? L.envolver(t.cod, fuentes.boldItalic, 9, cB - 10).length : 0;
    return { i: i + 1, ...t, nDesc, alto: Math.max(22, (nDesc + nCod) * 11 + 10) };
  });
  const ALTO_PIE = 250; // observaciones + nota + firmas
  const LIMITE = H - M - 22;

  let y = encabezado();
  y = cabTabla(y);
  let ini = y;
  const cerrarTabla = (desde, hasta) => {
    L.rect(M, desde, CW, hasta - desde, { grosor: 0.8 });
    L.linea(M + cA, desde, M + cA, hasta); L.linea(M + cA + cB, desde, M + cA + cB, hasta);
  };
  filas.forEach((f, k) => {
    const esUltima = k === filas.length - 1;
    if (y + f.alto + (esUltima ? ALTO_PIE : 0) > LIMITE && y > ini) {
      cerrarTabla(ini, y);
      L.texto('Continúa en la página siguiente…', M, y + 4, CW, 12, { size: 8, alinear: 'der', color: GRIS_TEXTO });
      L.nuevaPagina(); y = cabTabla(encabezado()); ini = y;
    }
    L.texto(String(f.i), M, y, cA, f.alto, { size: 9 });
    cursiva(() => L.texto(f.desc, M + cA + 5, y + 5, cB - 10, f.nDesc * 11 + 1, { size: 9, alinear: 'izq', vertical: 'arriba', pad: 0 }));
    if (f.cod) L.texto(f.cod, M + cA + 5, y + 5 + f.nDesc * 11, cB - 10, 12, { size: 9, bold: true, italic: true, alinear: 'izq', vertical: 'arriba', pad: 0 });
    L.texto(f.cant, M + cA + cB, y, cC, f.alto, { size: 9 });
    y += f.alto;
    if (!esUltima) L.linea(M, y, M + CW, y, GRIS, 0.5);
  });
  // Renglones vacíos hasta completar el cuadro, como el formulario en papel
  const minimo = ini + 170;
  while (y + 18 <= minimo && y + 18 + ALTO_PIE <= LIMITE) { L.linea(M, y, M + CW, y, GRIS, 0.5); y += 18; }
  cerrarTabla(ini, y);
  y += 8;
  if (y + ALTO_PIE > LIMITE) { L.nuevaPagina(); y = encabezado(); }

  // Observaciones y nota
  const altoObs = Math.max(150, LIMITE - y - 80);
  L.rect(M, y, CW, altoObs, { grosor: 0.8 });
  if (r.obs) L.texto('Observaciones: ' + r.obs, M + 8, y + 8, CW - 16, 50, { size: 9, alinear: 'izq', vertical: 'arriba', pad: 0 });
  L.texto(NOTA, M + 8, y + altoObs - 82, CW - 16, 76, { size: 7.6, alinear: 'izq', vertical: 'abajo', pad: 0 });
  y += altoObs + 6;
  // Firmas
  L.rect(M, y, CW, 66, { grosor: 0.8 });
  const firma = (x, w, nombre, pie) => {
    if (nombre) L.texto(nombre, x, y + 30, w, 12, { size: 8, color: GRIS_TEXTO });
    L.linea(x, y + 44, x + w, y + 44, rgb(0, 0, 0), 0.7);
    L.texto(pie, x, y + 47, w, 12, { size: 7.5, bold: true, alinear: 'izq', pad: 0 });
  };
  firma(M + 14, 210, (r.emisor && r.emisor.nombre) || '', 'Firma y Aclara. ENTREGA');
  firma(W - M - 224, 210, '', 'Firma y Aclara. RECIBE');

  // Pie: de qué herramienta es cada copia, y marca de anulado
  const archivos = (r.nros || []).length > 1 ? `Se archiva como: ${r.nros.join(', ')}.` : '';
  paginas.forEach((p, i) => {
    L.page = p;
    L.texto(`Emitido desde el Portal de Mantenimiento · CBA${r.emisor ? ' por ' + r.emisor.nombre : ''}. ${archivos} Página ${i + 1} de ${paginas.length}.`,
      M, H - M - 14, CW, 14, { size: 6.5, color: GRIS_TEXTO, alinear: 'izq', pad: 0 });
    if (r.estado === 'anulado') {
      p.drawText('ANULADO', { x: 150, y: 300, size: 90, font: fuentes.bold, color: rgb(0.8, 0.1, 0.1), opacity: 0.25, rotate: degrees(35) });
    }
  });
  return doc.save();
}
