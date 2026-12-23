// Lógica pura (sin Firebase ni DOM): categorías, jornadas, fechas y orden.
// Se usa en la app y en el generador de PDF.

export const CATEGORIAS_OT = [
  'PODA', 'NIDO', 'AISLADORES', 'CONDUCTORES', 'HILO DE GUARDIA', 'PUESTA A TIERRA', 'OTROS'
];

export const COLORES_DEFECTO = ['#29B6F6', '#E53935', '#43A047', '#8E24AA', '#FB8C00'];
export const MAX_JORNADAS = 5;

export const PRIORIDAD_FONDO = {
  Rojo: '#FF7C80',
  Amarillo: '#FFE699',
  Verde: '#C6E0B4'
};

/** Categoría del relevamiento -> fila de la OT. */
export function categoriaOT(cat) {
  const c = String(cat || '').trim().toLowerCase();
  if (c.startsWith('poda')) return 'PODA';
  if (c.startsWith('nido')) return 'NIDO';
  if (c.startsWith('aislador')) return 'AISLADORES';
  if (c.startsWith('conductor')) return 'CONDUCTORES';
  if (c === 'hdg' || c.startsWith('hilo')) return 'HILO DE GUARDIA';
  if (c === 'pat' || c.startsWith('puesta')) return 'PUESTA A TIERRA';
  return 'OTROS';
}

/** Para "Otros" se antepone la categoría original (Apoyo, Punto caliente...). */
export function textoInicialOT(cat, observacion) {
  const obs = String(observacion || '').trim();
  const fila = categoriaOT(cat);
  const original = String(cat || '').trim();
  if (fila === 'OTROS' && original && original.toLowerCase() !== 'otros') {
    const corto = original.replace(/^Fenómeno Meteorológico\s*\((.*)\)$/i, '$1');
    if (obs.toLowerCase().startsWith(corto.toLowerCase())) return obs;
    return corto + ': ' + obs;
  }
  return obs;
}

/** Piquete o vano como se muestra: letras en mayúscula ("6rt - 7rt" -> "6RT - 7RT"). */
export function textoPiquete(pq) {
  return String(pq ?? '').toUpperCase();
}

