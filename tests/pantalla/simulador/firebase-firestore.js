// Simulador de Firestore para las pruebas de pantalla.
// Arranca con los datos ficticios de data/demo.json y todo queda en memoria del navegador:
// no se conecta a ninguna base. La prueba puede mirar y tocar los datos con window.__DB.
const DB = {};
const dueno = { 'u-angelsridi27@gmail.com': { nombre: 'Administrador (prueba)', rol: 'supervisor', activo: true } };
if (localStorage.getItem('simVacio')) {
  DB.usuarios = { ...dueno };
} else {
  const demo = await (await fetch(new URL('../../../data/demo.json', import.meta.url))).json();
  Object.assign(DB, demo);
  // En el portal el documento del usuario se llama como su uid; acá el uid es "u-" + correo
  const usuarios = { ...dueno };
  for (const u of Object.values(demo.usuarios || {})) if (u.usuario) usuarios['u-' + u.usuario + '@cuadrillas.app'] = u;
  Object.assign(usuarios, demo.usuarios);
  DB.usuarios = usuarios;
}
const subs = [];
const copia = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
function emitir() { subs.forEach(s => s.cb(snap(s.r))); }
window.__DB = DB; window.__emitir = emitir;

export function initializeFirestore() { return {}; }
export function persistentLocalCache() { return {}; }
export function persistentMultipleTabManager() { return {}; }
export function serverTimestamp() { return new Date().toISOString(); }
export function deleteField() { return { __borrar: true }; }
export function collection(db, ...segs) { return { tipo: 'col', col: segs.join('/') }; }
export function doc(a, ...segs) {
  if (a && a.tipo === 'col') return { tipo: 'doc', col: a.col, id: segs[0] || 'auto' + Math.random().toString(36).slice(2) };
  return { tipo: 'doc', col: segs.slice(0, -1).join('/'), id: segs[segs.length - 1] };
}
export function where(f, op, v) { return { f, op, v }; }
export function orderBy(f, dir = 'asc') { return { orden: f, dir }; }
export function limit(n) { return { lim: n }; }
export function query(c, ...w) {
  const o = w.find(x => x && x.orden), l = w.find(x => x && x.lim);
  return { tipo: 'col', col: c.col, w: w.filter(x => x && x.op), orden: o, lim: l && l.lim };
}
const pasa = (d, w) => (w || []).every(({ f, op, v }) => op === '==' ? d[f] === v : op === '!=' ? d[f] !== v : op === 'in' ? v.includes(d[f]) : true);
function docsDe(q) {
  let e = Object.entries(DB[q.col] || {}).filter(([, d]) => pasa(d, q.w));
  if (q.orden) { const f = q.orden.orden, s = q.orden.dir === 'desc' ? -1 : 1; e.sort((a, b) => (a[1][f] > b[1][f] ? 1 : a[1][f] < b[1][f] ? -1 : 0) * s); }
  if (q.lim) e = e.slice(0, q.lim);
  return e.map(([id, d]) => ({
    id, ref: { tipo: 'doc', col: q.col, id }, data: () => copia(d), exists: () => true, metadata: { hasPendingWrites: false } }));
}
function snap(r) {
  const metadata = { hasPendingWrites: false, fromCache: false };
  if (r.tipo === 'doc') { const d = (DB[r.col] || {})[r.id]; return { id: r.id, ref: r, exists: () => !!d, data: () => copia(d), metadata }; }
  const docs = docsDe(r);
  return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), metadata };
}
function aplicar(r, cambios, reemplazar) {
  DB[r.col] = DB[r.col] || {};
  const d = reemplazar ? {} : (DB[r.col][r.id] = DB[r.col][r.id] || {});
  if (reemplazar) DB[r.col][r.id] = d;
  for (const [k, v] of Object.entries(copia(cambios) || {})) {
    const p = k.split('.'); let o = d;
    for (let i = 0; i < p.length - 1; i++) o = o[p[i]] = o[p[i]] || {};
    if (v && v.__borrar) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = v;
  }
}
export function onSnapshot(r, a, b) { const cb = typeof a === 'function' ? a : b; const s = { r, cb }; subs.push(s); setTimeout(() => cb(snap(r)), 20); return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; }
export async function getDoc(r) { return snap(r); }
export async function getDocs(q) { return snap(q); }
export async function updateDoc(r, c) { aplicar(r, c); setTimeout(emitir, 5); }
export async function setDoc(r, c, o) { aplicar(r, c, !(o && o.merge)); setTimeout(emitir, 5); }
export async function addDoc(c, d) { const r = doc(c); aplicar(r, d, true); setTimeout(emitir, 5); return r; }
export async function deleteDoc(r) { if (DB[r.col]) delete DB[r.col][r.id]; setTimeout(emitir, 5); }
export function writeBatch() {
  const ops = [];
  return { update: (r, c) => ops.push([r, c, 0]), set: (r, c, o) => ops.push([r, c, o && o.merge ? 0 : 1]), delete: r => ops.push([r, null, 2]),
    async commit() { ops.forEach(([r, c, t]) => t === 2 ? (DB[r.col] && delete DB[r.col][r.id]) : aplicar(r, c, t === 1)); setTimeout(emitir, 5); } };
}
