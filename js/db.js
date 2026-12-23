// Acceso a Firebase: autenticación y base de datos (Firestore) con modo sin conexión.
import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, updatePassword
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, getDocs, setDoc, updateDoc, onSnapshot as onSnapshotFb, collection, query, where,
  writeBatch, serverTimestamp, deleteField, deleteDoc, addDoc, orderBy, limit
} from 'firebase/firestore';
import { firebaseConfig, CORREO_ADMIN, DOMINIO_USUARIOS, URL_ADMIN_USUARIOS, ES_PRUEBA, NOMBRE_DUENO, CLAVE_APP_CHECK, URL_FRANCOS_SCRIPT, URL_TABLERO_LICENCIAS } from './config.js';

// Escuchas en vivo: si una falla y nadie la atiende (o falla por algo que no sea un permiso esperado),
// se avisa al registro de errores (js/errores.js) además de llamar al manejador propio.
let avisarErrorEscucha = null;
export function alErrorDeEscucha(fn) { avisarErrorEscucha = fn; }
function onSnapshot(ref, ...args) {
  const i = typeof args[0] === 'function' ? 1 : 2;   // posición del manejador de error
  const propio = args[i];
  args[i] = err => {
    if (avisarErrorEscucha && (!propio || (err && err.code !== 'permission-denied'))) {
      try { avisarErrorEscucha('base: ' + ((ref && ref.path) || 'consulta'), err); } catch (e) { /* nada */ }
    }
    if (propio) propio(err); else console.warn(err);
  };
  return /** @type {any} */ (onSnapshotFb)(ref, ...args);
}

// ---------------- Registro de actividad (quién hizo qué) ----------------
// Cada cambio importante deja un renglón en "registro". No se puede editar ni borrar (lo dicen las reglas).
// Si falla (por ejemplo, reglas viejas) no frena lo que se estaba haciendo.

/** @type {{nombre: string, rol: string} | null} */
let autor = null;
/** Quién está usando el portal (lo pone main.js al iniciar sesión) */
export function ponerAutor(a) { autor = a; }

/**
 * @param {string} accion  por ejemplo "OT emitida"
 * @param {string} [detalle]
 * @param {string} [refDoc]  a qué se refiere (id de OT, remito, usuario…)
 */
export function anotar(accion, detalle = '', refDoc = '') {
  const u = auth.currentUser;
  if (!u) return;
  addDoc(collection(db, 'registro'), {
    uid: u.uid, nombre: String((autor && autor.nombre) || u.email || '').slice(0, 80), rol: String((autor && autor.rol) || '').slice(0, 20),
    accion: String(accion).slice(0, 60), detalle: String(detalle || '').slice(0, 300), ref: String(refDoc || '').slice(0, 100),
    fecha: serverTimestamp()
  }).catch(() => { /* sin registro: no se frena nada */ });
}

/**
 * Últimos renglones del registro (lo más nuevo primero).
 * @param {number} [cuantos]
 * @returns {Promise<RenglonRegistro[]>}
 */
export async function leerRegistro(cuantos = 500) {
  const s = await getDocs(query(collection(db, 'registro'), orderBy('fecha', 'desc'), limit(cuantos)));
  return s.docs.map(d => /** @type {RenglonRegistro} */ ({ id: d.id, ...d.data(), ms: msDe(d.data().fecha) }));
}

/** Nombre de un usuario (para que el registro diga a quién se le hizo el cambio) */
async function nombreDe(uid) {
  try { const s = await getDoc(doc(db, 'usuarios', uid)); return s.exists() ? (s.data().nombre || s.data().usuario || uid) : uid; }
  catch (_) { return uid; }
}

const SIN_SCRIPT = 'En el entorno de prueba no se puede: pasa por el Apps Script, que escribe en las planillas y en la base reales.';
import { COLORES_DEFECTO, categoriaOT, textoInicialOT, compararPiquetes, hoyISO, horaLocal, fechaAR, formatoNroOT, ESTADO_PRIVADO, textoPiquete } from './logica.js';