function sinAcentos(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Reclamos que no son trabajos y no van a la OT: los que solo marcan una ubicación
 * ("Ubicación", "Ubicación salida desde MSU") y los "Sin observaciones".
 * @param {Reclamo} r
 */
export function excluidoDeOT(r) {
  const o = sinAcentos(r && r.observacion).toLowerCase().replace(/[.\s]+$/, '').trim();
  return o === 'sin observaciones' || o === 'sin observacion' || /^ubicacion\b/.test(o);
}

/** Fecha del relevamiento ("20/10/2026", "9/6/2026") -> 'AAAA-MM-DD' ('' si no se entiende). */
export function fechaRelevISO(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return '';
  const y = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * Relevador y fecha del relevamiento más reciente de los reclamos: "Juarez P. (20/10/2026)".
 * @param {Reclamo[]} reclamos
 */
export function textoRelevamiento(reclamos) {
  const conFecha = (reclamos || []).filter(r => r && (r.responsable || r.fecha))
    .map(r => ({ r, iso: fechaRelevISO(r.fecha) }))
    .sort((a, b) => b.iso.localeCompare(a.iso));
  const u = conFecha[0];
  if (!u) return '';
  const fecha = u.iso ? fechaAR(u.iso) : String(u.r.fecha || '');
  return `${String(u.r.responsable || '').trim()}${fecha ? ` (${fecha})` : ''}`.trim();
}

/** Clave de una línea para buscar su código (sin acentos, espacios ni puntos). */
export function claveLinea(nombre) {
  return sinAcentos(nombre).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Código de la línea para la OT: el de la planilla OT Dinamica (hoja Detalles) o el último usado.
 * @param {Config} config
 * @param {string} linea
 * @returns {string}
 */
export function codigoDeLinea(config, linea) {
  const c = /** @type {Partial<Config>} */ (config || {});
  return (c.codigosOT || {})[claveLinea(linea)] || (c.codigosLinea || {})[linea] || '';
}

export function fondoPrioridad(prio) {
  return PRIORIDAD_FONDO[prio] || '#FFFFFF';
}

/** Orden natural de piquetes: "8/10rt" < "19/20" < "166-167RT"; los sin número al final. */
export function compararPiquetes(a, b) {
  const na = parseInt(String(a).match(/\d+/)?.[0] ?? 'NaN', 10);
  const nb = parseInt(String(b).match(/\d+/)?.[0] ?? 'NaN', 10);
  const va = isNaN(na) ? Infinity : na;
  const vb = isNaN(nb) ? Infinity : nb;
  if (va !== vb) return va - vb;
  return String(a).localeCompare(String(b), 'es');
}

/** Fecha local de Argentina como 'YYYY-MM-DD'. */
export function hoyISO(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  return f.format(d);
}

export function horaLocal(d = new Date()) {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(d);
}

/** 'YYYY-MM-DD' -> 'DD/MM/YYYY' */
export function fechaAR(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Días libres entre dos trabajos para que sigan siendo el mismo período (menos de 3 días libres). */
export const DIAS_MISMO_PERIODO = 3;

function diasEntre(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
}

/**
 * Períodos de trabajo de una OT, deducidos de las fechas de las marcas.
 * Dos fechas con menos de 3 días libres entre sí (diferencia de hasta 3 días) son el mismo período:
 * 24 y 25 -> "24-25/11/2026"; 27 y 30 -> "27 y 30/10/2026". Cada período tiene un color y ocupa uno
 * de los 5 casilleros de "Fecha Ejecución" del formulario. Se calcula de las fechas (no de un contador),
 * así dos teléfonos sin señal nunca se pisan.
 * Devuelve [{ n, fecha (la primera), fechas[], texto, color, excedida }].
 * @param {Record<string, Marca>} marcas
 * @param {string[]} [colores]
 * @param {string|null} [fechaExtra]
 * @returns {Jornada[]}
 */
export function jornadasDeOT(marcas, colores = COLORES_DEFECTO, fechaExtra = null) {
  const set = new Set();
  for (const m of Object.values(marcas || {})) {
    if (!m) continue;
    if (m.fecha) set.add(m.fecha);
    if (m.proceso && m.proceso.fecha) set.add(m.proceso.fecha); // un "en proceso" anterior conserva su período
  }
  if (fechaExtra) set.add(fechaExtra);
  const fechas = [...set].sort();
  const periodos = [];
  for (const f of fechas) {
    const ult = periodos[periodos.length - 1];
    if (ult && diasEntre(ult.fechas[ult.fechas.length - 1], f) <= DIAS_MISMO_PERIODO) ult.fechas.push(f);
    else periodos.push({ fechas: [f] });
  }
  return periodos.map((p, i) => ({
    n: i + 1,
    fecha: p.fechas[0],
    fechas: p.fechas,
    texto: textoPeriodo(p.fechas),
    color: colores[i] || colores[colores.length - 1] || '#000000',
    excedida: i >= MAX_JORNADAS
  }));
}

/**
 * Período que contiene una fecha, o null.
 * @param {Jornada[]} jornadas
 * @param {string} fecha
 * @returns {Jornada|null}
 */
export function jornadaDeFecha(jornadas, fecha) {
  return jornadas.find(j => (j.fechas || [j.fecha]).includes(fecha)) || null;
}

/**
 * Texto de un período: "24/11/2026", "24-26/11/2026", "27 y 30/10/2026", "24-25 y 28/11/2026",
 * "30/11-02/12/2026".
 */
export function textoPeriodo(fechas) {
  const fs = [...new Set(fechas || [])].sort();
  if (!fs.length) return '';
  const tramos = [];
  for (const f of fs) {
    const t = tramos[tramos.length - 1];
    if (t && diasEntre(t[1], f) === 1) t[1] = f; else tramos.push([f, f]);
  }
  const p = iso => { const [y, m, d] = iso.split('-'); return { y, m, d }; };
  const mismoMes = fs.every(f => f.slice(0, 7) === fs[0].slice(0, 7));
  const mismoAnio = fs.every(f => f.slice(0, 4) === fs[0].slice(0, 4));
  const corto = iso => { const x = p(iso); return mismoMes ? x.d : mismoAnio ? `${x.d}/${x.m}` : `${x.d}/${x.m}/${x.y}`; };
  const partes = tramos.map(([a, b]) => a === b ? corto(a) : `${corto(a)}-${corto(b)}`);
  const unidas = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1] : partes[0];
  const u = p(fs[fs.length - 1]);
  return unidas + (mismoMes ? `/${u.m}/${u.y}` : mismoAnio ? `/${u.y}` : '');
}

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

/**
 * Poda privada de la OT: leyenda para el PDF ("PODA EMPRESA PRIVADA - EFUS MAYO 2026") y aviso si
 * hay más de una empresa o más de un mes de certificación (no debería pasar en una misma OT).
 * @param {Pick<OT, 'privados'>} ot
 */
export function resumenPrivados(ot) {
  const lista = Object.entries((privadosActivos && ot && ot.privados) || {}).map(([, p]) => p).filter(Boolean);
  const empresas = [...new Set(lista.map(p => String(p.empresa || '').trim().toUpperCase()).filter(Boolean))];
  const meses = [...new Set(lista.map(p => String(p.fecha || '').slice(0, 7)).filter(Boolean))].sort();
  const textoMes = ym => { const [y, m] = ym.split('-'); return `${MESES[Number(m) - 1] || ''} ${y}`.trim(); };
  return {
    hay: lista.length > 0,
    empresas, meses: meses.map(textoMes),
    leyenda: lista.length ? `PODA EMPRESA PRIVADA - ${empresas.join(' / ') || 'SIN NOMBRE'} ${meses.map(textoMes).join(' / ')}`.trim() : '',
    conflicto: empresas.length > 1 || meses.length > 1
  };
}

/**
 * Relevamientos de la OT para el renglón "Relev.:" (los textos, en orden).
 * @param {OT} ot
 * @param {string} [relevoExtra]
 * @returns {string[]}
 */
export function relevamientosDeOT(ot, relevoExtra = '') {
  const lista = Array.isArray(ot && ot.relevamientos) ? ot.relevamientos.map(r => (r && r.texto) || '').filter(Boolean) : [];
  if (!lista.length) { const r = (ot && ot.relevo) || relevoExtra; if (r) lista.push(r); }
  return lista;
}

/**
 * Agrupa los ítems de la OT por fila de categoría, en el orden del formulario.
 * @param {ItemOT[]} items
 * @returns {{nombre: string, items: ItemOT[]}[]}
 */
export function agruparPorCategoria(items) {
  const grupos = CATEGORIAS_OT.map(nombre => ({ nombre, items: [] }));
  for (const it of items || []) {
    const g = grupos.find(x => x.nombre === (it.fila || categoriaOT(it.categoria)));
    (g || grupos[grupos.length - 1]).items.push(it);
  }
  return grupos;
}

/** Número de OT con el formato NNNN-MM-YY. */
export function formatoNroOT(secuencia, d = new Date()) {
  const iso = hoyISO(d);
  const [y, m] = iso.split('-');
  return `${String(secuencia).padStart(4, '0')}-${m}-${y.slice(2)}`;
}

export function secuenciaDeNro(nro) {
  const n = parseInt(String(nro).split('-')[0], 10);
  return isNaN(n) ? 0 : n;
}

/**
 * 'pendiente' | 'proceso' | 'realizado'
 * @param {Marca|null|undefined} m
 * @returns {'pendiente'|'proceso'|'realizado'}
 */
export function estadoMarca(m) {
  if (!m) return 'pendiente';
  return m.estado === 'proceso' ? 'proceso' : 'realizado';
}

export const MOTIVOS_PROCESO = ['Falta grúa alta', 'Falta material', 'Sin acceso al piquete', 'No alcanzó el tiempo', 'Condiciones climáticas'];

/** Estado del reclamo cuando la poda la hizo una empresa privada y EPEC la certificó. */
export const ESTADO_PRIVADO = 'Realizado (privado)';

/** Datos de la poda privada de un trabajo de la OT ({ empresa, fecha, vano, porNombre }), o null. */
// Interruptor del supervisor: si está apagado, la poda certificada por inspectores no se muestra
// tachada en las OT (y la sincronización de la planilla la destacha en la base).
let privadosActivos = true;
export function activarPrivados(v) { privadosActivos = v !== false; }
export function privadosEstanActivos() { return privadosActivos; }

/**
 * @param {OT} ot
 * @param {string} rid
 */
export function privadoDe(ot, rid) {
  if (!privadosActivos) return null;
  return (ot && ot.privados && ot.privados[rid]) || null;
}

/**
 * @param {OT} ot
 * @returns {{total: number, hechos: number, privados: number, enProceso: number, prioPendientes: number, pct: number}}
 */
export function avanceOT(ot) {
  const items = ot.items || [];
  const total = items.length;
  const marcas = ot.marcas || {};
  const priv = it => !!privadoDe(ot, it.rid) && estadoMarca(marcas[it.rid]) !== 'realizado';
  const hechos = items.filter(it => estadoMarca(marcas[it.rid]) === 'realizado').length;
  const privados = items.filter(priv).length;
  const enProceso = items.filter(it => !priv(it) && estadoMarca(marcas[it.rid]) === 'proceso').length;
  const prio = ot.prioritarios || {};
  const prioPendientes = items.filter(it => prio[it.rid] && !priv(it) && estadoMarca(marcas[it.rid]) !== 'realizado').length;
  return { total, hechos, privados, enProceso, prioPendientes, pct: total ? Math.round(((hechos + privados) / total) * 100) : 0 };
}

// ---------------- Poda peligrosa (de la app de poda) ----------------

/** Estados de poda peligrosa, con los mismos colores que la app de poda. */
export const PODA_PELIGROSA = [
  { id: 'Poda Cerca', corto: 'Cerca', color: '#B7791F' },
  { id: 'Poda Muy Cerca', corto: 'Muy cerca', color: '#C62828' },
  { id: 'Poda en Altura', corto: 'En altura', color: '#6A1B9A' }
];

/** Vanos con poda peligrosa de los tramos de poda (no limpieza), por zona y tramo. */
export function podaPeligrosaDe(tramos) {
  const ids = PODA_PELIGROSA.map(e => e.id);
  return tramos.filter(t => t && t.categoria !== 'limpieza')
    .map(t => ({
      t,
      vanos: Object.values(t.vanos || {}).filter(v => v && v.activo !== false && ids.includes(v.estado))
        .sort((a, b) => (a.o || 0) - (b.o || 0))
    }))
    .filter(x => x.vanos.length)
    .sort((a, b) => String(a.t.zona || '').localeCompare(String(b.t.zona || ''), 'es') || (a.t.tramo || 0) - (b.t.tramo || 0));
}

// ---------------- Permisos de los supervisores (los administra el dueño de la app) ----------------

/** Partes del panel que el dueño puede sacarle a un supervisor (por defecto ve todo). */
export const PERMISOS_PANEL = [
  { grupo: 'Cuadrillas', items: [['ots', 'OT emitidas'], ['emitir', 'Emitir OT'], ['privada', 'Poda privada'], ['mis', 'Vista cuadrilla'], ['ubicacion', 'Ubicación de cuadrillas (según las licencias)']] },
  { grupo: 'Planillas', items: [['planillasAdmin', 'Administrar planillas (agregar, editar, borrar)']] },
  { grupo: 'Configuración', items: [['usuarios', 'Usuarios'], ['colores', 'Colores'], ['opciones', 'Opciones'], ['registro', 'Registro de actividad (quién hizo qué)'], ['flujo', 'Flujo de la información (en vivo)']] },
  { grupo: 'Reclamos', items: [['mapa', 'Mapa de reclamos'], ['peligrosa', 'Poda peligrosa · Vanos peligrosos'], ['termo', 'Puntos calientes'],
    ['tct', 'Trabajos TcT (ver)'], ['tctCargar', 'Cargar trabajos TcT y marcarlos realizados']] },
  { grupo: 'Privados', items: [['avance', 'Porcentaje de avance de poda']] },
  { grupo: 'Vehículos', items: [['vehiculos', 'Vehículos']] },
  { grupo: 'Herramientas y pañol', items: [['inventario', 'Inventario (herramientas, a cargo de, afuera)'], ['pertigas', 'Pértigas'], ['panol', 'Stock del pañol'], ['remitosHist', 'Remitos históricos'], ['remitos', 'Emitir remitos (registra en las planillas)']] },
  { grupo: 'Personal', items: [['francos', 'Ver licencias, francos y 63o del personal'], ['francosCargar', 'Cargar licencias, francos, 63o y feriados']] },
  { grupo: 'Perfilado de aisladores', items: [['appPerfilado', 'Usar la app de perfilado (con su usuario y contraseña)'], ['perfilado', 'Ver los resultados del perfilado']] },
  { grupo: 'Otros', items: [['calendario', 'Calendario de recordatorios'], ['maquetas', 'Maquetas 3D de las estaciones'], ['clima', 'Clima sobre las líneas (mapa con pronóstico)'], ['appPoda', 'App de poda'], ['licencias', 'Tablero de licencias (link)']] }
];

/** ¿Un perfil puede ver una parte del panel? (dueno = la cuenta de administrador, ve todo) */
// Permisos que hay que habilitar uno por uno (por defecto, nadie los tiene salvo el administrador)
export const PERMISOS_OPT_IN = ['remitos', 'remitosHist', 'registro', 'francos', 'francosCargar', 'tctCargar', 'flujo', 'ubicacion', 'clima', 'appPerfilado', 'calendario', 'perfilado', 'maquetas'];
// Por ahora solo el administrador (no se pueden habilitar a nadie más; las reglas de la base también lo frenan)
export const PERMISOS_SOLO_ADMIN = ['francosCargar'];

/**
 * @param {Perfil|null} perfil
 * @param {string} clave  sección o permiso
 * @param {boolean} dueno
 * @returns {boolean}
 */
export function puedeVer(perfil, clave, dueno) {
  if (dueno) return true;
  if (PERMISOS_SOLO_ADMIN.includes(clave)) return false;
  const habilitados = (perfil && perfil.permisos && perfil.permisos.habilitados) || [];
  // Quien puede cargar licencias y francos también las ve
  if (clave === 'francos' && habilitados.includes('francosCargar')) return true;
  // Quien carga trabajos TcT también los ve
  if (clave === 'tct' && habilitados.includes('tctCargar')) return true;
  if (PERMISOS_OPT_IN.includes(clave)) return habilitados.includes(clave);
  const ocultos = (perfil && perfil.permisos && perfil.permisos.ocultos) || [];
  return !ocultos.includes(clave);
}

/** Permisos que se le pueden dar a un rol. El operario y el inspector no entran al panel: solo la app de perfilado. */
export function permisosDeRol(rol) {
  if (rol === 'supervisor') return PERMISOS_PANEL;
  if (rol === 'empresa') return [];
  return PERMISOS_PANEL.map(g => ({ grupo: g.grupo, items: g.items.filter(([k]) => k === 'appPerfilado') })).filter(g => g.items.length);
}

/**
 * Permisos habilitados uno por uno de un usuario. Hasta la 1.57 el acceso a la app de perfilado era un campo
 * aparte (perfilado: true): se toma como el permiso, y al guardar los permisos ese campo se borra.
 * @param {{permisos?: {habilitados?: string[]}, perfilado?: boolean}} u
 * @returns {string[]}
 */
export function habilitadosDe(u) {
  const h = (u.permisos && u.permisos.habilitados) || [];
  return u.perfilado === true && !h.includes('appPerfilado') ? [...h, 'appPerfilado'] : h;
}

/**
 * ¿Un perfil puede ver una planilla del menú? Se identifica por id (o por link, en las viejas).
 * @param {Perfil|null} perfil
 * @param {Planilla} planilla
 * @param {boolean} dueno
 * @returns {boolean}
 */
export function puedeVerPlanilla(perfil, planilla, dueno) {
  if (dueno) return true;
  const ocultas = (perfil && perfil.permisos && perfil.permisos.planillasOcultas) || [];
  return !ocultas.includes(planilla.id) && !ocultas.includes(planilla.url);
}

// ---------------- Avance de la poda por línea (de la app de poda) ----------------

/** Estados de un vano de poda, con los mismos colores que la app de poda. */
export const ESTADOS_PODA = [
  { id: 'Pendiente Certificacion', corto: 'Pendiente', color: '#B8C2BD' },
  { id: 'Poda Preventiva', corto: 'Preventiva', color: '#2E7D32' },
  { id: 'Poda Cerca', corto: 'Cerca', color: '#B7791F' },
  { id: 'Poda Muy Cerca', corto: 'Muy cerca', color: '#C62828' },
  { id: 'Poda en Altura', corto: 'En altura', color: '#6A1B9A' },
  { id: 'Restos de Poda', corto: 'Restos', color: '#C2410C' },
  { id: 'Limpieza de Traza', corto: 'Limpieza traza', color: '#0F766E' },
  { id: 'Realizado', corto: 'Realizado', color: '#0E7490' },
  { id: 'Certificado', corto: 'Certificado', color: '#1D4ED8' }
];

/**
 * Avance de certificación de la poda, línea por línea (solo tramos de poda, vanos activos).
 * Devuelve [{ clave, linea, zonas, tramos, total, cert, pct, porEstado, ultima }].
 */
export function avancePorLinea(tramos) {
  const ids = ESTADOS_PODA.map(e => e.id);
  const lineas = {};
  for (const t of tramos) {
    if (!t || t.categoria === 'limpieza') continue;
    const clave = t.lineaId ? 'L' + t.lineaId : 'N' + (t.linea || '');
    const l = lineas[clave] = lineas[clave] || { clave, linea: t.linea || 'Sin línea', zonas: [], tramos: [], total: 0, cert: 0, porEstado: {}, ultima: '' };
    if (t.zona && !l.zonas.includes(t.zona)) l.zonas.push(t.zona);
    l.tramos.push(t.tramoTxt || String(t.tramo || ''));
    for (const v of Object.values(t.vanos || {})) {
      if (!v || v.activo === false) continue;
      const e = ids.includes(v.estado) ? v.estado : ids[0];
      l.total++;
      l.porEstado[e] = (l.porEstado[e] || 0) + 1;
      if (e === 'Certificado') l.cert++;
      if (v.fecha && v.fecha > l.ultima) l.ultima = v.fecha;
    }
  }
  return Object.values(lineas).filter(l => l.total)
    .map(l => ({ ...l, pct: Math.round(l.cert / l.total * 100) }));
}

// ---------------- Termografía (puntos calientes) ----------------

export const PRIORIDAD_TERMO = {
  inmediato: { nombre: 'Man. inmediato', corto: 'Inmediato', color: '#C62828', fondo: '#FDECEC', orden: 3 },
  programado: { nombre: 'Man. programado', corto: 'Programado', color: '#B45309', fondo: '#FFF3DC', orden: 2 },
  preventivo: { nombre: 'Man. preventivo', corto: 'Preventivo', color: '#5F6B66', fondo: '#EEF1EF', orden: 1 },
  '': { nombre: 'Sin prioridad', corto: 'Sin prioridad', color: '#5F6B66', fondo: '#EEF1EF', orden: 0 }
};

/** Días entre una fecha AAAA-MM-DD y hoy (null si no es fecha). */
export function diasDesde(iso, hoy = new Date()) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime() - d.getTime()) / 86400000);
}

