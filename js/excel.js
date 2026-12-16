// Exportar a Excel (.xlsx) sin librerías: arma el archivo (un ZIP con XML adentro) directo en el navegador.
// Las tablas del panel tienen un botón "Excel" que llama a tablaAExcel.

const enc = new TextEncoder();

// ---------- ZIP sin compresión (alcanza para Excel y no necesita nada externo) ----------
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
/** @param {Uint8Array} b */
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

/** @param {{nombre: string, datos: string}[]} archivos @returns {Uint8Array} */
function zip(archivos) {
  const partes = [], central = [];
  let off = 0;
  for (const a of archivos) {
    const nombre = enc.encode(a.nombre), datos = enc.encode(a.datos), crc = crc32(datos);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(8, 0, true);
    loc.setUint32(14, crc, true); loc.setUint32(18, datos.length, true); loc.setUint32(22, datos.length, true);
    loc.setUint16(26, nombre.length, true);
    partes.push(new Uint8Array(loc.buffer), nombre, datos);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, datos.length, true); cen.setUint32(24, datos.length, true);
    cen.setUint16(28, nombre.length, true); cen.setUint32(42, off, true);
    central.push(new Uint8Array(cen.buffer), nombre);
    off += 30 + nombre.length + datos.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, off, true);
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)];
  const r = new Uint8Array(todo.reduce((s, p) => s + p.length, 0));
  let i = 0; for (const p of todo) { r.set(p, i); i += p.length; }
  return r;
}

// ---------- Libro de Excel ----------
const xml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const columna = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

/**
 * Convierte el texto de una celda en número o fecha de Excel cuando corresponde.
 * "1.234,5" y "12" → número; "14/12/2026" → fecha; el resto queda como texto.
 * @param {string} t
 * @returns {{tipo: 'n'|'f'|'t', v: string|number}}
 */
export function valorCelda(t) {
  const s = String(t ?? '').trim();
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+(,\d+)?$/.test(s) && !/^0\d/.test(s)) return { tipo: 'n', v: Number(s.replace(/\./g, '').replace(',', '.')) };
  const f = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (f) {
    const ms = Date.UTC(+f[3], +f[2] - 1, +f[1]);
    if (!isNaN(ms)) return { tipo: 'f', v: ms / 86400000 + 25569 };   // días desde 1899-12-30
  }
  return { tipo: 't', v: s };
}

/**
 * Arma un .xlsx con una hoja: encabezado en negrita, primera fila fija y filtros.
 * @param {string} nombreHoja
 * @param {string[]} encabezados
 * @param {string[][]} filas
 * @returns {Uint8Array}
 */
export function armarXlsx(nombreHoja, encabezados, filas) {
  const hoja = String(nombreHoja || 'Hoja1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Hoja1';
  const todas = [encabezados, ...filas];
  const anchos = encabezados.map((_, j) => Math.min(60, Math.max(8, ...todas.map(f => String(f[j] ?? '').length + 2))));
  const celda = (t, i, j) => {
    const ref = columna(j) + (i + 1);
    if (i === 0) return `<c r="${ref}" t="inlineStr" s="1"><is><t>${xml(t)}</t></is></c>`;
    const c = valorCelda(t);
    if (c.tipo === 'n') return `<c r="${ref}"><v>${c.v}</v></c>`;
    if (c.tipo === 'f') return `<c r="${ref}" s="2"><v>${c.v}</v></c>`;
    return c.v === '' ? '' : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`;
  };
  const ultima = columna(Math.max(encabezados.length - 1, 0)) + todas.length;
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${anchos.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${todas.map((f, i) => `<row r="${i + 1}">${f.map((t, j) => celda(t, i, j)).join('')}</row>`).join('')}</sheetData>
<autoFilter ref="A1:${ultima}"/>
</worksheet>`;
  return zip([
    { nombre: '[Content_Types].xml', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { nombre: '_rels/.rels', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { nombre: 'xl/workbook.xml', datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(hoja)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(hoja).replace(/'/g, "''")}'!$A$1:$${ultima.replace(/(\d+)$/, '$$$1')}</definedName></definedNames></workbook>` },
    { nombre: 'xl/_rels/workbook.xml.rels', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { nombre: 'xl/styles.xml', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B5D44"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
    { nombre: 'xl/worksheets/sheet1.xml', datos: sheet }
  ]);
}

/**
 * Lee una tabla de la pantalla (encabezado y filas visibles, tal como se ven) y la baja como .xlsx.
 * @param {HTMLTableElement} tabla
 * @param {string} titulo  nombre de la pantalla (para el archivo y la hoja)
 */
export function tablaAExcel(tabla, titulo) {
  const { encabezados, filas } = leerTabla(tabla);
  return bajar(armarXlsx(titulo, encabezados, filas), titulo, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/** La misma tabla como PDF (A4 apaisado). pdf-lib se carga recién cuando hace falta. */
export async function tablaAPdf(tabla, titulo) {
  const { encabezados, filas } = leerTabla(tabla);
  const { armarPdfTabla } = await import('./pdf-tabla.js');
  return bajar(await armarPdfTabla(titulo, encabezados, filas), titulo, 'pdf', 'application/pdf');
}

/** Encabezados y filas visibles de una tabla, como texto (sin la columna de botones). */
function leerTabla(tabla) {
  const texto = c => /** @type {HTMLElement} */ (c).innerText.replace(/\s*\n\s*/g, ' · ').trim();
  let encabezados = [...tabla.querySelectorAll('thead th')].map(texto);
  let filas = [...tabla.querySelectorAll('tbody tr')].filter(tr => !(/** @type {HTMLElement} */ (tr).hidden))
    .map(tr => [...tr.children].map(texto));
  // una última columna sin título y llena de botones ("Editar", "Ver") no va al archivo
  const u = encabezados.length - 1;
  if (u > 0 && !encabezados[u] && filas.every(r => !r[u] || /^(Editar|Ver|Abrir|Quitar)$/i.test(r[u]))) {
    encabezados = encabezados.slice(0, u); filas = filas.map(r => r.slice(0, u));
  }
  return { encabezados, filas };
}

export function bajar(bytes, titulo, ext, tipo) {
  const hoy = new Date(), f = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  const nombre = `${titulo.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim()} ${f}.${ext}`;
  const url = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return nombre;
}

/**
 * Pone un botón "Excel" arriba de cada tabla del panel que todavía no lo tenga.
 * Se llama cada vez que cambia el contenido de la pantalla (ver panel.js).
 * @param {HTMLElement} cont
 */
export function ponerBotonesExcel(cont) {
  cont.querySelectorAll('.tabla-caja').forEach(caja => {
    const c = /** @type {HTMLElement} */ (caja);
    if (c.dataset.excel || !c.querySelector('table:not(.sin-excel) tbody tr')) return;
    c.dataset.excel = '1';
    const barra = document.createElement('div');
    barra.className = 'tabla-excel';
    barra.innerHTML = '<button type="button" class="btn btn-chico" data-accion="excel" title="Descargar esta tabla como planilla de Excel">'
      + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg> Excel</button>'
      + '<button type="button" class="btn btn-chico" data-accion="pdf-tabla" title="Descargar esta tabla como PDF">'
      + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg> PDF</button>';
    c.before(barra);
  });
}