const app = initializeApp(firebaseConfig);
// App Check antes que la base: así todos los pedidos ya salen con su comprobante
if (CLAVE_APP_CHECK && typeof location !== 'undefined' && location.hostname !== 'localhost') {
  try {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(CLAVE_APP_CHECK), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check no se pudo iniciar', e); }
}
export const auth = getAuth(app);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

// ---------------- Autenticación ----------------

export function correoDeUsuario(usuario) {
  const u = String(usuario || '').trim().toLowerCase();
  return u.includes('@') ? u : `${u}@${DOMINIO_USUARIOS}`;
}

export function ingresar(usuario, clave) {
  return signInWithEmailAndPassword(auth, correoDeUsuario(usuario), clave);
}

export function salir() { return signOut(auth); }

export function alCambiarSesion(cb) { return onAuthStateChanged(auth, cb); }

export function cambiarMiClave(nueva) { return updatePassword(auth.currentUser, nueva); }

/**
 * Perfil del usuario: rol, nombre, cuadrilla.
 * @param {{uid: string, email: string}} user
 * @returns {Promise<Perfil|null>}
 */
export async function obtenerPerfil(user) {
  let datos = /** @type {any} */ (null);
  try {
    const snap = await getDoc(doc(db, 'usuarios', user.uid));
    if (snap.exists()) datos = snap.data();
  } catch (e) {
    console.warn('No se pudo leer el perfil', e);
  }
  const esAdmin = (user.email || '').toLowerCase() === CORREO_ADMIN;
  if (!datos && esAdmin) {
    datos = { nombre: NOMBRE_DUENO, usuario: user.email, rol: 'supervisor', cuadrilla: '', activo: true };
  }
  if (!datos) return null;
  if (esAdmin) {
    datos.rol = 'supervisor';
    // la cuenta del administrador no tiene nombre propio en la base: se saluda con su nombre real
    if (!datos.nombre || /^(supervisor|administrador)$/i.test(String(datos.nombre).trim())) datos.nombre = NOMBRE_DUENO;
  }
  return { uid: user.uid, email: user.email, ...datos };
}

// ---------------- Configuración ----------------

/**
 * @param {(datos: Config) => void} cb
 * @returns {() => void} para dejar de escuchar
 */
export function escucharConfig(cb) {
  return onSnapshot(doc(db, 'config', 'general'), snap => {
    const d = snap.exists() ? snap.data() : {};
    cb({
      colores: Array.isArray(d.colores) && d.colores.length ? d.colores : COLORES_DEFECTO,
      ultimaSecuencia: d.ultimaSecuencia || 0,
      codigosLinea: d.codigosLinea || {},
      codigosOT: d.codigosOT || {},
      // tachado en las OT de la poda certificada por inspectores (si no está cargado: activo)
      tachadoPodaPrivada: d.tachadoPodaPrivada !== false,
      tachadoPodaPrivadaCambio: d.tachadoPodaPrivadaCambio || null,
      rayos: d.rayos || null,   // distancia y tiempo del mapa del clima
      // links a planillas que el supervisor guarda en el menú (Planillas)
      planillas: Array.isArray(d.planillas) ? d.planillas.filter(p => p && p.url) : []
    });
  }, err => { console.warn(err); cb({ colores: COLORES_DEFECTO, ultimaSecuencia: 0, codigosLinea: {}, codigosOT: {}, tachadoPodaPrivada: true, planillas: [] }); });
}

/**
 * Links a planillas del menú del panel (lista completa, en orden).
 * @param {Partial<Planilla>[]} lista
 */
export function guardarPlanillas(lista) {
  anotar('Planillas del menú cambiadas', lista.map(p => p.nombre).join(', '));
  return setDoc(doc(db, 'config', 'general'), {
    // cada planilla lleva un id fijo para poder ocultársela a un supervisor aunque cambie el link
    planillas: lista.map(p => ({ id: p.id || ('P' + Math.random().toString(36).slice(2, 10)),
      nombre: String(p.nombre || '').trim(), url: String(p.url || '').trim() }))
  }, { merge: true });
}

/**
 * Permisos de un usuario (solo los cambia la cuenta de administrador).
 * @param {string} uid
 * @param {Permisos} permisos
 */
export async function guardarPermisos(uid, permisos) {
  await updateDoc(doc(db, 'usuarios', uid), {
    permisos: { ocultos: permisos.ocultos || [], planillasOcultas: permisos.planillasOcultas || [], habilitados: permisos.habilitados || [] },
    perfilado: deleteField()   // hasta la 1.57 el acceso a la app de perfilado era este campo; ahora es el permiso appPerfilado
  });
  anotar('Permisos cambiados', `${await nombreDe(uid)} · ocultos: ${(permisos.ocultos || []).join(', ') || 'ninguno'} · habilitados: ${(permisos.habilitados || []).join(', ') || 'ninguno'}`, uid);
}

/**
 * Mi propio perfil en vivo (para que un cambio de permisos se vea sin volver a entrar).
 * @param {string} uid
 * @param {(datos: Usuario|null) => void} cb
 */
export function escucharMiPerfil(uid, cb) {
  return onSnapshot(doc(db, 'usuarios', uid), s => cb(s.exists() ? s.data() : null), () => {});
}

/**
 * Interruptor del supervisor: tachar o no en las OT la poda que certifican los inspectores.
 * @param {boolean} activo
 * @param {Perfil} perfil
 */
export function guardarTachadoPrivado(activo, perfil) {
  anotar('Opciones cambiadas', `Tachar en las OT la poda de privados: ${activo ? 'sí' : 'no'}`);
  return setDoc(doc(db, 'config', 'general'), {
    tachadoPodaPrivada: !!activo,
    tachadoPodaPrivadaCambio: { fecha: new Date().toISOString(), por: perfil.uid || '', porNombre: perfil.nombre || perfil.usuario || '' }
  }, { merge: true });
}

/**
 * Rayos del mapa del clima: a cuántos km de una línea se cuentan y de cuántos minutos para atrás.
 * @param {{km: number, min: number}} a
 * @param {Perfil} perfil
 */
export function guardarAjustesRayos(a, perfil) {
  anotar('Opciones cambiadas', `Rayos del mapa del clima: ${a.km} km, ${a.min} minutos`);
  return setDoc(doc(db, 'config', 'general'), {
    rayos: { km: a.km, min: a.min, fecha: hoyISO(), porNombre: (perfil && (perfil.nombre || perfil.usuario)) || 'Administrador' }
  }, { merge: true });
}

/**
 * @param {string[]} colores
 */
export function guardarColores(colores) {
  anotar('Colores de jornada cambiados', colores.join(' '));
  return setDoc(doc(db, 'config', 'general'), { colores }, { merge: true });
}

// ---------------- OT ----------------

/**
 * @param {{id: string, data(): any}} snap
 */
function conId(snap) { return { id: snap.id, ...snap.data() }; }

/**
 * OT de una cuadrilla (operario).
 * @param {string} cuadrilla
 * @param {(ots: OT[], meta: any) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharOtsDeCuadrilla(cuadrilla, cb, onError) {
  const q = query(collection(db, 'ots'), where('cuadrilla', '==', cuadrilla));
  return onSnapshot(q, { includeMetadataChanges: true }, s => {
    cb(s.docs.map(conId).sort((a, b) => String(b.fechaEmision).localeCompare(String(a.fechaEmision))), s.metadata);
  }, onError);
}

/**
 * Todas las OT (supervisor).
 * @param {(ots: OT[], meta: any) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharTodasLasOts(cb, onError) {
  return onSnapshot(collection(db, 'ots'), { includeMetadataChanges: true }, s => {
    cb(s.docs.map(conId).sort((a, b) => String(b.nro).localeCompare(String(a.nro))), s.metadata);
  }, onError);
}

/**
 * Una OT, con aviso de si hay cambios guardados en el teléfono sin enviar.
 * @param {string} id
 * @param {(ot: OT|null, estado: {pendiente: boolean, desdeCache: boolean}) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharOt(id, cb, onError) {
  return onSnapshot(doc(db, 'ots', id), { includeMetadataChanges: true }, s => {
    cb(s.exists() ? conId(s) : null, { pendiente: s.metadata.hasPendingWrites, desdeCache: s.metadata.fromCache });
  }, onError);
}

/**
 * Marca un trabajo como realizado en la fecha indicada.
 * No se espera la respuesta del servidor: sin señal queda en cola y se envía sola.
 * Si estaba "en proceso", se conserva ese dato como historial.
 * @param {OT} ot
 * @param {ItemOT} item
 * @param {string} fecha  AAAA-MM-DD
 * @param {Perfil} perfil
 */
export function marcarRealizado(ot, item, fecha, perfil) {
  const previa = (ot.marcas || {})[item.rid];
  /** @type {Marca} */
  const marca = { estado: 'realizado', fecha, por: perfil.uid, nombre: perfil.nombre || '', ts: serverTimestamp() };
  if (previa && previa.estado === 'proceso') marca.proceso = { fecha: previa.fecha, motivo: previa.motivo || '', nombre: previa.nombre || '' };
  return escribirMarca(ot, item, marca, { estado: 'Realizado', fechaEjecucion: fechaAR(fecha) });
}

/**
 * Trabajo hecho a medias: queda "en proceso" con su motivo.
 * @param {OT} ot
 * @param {ItemOT} item
 * @param {string} fecha
 * @param {string} motivo
 * @param {Perfil} perfil
 */
export function marcarEnProceso(ot, item, fecha, motivo, perfil) {
  /** @type {Marca} */
  const marca = { estado: 'proceso', fecha, motivo, por: perfil.uid, nombre: perfil.nombre || '', ts: serverTimestamp() };
  return escribirMarca(ot, item, marca, { estado: 'En proceso', fechaEjecucion: fechaAR(fecha) });
}

/**
 * @param {OT} ot
 * @param {ItemOT} item
 * @param {Marca} marca
 * @param {Partial<Reclamo>} reclamo
 */
function escribirMarca(ot, item, marca, reclamo) {
  const b = writeBatch(db);
  b.update(doc(db, 'ots', ot.id), { [`marcas.${item.rid}`]: marca, actualizado: serverTimestamp() });
  b.update(doc(db, 'reclamos', item.rid), { ...reclamo, otNro: ot.nro, actualizado: serverTimestamp() });
  return b.commit();
}

/**
 * Deshace la última marca. Si era un realizado que venía de "en proceso", vuelve a "en proceso".
 * @param {OT} ot
 * @param {ItemOT} item
 */
export function desmarcar(ot, item) {
  const previa = (ot.marcas || {})[item.rid];
  const b = writeBatch(db);
  if (previa && previa.estado !== 'proceso' && previa.proceso) {
    b.update(doc(db, 'ots', ot.id), {
      [`marcas.${item.rid}`]: { estado: 'proceso', fecha: previa.proceso.fecha, motivo: previa.proceso.motivo, nombre: previa.proceso.nombre || '' },
      actualizado: serverTimestamp()
    });
    b.update(doc(db, 'reclamos', item.rid), { estado: 'En proceso', fechaEjecucion: fechaAR(previa.proceso.fecha), actualizado: serverTimestamp() });
  } else {
    b.update(doc(db, 'ots', ot.id), { [`marcas.${item.rid}`]: deleteField(), actualizado: serverTimestamp() });
    b.update(doc(db, 'reclamos', item.rid), { estado: 'Pendiente', fechaEjecucion: '', actualizado: serverTimestamp() });
  }
  return b.commit();
}

/**
 * Supervisor: marca o quita un trabajo como prioritario dentro de la OT.
 * @param {string} otId
 * @param {string} rid
 * @param {boolean} valor
 */
export function cambiarPrioritario(otId, rid, valor) {
  return updateDoc(doc(db, 'ots', otId), {
    [`prioritarios.${rid}`]: valor ? true : deleteField(), actualizado: serverTimestamp()
  });
}

/**
 * @param {string} otId
 * @param {string} fecha
 * @param {string} texto
 */
export function guardarObservacionJornada(otId, fecha, texto) {
  return updateDoc(doc(db, 'ots', otId), { [`obsJornadas.${fecha}`]: texto, actualizado: serverTimestamp() });
}

/**
 * @param {string} otId
 * @param {string} estado  'abierta' o 'cerrada'
 */
export async function cambiarEstadoOt(otId, estado) {
  await updateDoc(doc(db, 'ots', otId), { estado, actualizado: serverTimestamp() });
  let nro = otId;
  try { const s = await getDoc(doc(db, 'ots', otId)); if (s.exists()) nro = `OT ${s.data().nro} · ${s.data().linea}`; } catch (_) { /* sin dato */ }
  anotar(estado === 'cerrada' ? 'OT cerrada' : 'OT reabierta', nro, otId);
}

// ---------------- Reclamos y emisión de OT (supervisor) ----------------

/**
 * @returns {Promise<Reclamo[]>}
 */
export async function reclamosPendientes() {
  const s = await getDocs(query(collection(db, 'reclamos'), where('estado', 'in', ['Pendiente', 'En proceso'])));
  return s.docs.map(conId);
}

/**
 * Lee varios reclamos por id (para completar datos de OT viejas).
 * @param {string[]} ids
 * @returns {Promise<Reclamo[]>}
 */
export async function leerReclamos(ids) {
  const unicos = [...new Set((ids || []).filter(Boolean))].slice(0, 60);
  const snaps = await Promise.all(unicos.map(id => getDoc(doc(db, 'reclamos', id)).catch(() => null)));
  return snaps.filter(s => s && s.exists()).map(s => ({ id: s.id, ...s.data() }));
}

/**
 * @param {string} rid
 * @param {string} texto
 */
export function guardarTextoOT(rid, texto) {
  return updateDoc(doc(db, 'reclamos', rid), { textoOT: texto, actualizado: serverTimestamp() });
}

/**
 * Emite una OT nueva con los reclamos elegidos.
 * datos: { nro, secuencia, linea, codigoLinea, cuadrilla, encargados[], relevo, observacion }
 * @param {DatosEmision} datos
 * @param {Reclamo[]} reclamos
 * @param {Perfil} perfil
 * @returns {Promise<string>} id de la OT nueva
 */
export async function emitirOt(datos, reclamos, perfil) {
  const items = reclamos.map(r => ({
    rid: r.id,
    pq: textoPiquete(r.piquete),
    txt: r.textoOT || textoInicialOT(r.categoria, r.observacion),
    prio: r.prioridad || '',
    categoria: r.categoria || '',
    fila: categoriaOT(r.categoria),
    coord: r.coordenadas || ''
  })).sort((a, b) => compararPiquetes(a.pq, b.pq));

  const ref = doc(collection(db, 'ots'));
  const b = writeBatch(db);
  b.set(ref, {
    nro: datos.nro,
    linea: datos.linea,
    codigoLinea: datos.codigoLinea || '',
    fechaEmision: hoyISO(),
    hora: horaLocal(),
    encargados: datos.encargados || [],
    relevo: datos.relevo || '',
    // relevamientos que figuran en "Relev.:" (se agregan los de reclamos nuevos mientras la OT está activa)
    relevamientos: datos.relevo ? [{ texto: datos.relevo, fecha: datos.relevCorte || '' }] : [],
    relevCorte: datos.relevCorte || '',
    cuadrilla: datos.cuadrilla,
    observacion: datos.observacion || '',
    estado: 'abierta',
    items,
    marcas: {},
    obsJornadas: {},
    prioritarios: Object.fromEntries((datos.prioritarios || []).map(rid => [rid, true])),
    creadoPor: perfil.uid,
    creado: serverTimestamp(),
    actualizado: serverTimestamp()
  });
  b.set(doc(db, 'config', 'general'), {
    ultimaSecuencia: datos.secuencia,
    codigosLinea: { [datos.linea]: datos.codigoLinea || '' }
  }, { merge: true });
  for (const r of reclamos) {
    b.update(doc(db, 'reclamos', r.id), { otNro: datos.nro, actualizado: serverTimestamp() });
  }
  await b.commit();
  anotar('OT emitida', `OT ${datos.nro} · ${datos.linea} · ${datos.cuadrilla} · ${reclamos.length} reclamo${reclamos.length === 1 ? '' : 's'}`, ref.id);
  return ref.id;
}

export function proximoNroOT(ultimaSecuencia) {
  const sec = (ultimaSecuencia || 0) + 1;
  return { secuencia: sec, nro: formatoNroOT(sec) };
}

// ---------------- Usuarios (supervisor) ----------------

/**
 * @returns {Promise<Usuario[]>}
 */
export async function listarUsuarios() {
  const s = await getDocs(collection(db, 'usuarios'));
  return s.docs.map(conId).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
}

/**
 * Crea un usuario sin cerrar la sesión del supervisor
 * (se usa una segunda instancia de Firebase solo para el alta).
 * @param {{usuario: string, clave: string, nombre: string, rol: Rol, cuadrilla: string, empresa?: string, empresaId?: string}} datos
 * @returns {Promise<string>} uid
 */
export async function crearUsuario({ usuario, clave, nombre, rol, cuadrilla, empresa = '', empresaId = '' }) {
  // En el portal real la cuenta la crea el Apps Script (el alta libre de cuentas está cerrada en Firebase).
  if (URL_ADMIN_USUARIOS) {
    const r = await llamarAdmin({ op: 'crear', usuario: String(usuario).trim().toLowerCase(), clave, nombre, rol, cuadrilla, empresa, empresaId });
    anotar('Usuario creado', `${nombre} (${usuario}) · ${rol}${cuadrilla ? ' · ' + cuadrilla : ''}${empresa ? ' · ' + empresa : ''}`, r.uid);
    return r.uid;
  }
  // Entorno de prueba (sin Apps Script): se crea desde el navegador con una segunda instancia de Firebase
  const secundaria = initializeApp(firebaseConfig, 'alta-' + Date.now());
  try {
    const cred = await createUserWithEmailAndPassword(getAuth(secundaria), correoDeUsuario(usuario), clave);
    await setDoc(doc(db, 'usuarios', cred.user.uid), {
      usuario: String(usuario).trim().toLowerCase(),
      nombre, rol, cuadrilla, ...(rol === 'empresa' ? { empresa, empresaId } : {}), activo: true, creado: serverTimestamp()
    });
    anotar('Usuario creado', `${nombre} (${usuario}) · ${rol}${cuadrilla ? ' · ' + cuadrilla : ''}${empresa ? ' · ' + empresa : ''}`, cred.user.uid);
    return cred.user.uid;
  } finally {
    await deleteApp(secundaria);
  }
}

/**
 * @param {string} uid
 * @param {Partial<Usuario>} cambios
 */
export async function actualizarUsuario(uid, cambios) {
  await updateDoc(doc(db, 'usuarios', uid), cambios);
  const texto = Object.entries(cambios).map(([k, v]) => k === 'activo' ? (v ? 'activado' : 'desactivado') : `${k}: ${v}`).join(' · ');
  anotar('Usuario modificado', `${await nombreDe(uid)} · ${texto}`, uid);
}

/**
 * Crear (op 'crear'), cambiar la contraseña (op 'clave') o eliminar (op 'eliminar') a otro usuario.
 * Lo hace el Apps Script de la planilla APP_Poda, que verifica que quien pide sea supervisor.
 * @param {'crear'|'clave'|'eliminar'} op
 * @param {string} uid
 * @param {string} [clave]
 */
export async function adminUsuario(op, uid, clave) {
  const nombre = op === 'crear' ? '' : await nombreDe(uid);
  const r = await llamarAdmin({ op, uid, clave });
  if (op === 'clave') anotar('Contraseña cambiada', nombre, uid);
  if (op === 'eliminar') anotar('Usuario eliminado', nombre, uid);
  return r;
}

async function llamarAdmin(datos) {
  if (!URL_ADMIN_USUARIOS) throw new Error(SIN_SCRIPT);
  const idToken = await auth.currentUser.getIdToken();
  let r;
  try {
    // texto plano: así el navegador no hace la consulta previa que Apps Script no responde
    const resp = await fetch(URL_ADMIN_USUARIOS, { method: 'POST', body: JSON.stringify({ action: 'adminUsuario', ...datos, idToken }) });
    r = await resp.json();
  } catch (e) {
    throw new Error('No se pudo conectar con el servidor. Revisá la conexión y probá de nuevo.');
  }
  if (!r || !r.ok) throw new Error((r && r.mensaje) || 'No se pudo hacer el cambio.');
  return r;
}

// ---------------- Datos del portal que trae el Apps Script (solo lectura) ----------------

/** portal/termografia, portal/vehiculos o portal/piquetes, en vivo. */
export function escucharPortal(nombre, cb, onError) {
  return onSnapshot(doc(db, 'portal', nombre), s => cb(s.exists() ? s.data() : null), onError);
}

/** Historial de una línea o E.T. (termo_hist) o de un vehículo (veh_hist). */
export async function leerHistorial(coleccion, id) {
  const s = await getDoc(doc(db, coleccion, id));
  return s.exists() ? s.data() : null;
}

// ---------------- Poda peligrosa (supervisor) ----------------

/** Tramos de la app de poda (solo se escucha mientras el supervisor tiene abierta la sección). */
export function escucharPodaTramos(cb, onError) {
  return onSnapshot(collection(db, 'poda_tramos'), s => cb(s.docs.map(conId)), onError);
}

/**
 * Empresas privadas de poda que tienen vanos (las arma la sincronización de APP_Poda), para crear sus usuarios.
 * @returns {Promise<{ id: string, nombre: string, vanos: number }[]>}
 */
export async function empresasPoda() {
  try {
    const s = await getDoc(doc(db, 'poda_empresas', 'indice'));
    return (s.exists() && s.data().empresas) || [];
  } catch (e) { return []; }
}

// ---------------- Poda privada (supervisor) ----------------

/** Casos para revisar: reclamos de poda que pueden coincidir con un vano certificado. */
export function escucharRevisar(cb, onError) {
  return onSnapshot(query(collection(db, 'poda_revisar'), where('estado', '==', 'pendiente')), s => {
    cb(s.docs.map(conId).sort((a, b) => String(a.lineaReclamo).localeCompare(String(b.lineaReclamo), 'es') ||
      compararPiquetes(a.piquete, b.piquete)));
  }, onError);
}

/** El supervisor confirma que el reclamo es la poda del vano certificado: se cierra y se tacha en la OT. */
export async function confirmarPrivado(rev, cand, perfil) {
  const rRef = doc(db, 'reclamos', rev.id);
  const snap = await getDoc(rRef);
  const b = writeBatch(db);
  const cierre = { estado: 'confirmado', elegido: cand.clave, resolvio: perfil.nombre || perfil.email || '', resuelto: serverTimestamp() };
  if (!snap.exists() || !['Pendiente', 'En proceso'].includes(snap.data().estado)) {
    b.update(doc(db, 'poda_revisar', rev.id), cierre);
    await b.commit();
    return 'El reclamo ya no estaba pendiente; se sacó de la lista.';
  }
  const r = snap.data();
  b.update(rRef, {
    estado: ESTADO_PRIVADO,
    fechaEjecucion: fechaAR(cand.fecha),
    privado: {
      tramoId: cand.tramoId, clave: cand.clave, vano: cand.vano, linea: rev.linea || '', empresa: cand.empresa || '',
      fecha: cand.fecha || '', porNombre: cand.porNombre || '', estadoPrevio: r.estado, fechaPrevia: r.fechaEjecucion || '',
      manual: true, confirmadoPor: perfil.nombre || perfil.email || ''
    },
    actualizado: serverTimestamp()
  });
  if (r.otNro) {
    const ots = await getDocs(query(collection(db, 'ots'), where('nro', '==', r.otNro)));
    ots.forEach(o => b.update(o.ref, {
      [`privados.${rev.id}`]: { fecha: cand.fecha || '', empresa: cand.empresa || '', vano: cand.vano || '', porNombre: cand.porNombre || '' },
      actualizado: serverTimestamp()
    }));
  }
  b.update(doc(db, 'poda_revisar', rev.id), cierre);
  await b.commit();
  return '';
}

/** No es la misma poda: el reclamo sigue pendiente para la cuadrilla. */
export function descartarRevisar(rev, perfil) {
  return updateDoc(doc(db, 'poda_revisar', rev.id), {
    estado: 'descartado', resolvio: perfil.nombre || perfil.email || '', resuelto: serverTimestamp()
  });
}

/** Cantidad de casos para revisar (para el menú del panel). */
export function contarRevisar(cb) {
  return onSnapshot(query(collection(db, 'poda_revisar'), where('estado', '==', 'pendiente')), s => cb(s.size), () => cb(0));
}

// ---------------- Recordatorios personales (usuarios/{uid}/recordatorios) ----------------

/**
 * Mis recordatorios en vivo. Cada usuario solo puede leer los suyos (reglas de Firebase).
 * @param {string} uid
 * @param {(lista: Recordatorio[]) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharRecordatorios(uid, cb, onError) {
  return onSnapshot(collection(db, 'usuarios', uid, 'recordatorios'),
    s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), onError || (() => {}));
}

/**
 * Crea (sin id) o modifica un recordatorio. Funciona sin señal: se envía al volver la conexión.
 * @param {string} uid
 * @param {string} id  vacío para uno nuevo
 * @param {Partial<Recordatorio>} datos
 */
export function guardarRecordatorio(uid, id, datos) {
  const col = collection(db, 'usuarios', uid, 'recordatorios');
  const ref = id ? doc(col, id) : doc(col);
  const extra = id ? {} : { creado: serverTimestamp() };
  return setDoc(ref, { ...datos, ...extra, actualizado: serverTimestamp() }, { merge: true });
}

/**
 * @param {string} uid
 * @param {string} id
 */
export function borrarRecordatorio(uid, id) {
  return deleteDoc(doc(db, 'usuarios', uid, 'recordatorios', id));
}

// ---------------- Herramientas y pañol (los escribe el Apps Script InventarioDatos.gs) ----------------

export function escucharInv(nombre, cb, onError) {
  return onSnapshot(doc(db, 'inv', nombre), s => cb(s.exists() ? s.data() : null), onError || (() => {}));
}

/** Todas las herramientas: inv/resumen dice en cuántas partes está la lista (inv/equipos_0, _1, …). */
export function escucharEquipos(cb, onError) {
  let subs = [], partes = [];
  const cerrar = () => { subs.forEach(u => u()); subs = []; };
  const r = onSnapshot(doc(db, 'inv', 'resumen'), s => {
    const res = s.exists() ? s.data() : null;
    cerrar();
    if (!res) return cb(null, null);
    partes = new Array(res.partes || 1).fill(null);
    partes.forEach((_, i) => subs.push(onSnapshot(doc(db, 'inv', 'equipos_' + i), d => {
      partes[i] = d.exists() ? (d.data().lista || []) : [];
      if (partes.every(p => p)) cb(partes.flat(), res);
    }, onError || (() => {}))));
  }, onError || (() => {}));
  return () => { r(); cerrar(); };
}

/** Remitos históricos (de la planilla vieja de remitos), un documento por año. */
export function escucharRemitosHist(cb, onError) {
  return onSnapshot(collection(db, 'remitos_hist'),
    s => cb(s.docs.flatMap(d => (d.data().remitos || []).map(r => ({ ...r, anio: d.id })))), onError || (() => {}));
}

/** Solo el administrador: reemplaza el historial con el archivo generado desde la planilla de remitos. */
export async function importarRemitosHist(remitos) {
  const porAnio = {};
  remitos.forEach(r => { const a = (r.f || '').slice(0, 4) || 'sin-fecha'; (porAnio[a] = porAnio[a] || []).push(r); });
  const actuales = await getDocs(collection(db, 'remitos_hist'));
  const b = writeBatch(db);
  actuales.docs.forEach(d => { if (!porAnio[d.id]) b.delete(d.ref); });
  Object.entries(porAnio).forEach(([a, lista]) => b.set(doc(db, 'remitos_hist', a), { remitos: lista, importado: serverTimestamp() }));
  await b.commit();
  return Object.keys(porAnio).length;
}

// ---------------- Destinatarios de remitos ----------------
// Base propia del portal (reglas v15): la ven y la editan quienes tienen habilitado "Emitir remitos".

/**
 * @param {(lista: Destinatario[]) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharDestinatarios(cb, onError) {
  return onSnapshot(collection(db, 'destinatarios'),
    s => cb(s.docs.map(d => /** @type {Destinatario} */ ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.senor || a.nombre || '').localeCompare(b.senor || b.nombre || '', 'es'))),
    onError || (() => {}));
}