/** "hace 17 días" / "hace 1 año y 10 meses". */
export function textoAntiguedad(dias) {
  if (dias == null) return '';
  if (dias <= 0) return 'hoy';
  if (dias < 60) return `hace ${dias} día${dias === 1 ? '' : 's'}`;
  const meses = Math.floor(dias / 30.44);
  if (meses < 12) return `hace ${meses} meses`;
  const a = Math.floor(meses / 12), m = meses % 12;
  return `hace ${a} año${a === 1 ? '' : 's'}${m ? ` y ${m} mes${m === 1 ? '' : 'es'}` : ''}`;
}

/** Todos los puntos calientes pendientes, con su línea o E.T. */
export function pendientesTermo(termo) {
  const out = [];
  for (const a of (termo && termo.activos) || []) for (const p of a.pend || []) out.push({ a, p, dias: diasDesde(p.f) });
  return out;
}

// ---------------- Vehículos ----------------

export const CATEGORIA_VEHICULO = {
  operativo: { nombre: 'Operativo', color: '#1E7B4F', fondo: '#E3F3EA' },
  no_operativo: { nombre: 'No operativo', color: '#C62828', fondo: '#FDECEC' },
  turno: { nombre: 'Con turno / en espera', color: '#B45309', fondo: '#FFF3DC' },
  baja: { nombre: 'Baja del sector', color: '#5F6B66', fondo: '#EEF1EF' },
  sin_dato: { nombre: 'Sin dato', color: '#5F6B66', fondo: '#EEF1EF' }
};

/** Estado de la RTO a partir del texto de la planilla ("VENCE EN 21 DIAS", "VENCIDO EN 50 DIAS", "NO APTO"). */
export function estadoRto(txt) {
  const n = String(txt || '').toUpperCase();
  const d = (n.match(/(\d+)\s*DIAS?/) || [])[1];
  if (/NO\s*APTO/.test(n)) return { cat: 'no_apto', texto: 'No apto', color: '#C62828', fondo: '#FDECEC', orden: 3 };
  if (/VENCID/.test(n)) return { cat: 'vencida', texto: `Vencida${d ? ` hace ${d} días` : ''}`, color: '#C62828', fondo: '#FDECEC', orden: 3, dias: Number(d) };
  if (/VENCE/.test(n) && d != null) {
    const dd = Number(d);
    return dd <= 30 ? { cat: 'por_vencer', texto: `Vence en ${dd} días`, color: '#B45309', fondo: '#FFF3DC', orden: 2, dias: dd }
      : { cat: 'vigente', texto: `Vence en ${dd} días`, color: '#1E7B4F', fondo: '#E3F3EA', orden: 1, dias: dd };
  }
  return { cat: '', texto: n ? txt : 'Sin dato', color: '#5F6B66', fondo: '#EEF1EF', orden: 0 };
}

/**
 * Estado de la ITV de un vehículo. Si el script trajo la fecha de vencimiento de la hoja del vehículo (itvVto),
 * se calcula con la fecha de hoy; si no, se usa el texto del listado ("VENCE EN 66 DIAS", "NO APTO").
 */
export function estadoItv(v, hoy = hoyISO()) {
  const vto = v && v.itvVto;
  if (/^\d{4}-\d{2}-\d{2}$/.test(vto || '')) {
    const dd = Math.round((Date.parse(vto + 'T12:00:00') - Date.parse(hoy + 'T12:00:00')) / 86400000);
    if (dd < 0) return { cat: 'vencida', texto: `Vencida hace ${-dd} día${dd === -1 ? '' : 's'}`, color: '#C62828', fondo: '#FDECEC', orden: 3, dias: -dd, vto };
    if (dd <= 30) return { cat: 'por_vencer', texto: dd === 0 ? 'Vence hoy' : `Vence en ${dd} día${dd === 1 ? '' : 's'}`, color: '#B45309', fondo: '#FFF3DC', orden: 2, dias: dd, vto };
    return { cat: 'vigente', texto: `Vence en ${dd} días`, color: '#1E7B4F', fondo: '#E3F3EA', orden: 1, dias: dd, vto };
  }
  return estadoRto(v && v.rto);
}

// ---------------- Recordatorios personales ----------------

/**
 * vencido | hoy | proximo | hecho (un recordatorio de hoy con la hora ya pasada cuenta como vencido).
 * @param {Recordatorio} r
 * @param {Date} [ahora]
 * @returns {'vencido'|'hoy'|'proximo'|'hecho'}
 */
export function estadoRecordatorio(r, ahora = new Date()) {
  if (r.hecho) return 'hecho';
  const hoy = hoyISO(ahora);
  if (!r.fecha || r.fecha < hoy) return 'vencido';
  if (r.fecha > hoy) return 'proximo';
  return r.hora && r.hora < horaLocal(ahora) ? 'vencido' : 'hoy';
}

/**
 * Cantidad para el globito rojo: vencidos + los de hoy.
 * @param {Recordatorio[]} lista
 * @param {Date} [ahora]
 */
export function alertasRecordatorios(lista, ahora = new Date()) {
  return (lista || []).filter(r => { const e = estadoRecordatorio(r, ahora); return e === 'vencido' || e === 'hoy'; }).length;
}

/**
 * "Hoy", "Mañana", "Ayer" o "vie 12/12/2026", con la hora si tiene.
 * @param {Recordatorio} r
 * @param {Date} [ahora]
 */
export function textoFechaRecordatorio(r, ahora = new Date()) {
  if (!r.fecha) return 'Sin fecha';
  const hoy = hoyISO(ahora);
  const dia = n => hoyISO(new Date(ahora.getTime() + n * 86400000));
  let t;
  if (r.fecha === hoy) t = 'Hoy';
  else if (r.fecha === dia(1)) t = 'Mañana';
  else if (r.fecha === dia(-1)) t = 'Ayer';
  else {
    const [y, m, d] = r.fecha.split('-').map(Number);
    const sem = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
    t = `${sem} ${fechaAR(r.fecha)}`;
  }
  return r.hora ? `${t} · ${r.hora} h` : t;
}

/**
 * Ordena para la lista: por fecha y hora (los sin hora primero en su día).
 * @param {Recordatorio} a
 * @param {Recordatorio} b
 */
export function ordenarRecordatorios(a, b) {
  return (a.fecha || '').localeCompare(b.fecha || '') || (a.hora || '').localeCompare(b.hora || '') || (a.texto || '').localeCompare(b.texto || '');
}

/**
 * Suma meses a una fecha. Si el día no existe en ese mes (31 de febrero), usa el último.
 * @param {string} iso
 * @param {number} n
 * @param {number} [dia]  día del mes que se busca (por defecto, el de la fecha)
 */
export function sumarMeses(iso, n, dia = 0) {
  const [y, m, d] = iso.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m + n, 0, 12)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(dia || d, ultimo), 12)).toISOString().slice(0, 10);
}

const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/**
 * Próxima fecha de un recordatorio que se repite: la primera después de la suya y de hoy. '' si no se repite.
 * @param {Recordatorio} r
 * @param {Date} [ahora]
 * @returns {string}
 */
export function proximaFecha(r, ahora = new Date()) {
  if (!r.fecha || !['semana', 'mes'].includes(r.repite || '')) return '';
  const hoy = hoyISO(ahora);
  let f = r.fecha;
  for (let n = 1; f <= hoy || f === r.fecha; n++) f = r.repite === 'semana' ? sumarDias(r.fecha, 7 * n) : sumarMeses(r.fecha, n, r.diaMes);
  return f;
}

/**
 * Recordatorios que caen un día, contando las vueltas futuras de los que se repiten.
 * @param {Recordatorio[]} lista
 * @param {string} dia
 */
export function recordatoriosDelDia(lista, dia) {
  return (lista || []).filter(r => {
    if (r.fecha === dia) return true;
    if (r.hecho || !r.fecha || dia < r.fecha) return false;
    if (r.repite === 'semana') return (Date.parse(dia) - Date.parse(r.fecha)) / 86400000 % 7 === 0;
    if (r.repite === 'mes') {
      const meses = (Number(dia.slice(0, 4)) - Number(r.fecha.slice(0, 4))) * 12 + Number(dia.slice(5, 7)) - Number(r.fecha.slice(5, 7));
      return meses > 0 && sumarMeses(r.fecha, meses, r.diaMes) === dia;
    }
    return false;
  });
}

/**
 * Días que muestra el calendario de un mes: semanas completas, de lunes a domingo.
 * @param {string} mes  'YYYY-MM'
 * @returns {string[]}
 */