const CAMPOS_DEST = ['clase', 'senor', 'nombre', 'tel', 'localidad', 'domicilio', 'cp', 'provincia', 'cuit', 'ubic', 'div', 'notas'];
const limpiarDest = d => {
  /** @type {Record<string, any>} */
  const o = {};
  CAMPOS_DEST.forEach(k => { o[k] = String(d[k] ?? '').trim().slice(0, 300); });
  if (!['persona', 'deposito', 'taller', 'laboratorio'].includes(o.clase)) o.clase = 'persona';
  o.activo = d.activo !== false;
  return o;
};

/** Crea (sin id) o actualiza un destinatario. Devuelve el id. */
export async function guardarDestinatario(id, datos) {
  /** @type {Record<string, any>} */
  const o = { ...limpiarDest(datos), actualizado: serverTimestamp(), por: (auth.currentUser && auth.currentUser.email) || '' };
  if (id) { await setDoc(doc(db, 'destinatarios', id), o, { merge: true }); anotar('Destinatario modificado', o.nombre || o.senor, id); return id; }
  const ref = await addDoc(collection(db, 'destinatarios'), { ...o, creado: serverTimestamp() });
  anotar('Destinatario nuevo', o.nombre || o.senor, ref.id);
  return ref.id;
}

/** Solo el ubic de un destinatario (se guarda solo la primera vez que se emite con una ubicación elegida). */
export async function ponerUbicDestinatario(id, ubic) {
  await setDoc(doc(db, 'destinatarios', id), { ubic: String(ubic).slice(0, 300) }, { merge: true });
}

/** Carga inicial desde el archivo armado con la planilla de remitos (solo si la base está vacía). */
export async function importarDestinatarios(lista) {
  const actuales = await getDocs(collection(db, 'destinatarios'));
  if (!actuales.empty) throw new Error('La base ya tiene destinatarios: la carga inicial solo se hace una vez.');
  for (let i = 0; i < lista.length; i += 400) {
    const b = writeBatch(db);
    lista.slice(i, i + 400).forEach(d => b.set(doc(collection(db, 'destinatarios')), { ...limpiarDest(d), creado: serverTimestamp(), importado: true }));
    await b.commit();
  }
  anotar('Destinatarios importados', lista.length + ' destinatarios');
  return lista.length;
}

// ---------------- Mensaje del administrador (Inicio) ----------------

/** @param {(m: {texto?: string, desde?: string, hasta?: string, por?: string} | null) => void} cb */
export function escucharMensaje(cb) {
  return onSnapshot(doc(db, 'avisos', 'mensaje'), s => cb(s.exists() ? /** @type {any} */ (s.data()) : null), () => cb(null));
}
/** Solo el administrador. texto vacío = sin mensaje. */
export async function guardarMensaje(texto, hasta = '') {
  await setDoc(doc(db, 'avisos', 'mensaje'), { texto: String(texto).trim().slice(0, 600), hasta: String(hasta || ''), por: (autor && autor.nombre) || NOMBRE_DUENO, en: serverTimestamp() });
  anotar(texto ? 'Mensaje para todos' : 'Mensaje quitado', String(texto).slice(0, 80));
}