export function diasDelMes(mes) {
  const uno = mes + '-01';
  const inicio = sumarDias(uno, -((new Date(uno + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const fin = sumarMeses(uno, 1);
  const dias = [];
  for (let d = inicio; d < fin || dias.length % 7; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

// ---------------- Herramientas, pértigas y pañol ----------------

export const ESTADO_HTA = {
  'OPERATIVO': { color: '#1E7B4F', fondo: '#E3F3EA' },
  'A REPARAR': { color: '#B45309', fondo: '#FFF3DC' },
  'EN REPARACION': { color: '#C2410C', fondo: '#FFEDD5' },
  'EN LABORATORIO': { color: '#1D4ED8', fondo: '#DBEAFE' },
  'P/ENSAYAR': { color: '#6D28D9', fondo: '#EDE9FE' },
  'BAJA': { color: '#5F6B66', fondo: '#EEF1EF' }
};
export const estiloEstadoHta = e => ESTADO_HTA[String(e || '').toUpperCase()] || { color: '#5F6B66', fondo: '#EEF1EF' };

/** La herramienta no está en un depósito o persona de RAT (taller, laboratorio, Seguridad…) o espera reparación. */
export function htaAfuera(h) {
  const e = String(h.e || '').toUpperCase();
  if (e === 'BAJA') return false;
  return !/^(RAT\s*-|Dpto\.? Redes)/i.test(h.u || "") || ["A REPARAR", "EN REPARACION", "EN LABORATORIO", "P/ENSAYAR"].includes(e);
}

/** Vencimiento del ensayo de una pértiga: vencida | por_vencer (30 días) | vigente | sin_ensayo. */
export function estadoEnsayo(vto, hoy = hoyISO()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vto || '')) return { cat: 'sin_ensayo', texto: vto && vto !== '-' ? vto : 'Sin ensayo', color: '#5F6B66', fondo: '#EEF1EF' };
  const dias = Math.round((Date.parse(vto + 'T12:00:00') - Date.parse(hoy + 'T12:00:00')) / 86400000);
  if (dias < 0) return { cat: 'vencida', dias, texto: `Vencido hace ${-dias} día${dias === -1 ? '' : 's'}`, color: '#C62828', fondo: '#FDECEC' };
  if (dias <= 30) return { cat: 'por_vencer', dias, texto: `Vence en ${dias} día${dias === 1 ? '' : 's'}`, color: '#B45309', fondo: '#FFF3DC' };
  return { cat: 'vigente', dias, texto: `Vigente hasta ${fechaAR(vto)}`, color: '#1E7B4F', fondo: '#E3F3EA' };
}

/** "RAT - Córdoba / Cap. Rodas" -> { grupo: "RAT - Córdoba", lugar: "Cap. Rodas" } */
export function partesUbicacion(u) {
  const t = String(u || '').trim();
  const i = t.indexOf('/');
  return i < 0 ? { grupo: t || 'Sin ubicación', lugar: '' } : { grupo: t.slice(0, i).trim(), lugar: t.slice(i + 1).trim() };
}

// ---------------- Remitos del portal ----------------

/** Tipos de remito: estado y ubicación que se proponen para las herramientas. */
export const TIPOS_REMITO = [
  { id: 'entrega', nombre: 'Entrega', estado: 'OPERATIVO', ubic: '', ayuda: 'Se entrega a una persona, cuadrilla o depósito.' },
  { id: 'devolucion', nombre: 'Devolución', estado: 'OPERATIVO', ubic: 'RAT - Córdoba / Of. Técnica', ayuda: 'Vuelve a la oficina o al depósito.' },
  { id: 'reparacion', nombre: 'Envío a reparación', estado: 'EN REPARACION', ubic: '', ayuda: 'Va a un taller.' },
  { id: 'laboratorio', nombre: 'Envío a laboratorio', estado: 'EN LABORATORIO', ubic: 'LABORATORIO / UNC', ayuda: 'Pértigas y equipos a ensayar.' },
  { id: 'recepcion', nombre: 'Recepción', estado: 'OPERATIVO', ubic: 'RAT - Córdoba / Of. Técnica', ayuda: 'Vuelve de un taller o del laboratorio.' }
];
export const tipoRemito = id => TIPOS_REMITO.find(t => t.id === id) || TIPOS_REMITO[0];

/**
 * Clase de cada destinatario de remitos. El remito no muestra un "tipo": quien lo lee sabe qué es por el
 * destinatario. La clase solo se usa por dentro, para el estado y la ubicación de las herramientas y para
 * el movimiento que se anota en las planillas.
 */
export const CLASES_DESTINO = [
  { id: 'persona', corto: 'Persona o sector', nombre: 'Persona, cuadrilla o sector', ayuda: 'Se le entregan herramientas o materiales.' },
  { id: 'deposito', corto: 'Depósito', nombre: 'Oficina técnica o depósito propio', ayuda: 'Las herramientas vuelven al depósito.' },
  { id: 'taller', corto: 'Taller', nombre: 'Taller (reparación)', ayuda: 'Las herramientas quedan "En reparación".' },
  { id: 'laboratorio', corto: 'Laboratorio', nombre: 'Laboratorio (ensayos)', ayuda: 'Las herramientas quedan "En laboratorio".' }
];
export const claseDestino = id => CLASES_DESTINO.find(c => c.id === id) || CLASES_DESTINO[0];

/**
 * Tipo interno del remito según el destinatario: persona → entrega, taller → reparación, laboratorio → ensayo,
 * depósito → recepción si alguna herramienta volvía de un taller o del laboratorio, si no, devolución.
 * @param {string} clase
 * @param {{k: string, h?: {e?: string}}[]} [items]
 */
export function tipoPorDestino(clase, items = []) {
  if (clase === 'taller') return 'reparacion';
  if (clase === 'laboratorio') return 'laboratorio';
  if (clase === 'deposito') {
    const vuelve = items.some(it => it.k === 'hta' && it.h && ['EN REPARACION', 'EN LABORATORIO'].includes(String(it.h.e || '').toUpperCase()));
    return vuelve ? 'recepcion' : 'devolucion';
  }
  return 'entrega';
}

/** Texto de búsqueda de un destinatario (sin acentos, en minúsculas). */
export function textoDestinatario(d) {
  return [d.senor, d.nombre, d.tel, d.localidad, d.div].filter(Boolean).join(' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Número de remito que tendría el próximo movimiento de una herramienta (el definitivo lo da la planilla). */
export function proximoRemitoHta(h) {
  const id = String(h.c || '').replace(/\s+/g, '').replace(/[\/#?\[\]]/g, '_');
  return id + '-' + String((Number(h.nm) || 0) + 1).padStart(2, '0');
}

/** Avisos de un artículo antes de emitir. bloquea = no se puede emitir así. */
export function avisosItemRemito(it, tipo, destinoUbic, hoy = hoyISO()) {
  const av = [];
  if (it.k === 'hta') {
    const h = it.h || {};
    if (h.e === 'BAJA') av.push({ t: 'Está dada de baja.', bloquea: true });
    if (destinoUbic && h.u === destinoUbic) av.push({ t: 'Ya está en ' + destinoUbic + '.' });
    if (tipo === 'entrega' && h.e && h.e !== 'OPERATIVO' && h.e !== 'BAJA') av.push({ t: 'Su estado es ' + h.e + '.' });
    if (tipo === 'entrega' && h.pertiga) {
      const ens = estadoEnsayo(h.vto, hoy);
      if (ens.cat === 'vencida') av.push({ t: 'El ensayo está vencido.' });
      else if (ens.cat === 'sin_ensayo') av.push({ t: 'No tiene ensayo registrado.' });
      else if (ens.cat === 'por_vencer') av.push({ t: ens.texto + '.' });
    }
  }
  if (it.k === 'panol') {
    const st = it.st;
    if (!(Number(it.q) > 0)) av.push({ t: 'Poné la cantidad.', bloquea: true });
    else if (['entrega', 'reparacion', 'laboratorio'].includes(tipo) && st != null && Number(it.q) > st) av.push({ t: 'Hay ' + st + ' en stock.', bloquea: true });
  }
  if (it.k === 'libre' && !String(it.d || '').trim()) av.push({ t: 'Falta la descripción.', bloquea: true });
  return av;
}

export const ESTADOS_REMITO = {
  emitido: { texto: 'Sin firmar', color: '#B45309', fondo: '#FFF3DC' },
  firmado: { texto: 'Firmado', color: '#1E7B4F', fondo: '#E3F3EA' },
  anulado: { texto: 'Anulado', color: '#5F6B66', fondo: '#EEF1EF' },
  procesando: { texto: 'Registrando…', color: '#1D4ED8', fondo: '#E6EEFF' },
  error: { texto: 'Con error', color: '#C62828', fondo: '#FDECEC' }
};
export const remitosSinFirmar = lista => (lista || []).filter(r => r.estado === 'emitido').length;

/**
 * Compara dos versiones "1.9.0" y "1.10.0" (negativo si a es más vieja que b).
 * @param {string} a
 * @param {string} b
 * @returns {number} positivo si a es más nueva
 */
export function compararVersion(a, b) {
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

// ---------- Clima (pantalla de inicio) ----------

/** Texto de cada código de tiempo WMO que devuelve Open-Meteo */
export const TIEMPO_WMO = {
  0: 'Despejado', 1: 'Mayormente despejado', 2: 'Parcialmente nublado', 3: 'Nublado',
  45: 'Niebla', 48: 'Niebla con escarcha', 51: 'Llovizna leve', 53: 'Llovizna', 55: 'Llovizna intensa',
  56: 'Llovizna helada', 57: 'Llovizna helada intensa', 61: 'Lluvia leve', 63: 'Lluvia', 65: 'Lluvia intensa',
  66: 'Lluvia helada', 67: 'Lluvia helada intensa', 71: 'Nevada leve', 73: 'Nevada', 75: 'Nevada intensa',
  77: 'Granizo fino', 80: 'Chaparrones leves', 81: 'Chaparrones', 82: 'Chaparrones fuertes',
  85: 'Nevadas leves', 86: 'Nevadas fuertes', 95: 'Tormenta eléctrica', 96: 'Tormenta con granizo', 99: 'Tormenta fuerte con granizo'
};

/**
 * Arma el resumen del clima a partir de la respuesta de Open-Meteo (solo el pronóstico, sin recomendaciones).
 * @param {any} r  respuesta de api.open-meteo.com/v1/forecast (current + daily de 2 días)
 * @returns {{ahora: {temp: number, texto: string, codigo: number}, dias: {fecha: string, max: number, min: number, texto: string, codigo: number, lluvia: number, viento: number, rafaga: number}[]} | null}
 */
export function resumenClima(r) {
  if (!r || !r.daily || !Array.isArray(r.daily.time) || !r.daily.time.length) return null;
  const d = r.daily;
  const dias = d.time.map((fecha, i) => {
    const codigo = d.weather_code[i], max = d.temperature_2m_max[i], min = d.temperature_2m_min[i];
    const viento = d.wind_speed_10m_max[i], rafaga = d.wind_gusts_10m_max[i], lluvia = d.precipitation_probability_max[i] ?? 0;
    return { fecha, max, min, codigo, texto: TIEMPO_WMO[codigo] || '—', lluvia, viento, rafaga };
  });
  const c = r.current || {};
  const codigo = c.weather_code ?? dias[0].codigo;
  return { ahora: { temp: c.temperature_2m ?? dias[0].max, codigo, texto: TIEMPO_WMO[codigo] || '—' }, dias };
}

/** Saludo según la hora: Buen día / Buenas tardes / Buenas noches */
export function saludoDeHora(fecha = new Date()) {
  const h = fecha.getHours();
  return h >= 6 && h < 13 ? 'Buen día' : h >= 13 && h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

// ---------- Buscador general ----------

/** Texto en minúsculas y sin acentos, para comparar */
export const normalizar = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * ¿El texto tiene todas las palabras buscadas? (sin importar mayúsculas, acentos ni el orden)
 * @param {string} texto
 * @param {string} q
 */
export function coincideBusqueda(texto, q) {
  const palabras = normalizar(q).split(' ').filter(Boolean);
  if (!palabras.length) return false;
  const t = normalizar(texto);
  return palabras.every(p => t.includes(p));
}

// ---------------- Licencias, francos y 63o del personal ----------------
// Cada mes es un documento francos/{AAAA-MM}: por agente, un texto con un carácter por día
// ('.' nada, 'L' licencia anual, 'F' franco compensatorio, 'P' permiso 63 "o", 'V' días de viaje)
// y "fer" con 'F' en los días feriados. Lo sincroniza con la planilla el Apps Script FrancosSync.gs.

/** Tipos que se cargan, con el mismo color que la leyenda de la planilla */
export const TIPOS_FRANCOS = [
  { id: 'L', nombre: 'Licencia anual', corto: 'LA', color: '#FFFF00', tinta: '#3D3A00' },
  { id: 'F', nombre: 'Franco compensatorio', corto: 'FC', color: '#92D050', tinta: '#173300' },
  { id: 'P', nombre: 'Permiso 63 "o"', corto: '63o', color: '#FF0000', tinta: '#FFFFFF' },
  { id: 'V', nombre: 'Días de viaje', corto: 'Viaje', color: '#BFBFBF', tinta: '#1E1E1E' }
];
/** Color de los feriados (el de las columnas de feriado de la planilla) */
export const COLOR_FERIADO = '#F7CAAC';

/**
 * Marca un tipo en los días desde..hasta (1 a n, en cualquier orden) de un agente.
 * Si todos esos días ya tenían ese tipo, se borran (tocar de nuevo deshace). tipo '.' borra.
 * @param {string} texto  un carácter por día
 * @param {number} desde
 * @param {number} hasta
 * @param {string} tipo  'L', 'F', 'P', 'V' o '.'
 * @param {string} [feriados]  'F' en los días feriados: ahí no se marca (salvo para borrar)
 * @returns {string}
 */
export function marcarDias(texto, desde, hasta, tipo, feriados = '') {
  const a = Math.min(desde, hasta) - 1, b = Math.max(desde, hasta) - 1;
  const chars = String(texto || '').split('');
  const dias = [];
  for (let i = a; i <= b && i < chars.length; i++) if (i >= 0 && (tipo === '.' || feriados.charAt(i) !== 'F')) dias.push(i);
  const todos = tipo !== '.' && dias.length > 0 && dias.every(i => chars[i] === tipo);
  dias.forEach(i => { chars[i] = todos ? '.' : tipo; });
  return chars.join('');
}

/**
 * Cuántos días de cada tipo tiene un agente en un mes.
 * @param {string} texto
 * @returns {{L: number, F: number, P: number, V: number}}
 */
export function contarFrancos(texto) {
  const c = { L: 0, F: 0, P: 0, V: 0 };
  for (const ch of String(texto || '')) if (ch in c) c[ch]++;
  return c;
}

/** Id de mes ('2027-03') de una fecha ISO o Date */
export function idMes(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(String(fecha) + 'T12:00:00');
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/** Días en texto para el registro de actividad: "3 al 7" o "12" */
export function textoDias(desde, hasta) {
  const a = Math.min(desde, hasta), b = Math.max(desde, hasta);
  return a === b ? String(a) : `${a} al ${b}`;
}

/**
 * Control de calidad de datos (desde 1.34.0): lo que está mal o incompleto en las planillas y hace que el
 * portal muestre menos de lo que debería. Cada control devuelve { id, titulo, ayuda, planilla, filas: [[...], ...], columnas }.
 * @param {{ flota?: any[], htas?: any[], ubicaciones?: string[], reclamos?: any[], termo?: any }} d
 */
export function controlCalidad({ flota, htas, ubicaciones, reclamos, termo } = {}) {
  const out = [];
  if (flota) {
    const sinItv = flota.filter(v => v.cat !== 'baja' && !/^\d{4}-\d{2}-\d{2}$/.test(v.itvVto || ''));
    out.push({ id: 'itv', titulo: 'Vehículos sin fecha de vencimiento de ITV', planilla: 'Hoja de cada vehículo (LISTADO DE VEHÍCULO RAT NUEVO)',
      ayuda: 'Sin la fecha, el portal no puede avisar cuándo vence y el vehículo figura como "no apto".',
      columnas: ['Interno', 'Patente', 'Vehículo', 'Asignado'],
      filas: sinItv.map(v => [v.interno || '', v.patente || '', [v.tipo, v.modelo].filter(Boolean).join(' '), v.asignada || v.ubicacion || '']) });
  }
  if (htas) {
    const conocidas = new Set((ubicaciones || []).map(u => String(u).trim().toUpperCase()));
    const activas = htas.filter(h => String(h.e || '').toUpperCase() !== 'BAJA');
    const sinU = activas.filter(h => !String(h.u || '').trim());
    const rara = conocidas.size ? activas.filter(h => String(h.u || '').trim() && !conocidas.has(String(h.u).trim().toUpperCase())) : [];
    out.push({ id: 'ubic', titulo: 'Herramientas sin ubicación o con una ubicación que no está en la lista', planilla: 'Inventario Htas',
      ayuda: 'No aparecen bien en "A cargo de…" ni en "Afuera y a reparar". La lista de ubicaciones válidas está en la hoja Configuraciones.',
      columnas: ['Código', 'Herramienta', 'Ubicación cargada'],
      filas: [...sinU.map(h => [h.c || '', h.d || '', '(vacía)']), ...rara.map(h => [h.c || '', h.d || '', h.u])] });
    const pt = activas.filter(h => h.pertiga && !h.fe && !h.vto);
    if (pt.length) out.push({ id: 'ensayo', titulo: 'Pértigas sin fecha de ensayo', planilla: 'Inventario Htas (pértigas)',
      ayuda: 'Sin la fecha del último ensayo no se sabe si están vigentes.', columnas: ['Código', 'Pértiga', 'Dónde está'],
      filas: pt.map(h => [h.c || '', h.d || '', h.u || '']) });
  }
  if (reclamos) {
    const sinLinea = new Map(), sinPunto = new Map();
    for (const r of reclamos) {
      const nombre = r.et || r.linea || '(sin nombre)';
      const clave = (r.tipo === 'termo' ? 'Termografía' : 'Poda') + '|' + nombre;
      const ubicada = r.et ? r.etIdx >= 0 : (r.lineas && r.lineas.length);
      if (!ubicada) sinLinea.set(clave, (sinLinea.get(clave) || 0) + 1);
      else if (!r.et && !r.pos) sinPunto.set(clave, (sinPunto.get(clave) || 0) + 1);
    }
    const filas = m => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [t, nom] = k.split('|'); return [nom, t, String(n)]; });
    out.push({ id: 'equiv', titulo: 'Líneas o E.T. de los reclamos que no se encuentran en el mapa', planilla: 'RelevamientoCBA, APP_Poda y RAT - Termografía',
      ayuda: 'El nombre no coincide con ninguna línea o E.T. del mapa (por ejemplo, está escrito de otra forma). Esos reclamos no se dibujan.',
      columnas: ['Línea o E.T. como está escrita', 'Tipo', 'Reclamos'], filas: filas(sinLinea) });
    out.push({ id: 'punto', titulo: 'Reclamos sin ubicación exacta (se dibujan en el medio de la línea)', planilla: 'RelevamientoCBA (piquetes) y APP_Poda',
      ayuda: 'La línea se encontró, pero el vano o piquete no tiene coordenadas en el relevamiento.',
      columnas: ['Línea', 'Tipo', 'Reclamos'], filas: filas(sinPunto) });
  }
  if (termo && termo.activos) {
    const sinPri = [];
    for (const a of termo.activos) for (const p of a.pend || []) if (!p.p) sinPri.push([a.nombre || '', p.r || '', p.f || '']);
    if (sinPri.length) out.push({ id: 'termoPri', titulo: 'Puntos calientes sin prioridad', planilla: 'RAT - Termografía',
      ayuda: 'Sin prioridad no se sabe si son de mantenimiento inmediato, programado o preventivo; en el mapa salen como baja.',
      columnas: ['Línea o E.T.', 'Reclamo', 'Fecha'], filas: sinPri });
  }
  return out;
}

/**
 * Tendencia del ΔT de cada punto de una línea o E.T. (desde 1.35.0). Agrupa las mediciones por apoyo o vano
 * (y elemento, si no hay apoyo) y las ordena por fecha. cambio = último ΔT − primero (solo con 2 o más mediciones).
 * @param {{f?: string, a?: string, r?: string, dt?: number|null, sn?: boolean, pend?: boolean}[]} filas
 */
export function tendenciaDT(filas) {
  const g = new Map();
  for (const x of filas || []) {
    if (x.sn || x.dt == null || isNaN(Number(x.dt)) || !/^\d{4}-\d{2}-\d{2}$/.test(x.f || '')) continue;
    const punto = String(x.a || '').trim() ? 'Apoyo/vano ' + String(x.a).trim() : String(x.r || 'Sin apoyo').trim();
    const k = punto.toUpperCase();
    if (!g.has(k)) g.set(k, { punto, elemento: x.r || '', serie: [] });
    g.get(k).serie.push({ f: x.f, dt: Number(x.dt), pend: !!x.pend });
  }
  return [...g.values()].map(p => {
    p.serie.sort((a, b) => a.f.localeCompare(b.f));
    const n = p.serie.length, ult = p.serie[n - 1];
    return { ...p, ultimo: ult.dt, ultimaFecha: ult.f, pend: ult.pend, cambio: n > 1 ? Math.round((ult.dt - p.serie[0].dt) * 10) / 10 : null };
  }).sort((a, b) => (b.cambio ?? -1e9) - (a.cambio ?? -1e9) || b.ultimo - a.ultimo);
}

// ---------------- Trabajos con tensión (TcT) ----------------
// Trabajos pendientes que la cuadrilla de TcT puede hacer sin pedir cero tensión (antes, el Word "PARA TcT").

export const TIPOS_TCT = [
  { id: 'Nido', color: '#8A5300', fondo: '#FFF0D6' },
  { id: 'Poda', color: '#0B5D44', fondo: '#E3F3EA' },
  { id: 'Hilo', color: '#1F5FA8', fondo: '#E4EEFA' },
  { id: 'Otro', color: '#53625C', fondo: '#ECEFED' }
];

/** Tipo de trabajo según el texto (nido, poda, hilo u otro). */
export function tipoTct(texto) {
  const t = String(texto || '').toUpperCase();
  if (t.includes('NIDO')) return 'Nido';
  if (t.includes('PODA') || t.includes('ARBOL') || t.includes('ÁRBOL')) return 'Poda';
  if (t.includes('HILO')) return 'Hilo';
  return 'Otro';
}

const sinTildes = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texto de búsqueda de un trabajo TcT. */
export function textoTct(t) {
  return sinTildes([t.linea, t.ubicacion, t.tipo, t.descripcion, t.realizado && t.realizado.obs].filter(Boolean).join(' '));
}

/**
 * Agrupa los trabajos por línea (o E.T.), con los filtros de la pantalla.
 * @param {Array<{linea: string, estado?: string, tipo?: string, fecha?: string}>} lista
 * @param {{q?: string, estado?: string, tipo?: string}} f  estado: pendiente | realizado | '' (todos)
 */
export function agruparTct(lista, f = {}) {
  const q = sinTildes(f.q || '').trim();
  const filtrados = lista.filter(t => (!f.estado || (t.estado || 'pendiente') === f.estado)
    && (!f.tipo || t.tipo === f.tipo) && (!q || textoTct(t).includes(q)));
  /** @type {Map<string, any[]>} */
  const grupos = new Map();
  filtrados.forEach(t => {
    const k = String(t.linea || 'Sin línea').trim();
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(t);
  });
  // Dentro de cada línea, lo más nuevo primero; las líneas, por nombre
  return [...grupos.entries()]
    .map(([linea, items]) => ({ linea, items: items.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || ''))) }))
    .sort((a, b) => a.linea.localeCompare(b.linea, 'es'));
}

/** Link de Google Maps a partir de lo que se pegue: un link o "lat, lon". Devuelve '' si no sirve. */
export function linkMapsTct(texto) {
  const t = String(texto || '').trim();
  if (!t) return '';
  const m = t.match(/^(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)$/);
  if (m) return `https://www.google.com/maps?q=${m[1]},${m[2]}`;
  return /^https:\/\/[\w.-]+\.[a-z]{2,}\//i.test(t) ? t.slice(0, 300) : '';
}

// ---------------- Flujo de la información ----------------

/**
 * Cómo se dibuja un camino según la última vez que cambió su dato.
 * @param {number} ms  0 si no se sabe
 * @param {number} ahora
 * @returns {'activo'|'quieto'}  activo: cambió en las últimas 24 horas
 */
export function estadoFlujo(ms, ahora) {
  return ms > 0 && ahora - ms < 24 * 3600000 ? 'activo' : 'quieto';
}

/**
 * Cómo viene un script según lo que informan el consumo (corridas de 24 h) y el Panel técnico (tareas activas).
 * @param {string} funcion
 * @param {number} esperadas  corridas por día que tendría que hacer
 * @param {any} consumo  tecnico/consumo con ms, o null
 * @param {any} tecnico  tecnico/estado con ms, o null
 * @param {number} ahora
 * @returns {{nivel: 'ok'|'aviso'|'falla'|'sin', corto: string, texto: string}}
 */
export function saludScript(funcion, esperadas, consumo, tecnico, ahora) {
  const fresco = d => !!(d && d.ms && ahora - d.ms < 3 * 3600000);
  if (fresco(tecnico) && Array.isArray(tecnico.disparadores) && !tecnico.disparadores.includes(funcion)) {
    return { nivel: 'falla', corto: 'Sin tarea automática', texto: 'La tarea automática no está activada: este script no corre solo.' };
  }
  if (!fresco(consumo) || !consumo.script) return { nivel: 'sin', corto: '', texto: 'Sin información reciente de sus corridas.' };
  const t = (consumo.script.tareas || []).find(x => x.funcion === funcion);
  const n = (t && t.n24) || 0, f = (t && t.fallas24) || 0;
  if (!n) return { nivel: 'falla', corto: 'No corre hace 24 h', texto: 'No corrió ninguna vez en las últimas 24 horas.' };
  const cuenta = `${n} corrida${n === 1 ? '' : 's'} en 24 h`;
  // Una sola "falla" puede ser la corrida que estaba en marcha cuando se contó: no se avisa
  if (f > 1 && f >= n / 2) return { nivel: 'falla', corto: `Fallaron ${f} de ${n}`, texto: `Fallaron ${f} de sus ${cuenta}.` };
  if (f > 1 && f >= n * 0.05) return { nivel: 'aviso', corto: `Fallaron ${f} de ${n}`, texto: `Fallaron ${f} de sus ${cuenta}; el resto salió bien.` };
  if (n < esperadas / 2) return { nivel: 'aviso', corto: `Atrasado: ${n} de ${esperadas}`, texto: `Corrió ${n} veces en 24 h y tendría que hacerlo unas ${esperadas}.` };
  return { nivel: 'ok', corto: '', texto: `Funciona bien: ${cuenta}, ${f > 1 ? `${f} con falla (menos del 5 %)` : 'sin fallas repetidas'}.` };
}

/**
 * Cómo viene la sincronización de reclamos (planilla OT Cuadrillas, otro proyecto de Apps Script): la fecha y el
 * resultado que deja en su hoja Config, que PanelTecnico.gs copia cada hora a tecnico/estado.
 * @param {any} tecnico  tecnico/estado con ms, o null
 * @param {number} ahora
 * @returns {{nivel: 'ok'|'aviso'|'falla'|'sin', corto: string, texto: string}}
 */
export function saludReclamos(tecnico, ahora) {
  const hoja = ((tecnico && tecnico.hojas) || []).find(h => h.nombre === 'OT Cuadrillas (reclamos)');
  const celda = c => String(((hoja && hoja.filas) || []).map(f => f.c === c ? f.v : '').join('') || '').trim();
  const m = celda('Última sincronización').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})/);
  if (!m || !tecnico.ms || ahora - tecnico.ms > 3 * 3600000) return { nivel: 'sin', corto: '', texto: 'Sin información reciente de sus corridas.' };
  const dos = x => String(x).padStart(2, '0');
  const ms = Date.parse(`${m[3]}-${dos(m[2])}-${dos(m[1])}T${dos(m[4])}:${m[5]}:00-03:00`);
  const horas = Math.floor((ahora - ms) / 3600000), cuando = `${m[1]}/${m[2]} a las ${m[4]}:${m[5]}`;
  if (horas >= 24) return { nivel: 'falla', corto: `Parado hace ${Math.floor(horas / 24)} d`, texto: `No corre desde el ${cuando}: los reclamos nuevos no llegan al portal.` };
  const res = celda('Resultado de la sincronización');
  if (/^ERROR/i.test(res)) return { nivel: 'falla', corto: 'Falló la última vez', texto: `La última corrida (${cuando}) falló. ${res}` };
  // La revisión llega cada hora: hasta 5 h puede ser una corrida salteada
  if (horas >= 5) return { nivel: 'aviso', corto: `Atrasado: ${horas} h`, texto: `Corrió por última vez el ${cuando} y tendría que hacerlo cada hora.` };
  return { nivel: 'ok', corto: '', texto: `Funciona bien: última corrida el ${cuando}.` };
}

// ---------------- Ubicación de cuadrillas ----------------

/**
 * En qué línea está hoy cada cuadrilla, según las licencias de hoy a su nombre (lo que devuelve Cuadrillas.gs).
 * Primero las que tienen una licencia abierta; adentro de cada una, la más nueva arriba.
 * @param {{hoy: string, lic: any[]}} d
 * @returns {{n: string, abierta: boolean, lic: any[]}[]}
 */
export function cuadrillasHoy(d) {
  /** @type {Object<string, any[]>} */
  const por = {};
  (d.lic || []).filter(l => l.rec === d.hoy).forEach(l => String(l.c || '').split('/').map(x => x.trim()).filter(Boolean)
    .forEach(n => { (por[n] = por[n] || []).push(l); }));
  return Object.keys(por).map(n => ({ n, abierta: por[n].some(l => !l.can && !l.sus), lic: por[n].sort((a, b) => b.recH.localeCompare(a.recH)) }))
    .sort((a, b) => Number(b.abierta) - Number(a.abierta) || a.n.localeCompare(b.n, 'es'));
}

// ---------------- Perfilado de aisladores (resultados que manda la app de perfilado) ----------------

/** Fases y caras en el orden de la planilla oficial. Las lecturas del perfilador son adimensionales. */
export const PERFILADO_FASES = ['F1', 'F2', 'F3'];
export const PERFILADO_CARAS = ['EXT', 'INT'];

/**
 * Columnas con lecturas de un perfilado, agrupadas por lado (A y B), en orden F1 ext, F1 int, F2 ext…
 * @param {{lect?: Record<string, (number|null)[]>, ladoA?: string, ladoB?: string}} reg
 * @returns {{lado: string, nombre: string, cols: {key: string, fase: string, cara: string, nombre: string}[]}[]}
 */
export function ladosPerfilado(reg) {
  const lect = (reg && reg.lect) || {};
  return ['A', 'B'].map(lado => {
    /** @type {{key: string, fase: string, cara: string, nombre: string}[]} */
    const cols = [];
    PERFILADO_FASES.forEach(fase => PERFILADO_CARAS.forEach(cara => {
      const key = `${lado}_${fase}_${cara}`;
      if (Array.isArray(lect[key]) && lect[key].some(v => typeof v === 'number')) {
        cols.push({ key, fase, cara, nombre: `${fase} ${cara === 'EXT' ? 'ext' : 'int'}` });
      }
    }));
    const nombre = String((lado === 'A' ? reg.ladoA : reg.ladoB) || '').trim();
    return { lado, nombre: nombre && !/^LADO [AB]$/i.test(nombre) ? nombre : '', cols };
  }).filter(l => l.cols.length);
}

/**
 * Cuántas lecturas tiene un perfilado y sus valores mínimo y máximo.
 * @param {{lect?: Record<string, (number|null)[]>}} reg
 */
export function resumenPerfilado(reg) {
  const vals = Object.values((reg && reg.lect) || {}).flat().filter(v => typeof v === 'number' && isFinite(v));
  return { lecturas: vals.length, minimo: vals.length ? Math.min(...vals) : null, maximo: vals.length ? Math.max(...vals) : null };
}

/** Fecha y hora (ISO) en formato argentino corto: 29/09/2026 09:47. */
export function fechaHoraAR(iso) {
  const d = new Date(iso || '');
  if (isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Tope del eje de los gráficos: cuatro divisiones de un paso redondo (1, 1,5, 2, 2,5 o 5). */
export function escalaPerfilado(max) {
  if (!(max > 0)) return 4;
  const base = Math.pow(10, Math.floor(Math.log10(max / 4)));
  const paso = [1, 1.5, 2, 2.5, 5, 10].map(x => x * base).find(x => x * 4 >= max - 1e-9) || 10 * base;
  return Math.round(paso * 4 * 1e6) / 1e6;
}

/** "SUSPENSION SIMPLE" → "Suspensión simple" */
export function tipoCadena(t) {
  return String(t || '').toLowerCase().replace(/\b(suspensi|retenci)on\b/g, '$1ón').replace(/^./, c => c.toUpperCase());
}

/** Número con coma decimal; sin dato, una raya. @param {number|null} v */
export const conComa = v => (v === null ? '—' : String(v).replace('.', ','));

// ---------------- Maquetas 3D ----------------

/**
 * Lee un archivo .maqueta: "MAQ1", el largo del índice en 10 dígitos, el índice (JSON) y los contenidos uno atrás del otro.
 * No lo carga entero en memoria: de cada contenido devuelve su pedazo de archivo.
 * @param {Blob & {name?: string}} archivo
 * @returns {Promise<PaqueteMaqueta>}
 */
export async function leerPaqueteMaqueta(archivo) {
  const mal = () => new Error(`"${archivo.name || 'El archivo'}" no es una maqueta o está incompleto.`);
  const cab = await archivo.slice(0, 16).text();
  if (!/^MAQ1\n\d{10}\n$/.test(cab)) throw mal();
  const largo = Number(cab.slice(5, 15));
  let ix;
  try { ix = JSON.parse(await archivo.slice(16, 16 + largo).text()); } catch (_) { throw mal(); }
  if (!ix || !/^[a-z0-9-]{1,60}$/.test(ix.id || '') || !ix.meta || !Array.isArray(ix.archivos)) throw mal();
  let desde = 16 + largo;
  const archivos = ix.archivos.map(a => {
    if (!/^[a-z0-9]{1,20}$/.test(a.k || '') || !['json', 'jpg'].includes(a.t) || !(a.n > 0)) throw mal();
    const blob = archivo.slice(desde, desde + a.n);
    desde += a.n;
    return { k: a.k, t: a.t, blob };
  });
  if (desde !== archivo.size) throw mal();
  return { id: ix.id, parte: Number(ix.parte) || 1, de: Number(ix.de) || 1, meta: ix.meta, archivos };
}