// ---------------- Remitos del portal ----------------
// Los emite y anula el Apps Script (RemitosPortal.gs), que escribe en las planillas y guarda el remito en "remitos".

/**
 * Todos los remitos del portal, en vivo (los más nuevos primero).
 * @param {(lista: Remito[]) => void} cb
 * @param {(err: Error) => void} [onError]
 */
export function escucharRemitos(cb, onError) {
  return onSnapshot(collection(db, 'remitos'),
    s => cb(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''))),
    onError || (() => {}));
}

async function llamarRemitos(cuerpo) {
  if (!URL_ADMIN_USUARIOS) throw new Error(SIN_SCRIPT);
  const idToken = await auth.currentUser.getIdToken();
  let r;
  try {
    const resp = await fetch(URL_ADMIN_USUARIOS, { method: 'POST', body: JSON.stringify({ action: 'remitoPortal', idToken, ...cuerpo }) });
    r = await resp.json();
  } catch (e) {
    const err = /** @type {ErrorConConexion} */ (new Error('No se pudo conectar con el servidor. Revisá la conexión y probá de nuevo (si el remito se llegó a registrar, no se duplica).'));
    err.conexion = true;
    throw err;
  }
  if (!r || !r.ok) throw new Error((r && r.mensaje) || 'No se pudo registrar el remito.');
  return r.remito;
}

/**
 * Emite un remito. id: identificador generado una sola vez por formulario (evita duplicados si se reintenta).
 * @param {string} id
 * @param {Partial<Remito>} remito  lo que arma el formulario (el número y el resto los completa el Apps Script)
 */
export async function emitirRemito(id, remito) {
  const r = await llamarRemitos({ op: 'emitir', id, remito });
  const d = remito.destino || /** @type {any} */ ({});
  anotar('Remito emitido', `${(r && r.nro) || ''} · ${d.nombre || d.senor || ''} · ${(remito.items || []).length} renglón(es)`, id);
  return r;
}

/**
 * Anula un remito emitido y sin firmar (el script agrega los movimientos contrarios).
 * @param {string} id
 * @param {string} motivo
 */
export async function anularRemito(id, motivo) {
  const r = await llamarRemitos({ op: 'anular', id, motivo });
  anotar('Remito anulado', `${(r && r.nro) || id} · motivo: ${motivo}`, id);
  return r;
}

/**
 * Marca un remito como firmado (por ahora a mano; en la etapa 3, al subir el escaneo).
 * @param {string} id
 * @param {{uid: string, nombre: string}} quien
 */
export async function marcarRemitoFirmado(id, quien) {
  await updateDoc(doc(db, 'remitos', id), { estado: 'firmado', firmadoPor: quien, firmadoEn: new Date().toISOString() });
  let nro = id;
  try { const s = await getDoc(doc(db, 'remitos', id)); if (s.exists()) nro = s.data().nro || id; } catch (_) { /* sin dato */ }
  anotar('Remito firmado', nro, id);
}

// ---------------- Licencias, francos y 63o del personal ----------------
// francos/indice: lista de meses y estado de la sincronización (lo escribe el Apps Script FrancosSync.gs).
// francos/{AAAA-MM}: el mes. El portal solo cambia las marcas (m.<agente>), los feriados (fer), act y por.

/**
 * @param {(d: FrancosIndice|null) => void} cb
 * @param {(e: any) => void} [onError]
 */
export function escucharFrancosIndice(cb, onError) {
  return onSnapshot(doc(db, 'francos', 'indice'), s => cb(s.exists() ? /** @type {FrancosIndice} */ (s.data()) : null), onError || (() => {}));
}

/**
 * @param {string} mes  '2027-03'
 * @param {(d: FrancosMes|null, pendiente: boolean) => void} cb
 * @param {(e: any) => void} [onError]
 */
export function escucharFrancosMes(mes, cb, onError) {
  return onSnapshot(doc(db, 'francos', mes), { includeMetadataChanges: true },
    s => cb(s.exists() ? /** @type {FrancosMes} */ ({ id: s.id, ...s.data() }) : null, !!(s.metadata && s.metadata.hasPendingWrites)),
    onError || (() => {}));
}

/**
 * Lee un mes una sola vez (para el PDF del año).
 * @param {string} mes
 * @returns {Promise<FrancosMes|null>}
 */
export async function leerFrancosMes(mes) {
  const s = await getDoc(doc(db, 'francos', mes));
  return s.exists() ? /** @type {FrancosMes} */ ({ id: s.id, ...s.data() }) : null;
}

/**
 * Guarda marcas de uno o varios agentes y/o los feriados de un mes.
 * @param {string} mes
 * @param {{m?: Object<string, string>, fer?: string}} cambios
 * @param {string} detalle  para el registro de actividad
 */
export function guardarFrancos(mes, cambios, detalle) {
  /** @type {Object<string, any>} */
  const upd = { act: serverTimestamp(), por: String((autor && autor.nombre) || (auth.currentUser && auth.currentUser.email) || '').slice(0, 80) };
  Object.entries(cambios.m || {}).forEach(([id, txt]) => { upd['m.' + id] = txt; });
  if (typeof cambios.fer === 'string') upd.fer = cambios.fer;
  anotar(typeof cambios.fer === 'string' ? 'Feriados cambiados' : 'Licencias y francos cargados', detalle, 'francos/' + mes);
  return updateDoc(doc(db, 'francos', mes), upd);
}

/**
 * Le pide al script de la planilla de francos que sincronice (web app de FrancosSync.gs).
 *   'actualizar': la planilla pasa al portal (y lo del portal a la planilla). Es el botón "Actualizar".
 *   'subir': solo lo cargado en el portal pasa a la planilla (se llama solo después de cada carga).
 * @param {'actualizar'|'subir'} accion
 * @param {string} [mes]  mes que se está viendo (se revisa siempre al actualizar)
 * @returns {Promise<{ok: boolean, msg: string, ocupado?: boolean}>}
 */
export async function sincronizarFrancos(accion, mes) {
  if (!URL_FRANCOS_SCRIPT) throw new Error('Falta publicar el script de la planilla de francos.');
  if (!auth.currentUser) throw new Error('Sin sesión.');
  const token = await auth.currentUser.getIdToken();
  const resp = await fetch(URL_FRANCOS_SCRIPT, { method: 'POST', body: JSON.stringify({ accion, mes: mes || '', token }) });
  const r = await resp.json();
  return { ok: !!r.ok, msg: String(r.msg || ''), ocupado: !!r.ocupado };
}

/**
 * Ubicación de cuadrillas: la responde el script del tablero de licencias (Cuadrillas.gs), que revisa el permiso
 * con la sesión del usuario. 'actualizar' lee antes las Novedades de ayer y de hoy y carga las licencias.
 * @param {'leer'|'actualizar'} accion
 */
export async function pedirUbicacion(accion) {
  if (!auth.currentUser) throw new Error('Sin sesión.');
  const token = await auth.currentUser.getIdToken();
  const resp = await fetch(URL_TABLERO_LICENCIAS, { method: 'POST', body: JSON.stringify({ accion, token }) });
  if (!resp.ok) throw new Error('el script respondió ' + resp.status + '.');
  const r = await resp.json();
  if (!r.ok) throw new Error(r.msg || 'el script no respondió bien.');
  return r;
}

// ---------------- Trabajos con tensión (TcT) ----------------

/**
 * Todos los trabajos TcT (pendientes y realizados).
 * @param {(lista: any[]) => void} cb
 * @param {(e: Error) => void} [onError]
 */
export function escucharTct(cb, onError) {
  return onSnapshot(collection(db, 'tct'), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), onError || (() => {}));
}

const TIPOS_TCT_OK = ['Nido', 'Poda', 'Hilo', 'Otro'];
const limpiarTct = (/** @type {any} */ t) => ({
  linea: String(t.linea || '').trim().slice(0, 120),
  ubicacion: String(t.ubicacion || '').trim().slice(0, 80),
  tipo: TIPOS_TCT_OK.includes(t.tipo) ? t.tipo : 'Otro',
  descripcion: String(t.descripcion || '').trim().slice(0, 600),
  fecha: /^\d{4}-\d{2}-\d{2}$/.test(t.fecha || '') ? t.fecha : '',
  maps: String(t.maps || '').trim().slice(0, 300)
});
const quienSoy = () => ({ uid: (auth.currentUser && auth.currentUser.uid) || '', nombre: String((autor && autor.nombre) || (auth.currentUser && auth.currentUser.email) || '').slice(0, 80) });

/**
 * Guarda una foto ya achicada (JPEG en base64, sin el "data:...").
 * @param {string} tctId
 * @param {string} b64
 * @returns {Promise<string>} id de la foto
 */
export async function subirFotoTct(tctId, b64) {
  const ref = await addDoc(collection(db, 'tct_fotos'), { tct: tctId, data: b64, creado: serverTimestamp(), por: quienSoy().nombre });
  return ref.id;
}

/** @type {Map<string, Promise<string>>} */
const fotosTctCache = new Map();
/** Data URL de una foto (se guarda en memoria mientras dura la sesión). */
export function fotoTct(id) {
  if (!fotosTctCache.has(id)) {
    fotosTctCache.set(id, getDoc(doc(db, 'tct_fotos', id)).then(d => {
      const x = d.exists() ? d.data() : null;
      return x && x.data ? 'data:image/jpeg;base64,' + x.data : '';
    }).catch(e => { fotosTctCache.delete(id); throw e; }));
  }
  return /** @type {Promise<string>} */ (fotosTctCache.get(id));
}

/**
 * Crea (sin id) o modifica un trabajo TcT. Las fotos nuevas se suben antes y se agregan a la lista.
 * @param {string} id
 * @param {any} datos  linea, ubicacion, tipo, descripcion, fecha, maps
 * @param {string[]} fotosNuevas  JPEG en base64
 * @param {string[]} [fotosQuedan]  ids de las fotos que ya tenía y se conservan
 */
export async function guardarTct(id, datos, fotosNuevas = [], fotosQuedan = []) {
  const o = limpiarTct(datos);
  const ref = id ? doc(db, 'tct', id) : doc(collection(db, 'tct'));
  const ids = [];
  for (const b64 of fotosNuevas.slice(0, 8)) ids.push(await subirFotoTct(ref.id, b64));
  const fotos = [...fotosQuedan, ...ids].slice(0, 8);
  if (id) {
    await updateDoc(ref, { ...o, fotos, actualizado: serverTimestamp() });
    anotar('Trabajo TcT modificado', `${o.linea} · ${o.ubicacion}`, ref.id);
  } else {
    await setDoc(ref, { ...o, fotos, estado: 'pendiente', realizado: null, creado: serverTimestamp(), por: quienSoy(), actualizado: serverTimestamp() });
    anotar('Trabajo TcT nuevo', `${o.linea} · ${o.ubicacion} · ${o.descripcion}`.slice(0, 300), ref.id);
  }
  return ref.id;
}

/** Fotos que se sacaron de un trabajo: se borran de la base. */
export async function borrarFotosTct(ids) {
  for (const f of ids) { await deleteDoc(doc(db, 'tct_fotos', f)); fotosTctCache.delete(f); }
}

/**
 * Marca un trabajo como realizado (con observación) o lo vuelve a pendiente.
 * @param {any} t  el trabajo (para el registro)
 * @param {boolean} hecho
 * @param {string} [obs]
 */
export async function marcarTct(t, hecho, obs = '') {
  const realizado = hecho ? { fecha: hoyISO(), por: quienSoy().nombre, obs: String(obs || '').trim().slice(0, 300) } : null;
  await updateDoc(doc(db, 'tct', t.id), { estado: hecho ? 'realizado' : 'pendiente', realizado, actualizado: serverTimestamp() });
  anotar(hecho ? 'Trabajo TcT realizado' : 'Trabajo TcT vuelto a pendiente', `${t.linea} · ${t.ubicacion}${obs ? ' · ' + obs : ''}`.slice(0, 300), t.id);
}

/** Borra un trabajo y sus fotos (solo el administrador). */
export async function borrarTct(t) {
  await borrarFotosTct(t.fotos || []);
  await deleteDoc(doc(db, 'tct', t.id));
  anotar('Trabajo TcT borrado', `${t.linea} · ${t.ubicacion}`, t.id);
}

/**
 * Carga inicial desde el archivo armado con el Word "PARA TcT" (solo si no hay trabajos).
 * @param {{items: any[]}} archivo
 * @param {(hechos: number, total: number) => void} [avance]
 */
export async function importarTct(archivo, avance) {
  const actuales = await getDocs(collection(db, 'tct'));
  if (!actuales.empty) throw new Error('Ya hay trabajos TcT cargados: la carga inicial se hace una sola vez.');
  const items = (archivo && archivo.items) || [];
  let n = 0;
  for (const it of items) {
    const ref = doc(collection(db, 'tct'));
    const ids = [];
    for (const b64 of (it.fotos || []).slice(0, 8)) ids.push(await subirFotoTct(ref.id, b64));
    await setDoc(ref, { ...limpiarTct(it), fotos: ids, estado: 'pendiente', realizado: null, creado: serverTimestamp(), por: quienSoy(), actualizado: serverTimestamp(), importado: true });
    n++;
    if (avance) avance(n, items.length);
  }
  anotar('Trabajos TcT importados', `${n} trabajos del Word`, '');
  return n;
}

// ---------------- Maquetas 3D ----------------
// maquetas/{id}: ficha (nombre, fecha, tapa, "datos" con las vistas y la lista de fotos). maquetas_archivos/{id}__{clave}__{n}:
// el modelo y las imágenes en base64, en pedazos (un documento de Firestore no puede pasar de 1 MB).

const PEDAZO_MAQUETA = 700000;
const docMaq = (id, clave, n = 0) => doc(db, 'maquetas_archivos', `${id}__${clave}__${n}`);

/**
 * @param {(lista: any[]) => void} cb
 * @param {(e: Error) => void} [onError]
 */
export function escucharMaquetas(cb, onError) {
  return onSnapshot(collection(db, 'maquetas'), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), onError || (() => {}));
}

/** @type {Map<string, Promise<string>>} */
const maquetasCache = new Map();
/**
 * Contenido de una maqueta: el texto si es JSON, o una dirección para mostrar si es una imagen ('' si no está cargado).
 * @param {string} id
 * @param {string} clave  modelo, suelo, mini, v000 (foto común) o t000 (térmica)
 * @returns {Promise<string>}
 */
export function archivoMaqueta(id, clave) {
  const k = id + '|' + clave;
  if (!maquetasCache.has(k)) {
    maquetasCache.set(k, (async () => {
      const d = await getDoc(docMaq(id, clave));
      if (!d.exists()) { maquetasCache.delete(k); return ''; }
      const x = d.data();
      const resto = await Promise.all(Array.from({ length: (x.partes || 1) - 1 }, (_, i) => getDoc(docMaq(id, clave, i + 1))));
      if (resto.some(r => !r.exists())) { maquetasCache.delete(k); return ''; }
      const data = x.data + resto.map(r => r.data().data).join('');
      return x.tipo === 'json' ? data : 'data:image/jpeg;base64,' + data;
    })().catch(e => { maquetasCache.delete(k); throw e; }));
  }
  return /** @type {Promise<string>} */ (maquetasCache.get(k));
}

const aBase64 = (/** @type {Blob} */ b) => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => mal(r.error);
  r.readAsDataURL(b);
});

/**
 * Sube una parte de una maqueta (un archivo .maqueta ya leído). Si se corta, se puede volver a cargar: pisa lo mismo.
 * @param {PaqueteMaqueta} p
 * @param {() => void} [avance]  se llama por cada contenido guardado
 */
export async function cargarParteMaqueta(p, avance) {
  const m = p.meta, fotos = m.fotos || [];
  // La ficha va primero: si faltan las reglas o el permiso, falla acá y no después de subir todo
  await setDoc(doc(db, 'maquetas', p.id), {
    nombre: String(m.nombre || p.id).slice(0, 80), fecha: String(m.fecha || '').slice(0, 10), nota: String(m.nota || '').slice(0, 300),
    tapa: m.tapa || '', nFotos: fotos.length, nRevisar: fotos.filter(f => f.o).length, de: p.de,
    datos: JSON.stringify({ base: m.base, vistas: m.vistas, carteles: m.carteles, fotos }),
    actualizado: serverTimestamp(), por: quienSoy().nombre
  }, { merge: true });
  const cola = [...p.archivos];
  const obrero = async () => {
    for (let a = cola.shift(); a; a = cola.shift()) {
      const texto = a.t === 'json' ? await a.blob.text() : /** @type {string} */ (await aBase64(a.blob));
      const n = Math.max(1, Math.ceil(texto.length / PEDAZO_MAQUETA));
      for (let i = n - 1; i >= 0; i--) {
        await setDoc(docMaq(p.id, a.k, i), { maqueta: p.id, tipo: a.t, partes: n, data: texto.slice(i * PEDAZO_MAQUETA, (i + 1) * PEDAZO_MAQUETA) });
      }
      maquetasCache.delete(p.id + '|' + a.k);
      if (avance) avance();
    }
  };
  await Promise.all([obrero(), obrero(), obrero()]);
  await updateDoc(doc(db, 'maquetas', p.id), { ['partes.p' + p.parte]: true });
  anotar('Maqueta 3D cargada', `${m.nombre} · archivo ${p.parte} de ${p.de}`, p.id);
}

/** Borra una maqueta con su modelo y sus fotos (solo el administrador). */
export async function borrarMaqueta(m) {
  const s = await getDocs(query(collection(db, 'maquetas_archivos'), where('maqueta', '==', m.id)));
  for (const d of s.docs) await deleteDoc(d.ref);
  await deleteDoc(doc(db, 'maquetas', m.id));
  for (const k of [...maquetasCache.keys()]) if (k.startsWith(m.id + '|')) maquetasCache.delete(k);
  anotar('Maqueta 3D borrada', m.nombre, m.id);
}

// ---------------- Datos de demostración (solo entorno de prueba) ----------------
// data/demo.json tiene datos ficticios: { colección: { id: datos } } (inv e inv_hist incluidos).
// Nunca corre contra la base real: además de este control, la base real no tiene reglas que lo permitan.

const COLECCIONES_DEMO = ['tecnico', 'reclamos', 'ots', 'poda_tramos', 'poda_revisar', 'lineas', 'config', 'portal', 'termo_hist',
  'veh_hist', 'inv', 'inv_hist', 'remitos', 'remitos_hist', 'destinatarios', 'avisos', 'tct', 'tct_fotos'];

function soloPrueba() {
  if (!ES_PRUEBA || firebaseConfig.projectId !== 'ot-cuadrillas-prueba') throw new Error('Esto solo funciona en el entorno de prueba.');
}

async function escribirEnLotes(ops, avance) {
  for (let i = 0; i < ops.length; i += 400) {
    const lote = writeBatch(db);
    ops.slice(i, i + 400).forEach(f => f(lote));
    await lote.commit();
    if (avance) avance(Math.min(i + 400, ops.length), ops.length);
  }
}

/** Carga los datos de demostración (pisa los documentos con el mismo id). Devuelve cuántos escribió. */
export async function cargarDemo(avance) {
  soloPrueba();
  const resp = await fetch(new URL('../data/demo.json', import.meta.url));
  if (!resp.ok) throw new Error('No se pudo leer data/demo.json.');
  const demo = await resp.json();
  const ops = [];
  for (const [col, docs] of Object.entries(demo)) {
    for (const [id, datos] of Object.entries(docs)) ops.push(l => l.set(doc(db, col, id), { ...datos, demo: true }));
  }
  await escribirEnLotes(ops, avance);
  return ops.length;
}

/** Vacía la base de prueba: borra todo lo de las colecciones de datos y los usuarios de demostración. */
export async function vaciarDemo(avance) {
  soloPrueba();
  const ops = [];
  for (const col of COLECCIONES_DEMO) {
    const snap = await getDocs(collection(db, col));
    snap.docs.forEach(d => ops.push(l => l.delete(d.ref)));
  }
  const usuarios = await getDocs(collection(db, 'usuarios'));
  usuarios.docs.filter(d => d.data().demo).forEach(d => ops.push(l => l.delete(d.ref)));
  await escribirEnLotes(ops, avance);
  return ops.length;
}

/** Cuántos documentos hay en cada colección de datos (para mostrar el estado de la base de prueba). */
export async function contarDemo() {
  soloPrueba();
  const out = {};
  for (const col of COLECCIONES_DEMO.concat('usuarios')) out[col] = (await getDocs(collection(db, col))).size;
  return out;
}

// ---------------- Registro de errores de los usuarios ----------------

/** Guarda un error ocurrido en el navegador de un usuario (lo arma js/errores.js). */
export function registrarError(datos) {
  return setDoc(doc(collection(db, 'errores')), { ...datos, fecha: serverTimestamp() });
}

/**
 * Todos los errores registrados, del más nuevo al más viejo (solo el administrador).
 * @returns {Promise<ErrorRegistrado[]>}
 */
export async function listarErrores() {
  const s = await getDocs(collection(db, 'errores'));
  const ms = f => !f ? 0 : typeof f.toDate === 'function' ? f.toDate().getTime() : new Date(f).getTime();
  return s.docs.map(d => /** @type {ErrorRegistrado} */ ({ id: d.id, ...d.data(), ms: ms(d.data().fecha) })).sort((a, b) => b.ms - a.ms);
}

/**
 * @param {string[]} ids
 */
export async function borrarErrores(ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const lote = writeBatch(db);
    ids.slice(i, i + 400).forEach(id => lote.delete(doc(db, 'errores', id)));
    await lote.commit();
  }
}

// ---------------- Panel técnico (solo el administrador) ----------------

/**
 * Cada vez que alguien abre el portal queda anotado con qué versión y desde qué navegador.
 * @param {string} uid
 * @param {Omit<Conexion, 'uid'|'ms'|'fecha'>} datos
 */
export function registrarConexion(uid, datos) {
  return setDoc(doc(db, 'conexiones', uid), { ...datos, fecha: serverTimestamp() });
}

const msDe = f => !f ? 0 : typeof f.toDate === 'function' ? f.toDate().getTime() : new Date(f).getTime();

/**
 * @returns {Promise<Conexion[]>}
 */
export async function listarConexiones() {
  const s = await getDocs(collection(db, 'conexiones'));
  return s.docs.map(d => /** @type {Conexion} */ ({ uid: d.id, ...d.data(), ms: msDe(d.data().fecha) })).sort((a, b) => b.ms - a.ms);
}

/**
 * Última vez que cambió un dato que viene de una planilla (para el "Actualizado" de cada pantalla).
 * fuente: 'doc:col/id' (un documento con campo actualizado) o 'col:coleccion' (el más reciente de la colección).
 * @returns {Promise<number>} milisegundos, o 0 si no se sabe
 */
export async function ultimoCambio(fuente) {
  const [tipo, ruta] = fuente.split(':');
  if (tipo === 'doc') {
    const [c, id] = ruta.split('/');
    const s = await getDoc(doc(db, c, id));
    return s.exists() ? msDe(s.data().actualizado) : 0;
  }
  const s = await getDocs(query(collection(db, ruta), orderBy('actualizado', 'desc'), limit(1)));
  return s.empty ? 0 : msDe(s.docs[0].data().actualizado);
}

/**
 * En vivo: última vez que cambió un dato (para "Flujo de la información").
 * ruta: 'coleccion' (se escucha solo el documento más nuevo según campo) o 'coleccion/documento'.
 * items: en "remitos", solo cuentan los que tienen renglones de esa clase (hta, panol).
 * @param {{ruta: string, campo: string, items?: string[]}} f
 * @param {(ms: number, datos?: any) => void} cb  milisegundos, o 0 si no se sabe; datos: el documento, si es uno fijo
 * @param {(e: any) => void} onError
 */
export function escucharUltimoCambio(f, cb, onError) {
  const [col, id] = f.ruta.split('/');
  const fecha = d => msDe(f.campo.split('.').reduce((o, k) => o && o[k], d));
  if (id) return onSnapshot(doc(db, col, id), s => cb(s.exists() ? fecha(s.data()) : 0, s.exists() ? s.data() : null), onError);
  return onSnapshot(query(collection(db, col), orderBy(f.campo, 'desc'), limit(f.items ? 10 : 1)), s => {
    const docs = s.docs.map(d => d.data()).filter(d => !f.items || (d.items || []).some(it => f.items.includes(it.k)));
    cb(docs.length ? fecha(docs[0]) : 0);
  }, onError);
}

/** En vivo: tecnico/estado o tecnico/consumo (solo los lee el administrador; al resto no le llega nada). */
export function escucharTecnico(nombre, cb) {
  return onSnapshot(doc(db, 'tecnico', nombre), s => cb(s.exists() ? { ...s.data(), ms: msDe(s.data().fecha) } : null), () => {});
}

/** Consumo del plan gratis que deja el Apps Script (ConsumosPortal.gs) en tecnico/consumo. */
export async function leerConsumo() {
  const s = await getDoc(doc(db, 'tecnico', 'consumo'));
  return s.exists() ? { ...s.data(), ms: msDe(s.data().fecha) } : null;
}

/** Estado que deja el Apps Script (PanelTecnico.gs) y la última vez que cambió cada dato que trae. */
export async function leerEstadoTecnico() {
  const leer = async (col, id) => { try { const s = await getDoc(doc(db, col, id)); return s.exists() ? s.data() : null; } catch (e) { return null; } };
  const [script, termo, vehiculos, panol, inv] = await Promise.all([
    leer('tecnico', 'estado'), leer('portal', 'termografia'), leer('portal', 'vehiculos'), leer('inv', 'panol'), leer('inv', 'resumen')]);
  return {
    script: script ? { ...script, ms: msDe(script.fecha) } : null,
    datos: /** @type {[string, any][]} */ ([
      ['Puntos calientes (RAT - Termografía)', termo], ['Vehículos', vehiculos],
      ['Pañol', panol], ['Inventario de herramientas', inv]
    ]).map(([nombre, d]) => ({ nombre, existe: !!d, ms: d ? msDe(d.actualizado) : 0 }))
  };
}
