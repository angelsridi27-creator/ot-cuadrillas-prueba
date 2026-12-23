// Forma de los datos del portal (lo que hay en Firebase y lo que manejan las pantallas).
// Solo lo usa el control de tipos (npm run tipos): no se carga en el navegador.
// Los nombres se usan directo en los comentarios JSDoc del código, por ejemplo:  /** @param {OT} ot */
// Si se agrega un campo nuevo a un documento, agregarlo acá; si se escribe mal en el código, el control avisa.

/** Fecha de Firebase (Timestamp), texto ISO según quién la escribió, o "hora del servidor" al escribir. */
type FechaFirebase = { toDate(): Date } | string | null | import('firebase/firestore').FieldValue;

// ---------------- Usuarios y permisos ----------------

type Rol = 'supervisor' | 'operario' | 'inspector' | 'empresa';

interface Permisos {
  /** Secciones del panel que se le ocultan a un supervisor. */
  ocultos?: string[];
  /** Ids de planillas del menú que no ve. */
  planillasOcultas?: string[];
  /** Secciones que hay que habilitar una por una (remitos, remitos históricos…). */
  habilitados?: string[];
}

/** usuarios/{uid} */
interface Usuario {
  id?: string;
  usuario: string;
  nombre: string;
  rol: Rol;
  cuadrilla?: string;
  /** Rol "empresa": nombre de la empresa privada y su documento en poda_empresas (E-…). */
  empresa?: string;
  empresaId?: string;
  activo?: boolean;
  /** Viejo (hasta la 1.57): acceso a la app de perfilado. Ahora es el permiso appPerfilado. */
  perfilado?: boolean;
  permisos?: Permisos;
  demo?: boolean;
  creado?: FechaFirebase;
}

/** El usuario con sesión iniciada: su documento más uid y correo. */
interface Perfil extends Usuario {
  uid: string;
  email: string;
}

// ---------------- Configuración ----------------

interface Planilla { id: string; nombre: string; url: string; }

/** config/general, ya completada con los valores por defecto (db.escucharConfig). */
interface Config {
  colores: string[];
  ultimaSecuencia: number;
  codigosLinea: Record<string, string>;
  codigosOT: Record<string, string>;
  tachadoPodaPrivada: boolean;
  rayos?: { km: number; min: number; fecha?: string; porNombre?: string } | null;
  tachadoPodaPrivadaCambio?: { fecha: string; por: string; porNombre: string } | null;
  planillas?: Planilla[];
}

// ---------------- Reclamos y OT ----------------

type Prioridad = 'Rojo' | 'Amarillo' | 'Verde' | '' | string;

/** reclamos/{id}: un reclamo del relevamiento (lo trae el Apps Script desde RelevamientoCBA). */
interface Reclamo {
  id: string;
  linea: string;
  piquete: string;
  categoria: string;
  observacion?: string;
  textoOT?: string;
  prioridad?: Prioridad;
  estado: string;
  otNro?: string;
  fecha?: string;
  fechaEjecucion?: string;
  responsable?: string;
  coordenadas?: string;
  privado?: Record<string, any>;
}

/** Un renglón de la OT (un reclamo). */
interface ItemOT {
  rid: string;
  pq: string;
  txt: string;
  prio: Prioridad;
  categoria: string;
  fila: string;
  coord?: string;
}

/** Lo que marcó la cuadrilla en un renglón. */
interface Marca {
  estado: 'realizado' | 'proceso';
  fecha: string;
  motivo?: string;
  por?: string;
  nombre?: string;
  ts?: FechaFirebase;
  /** Si fue "en proceso" antes de quedar realizado. */
  proceso?: { fecha: string; motivo: string; nombre: string };
}

/** ots/{id} */
interface OT {
  id: string;
  nro: string;
  linea: string;
  codigoLinea?: string;
  cuadrilla: string;
  fechaEmision: string;
  hora?: string;
  estado: 'abierta' | 'cerrada' | string;
  items: ItemOT[];
  marcas?: Record<string, Marca>;
  prioritarios?: Record<string, boolean>;
  privados?: Record<string, { fecha: string; empresa: string; vano: string; porNombre: string }>;
  obsJornadas?: Record<string, string>;
  encargados?: string[];
  relevo?: string;
  relevamientos?: { texto: string; fecha?: string }[];
  relevCorte?: string;
  observacion?: string;
  creadoPor?: string;
  creado?: FechaFirebase;
  actualizado?: FechaFirebase;
}

/** Lo que completa el supervisor al emitir una OT (db.emitirOt). */
interface DatosEmision {
  nro: string;
  secuencia: number;
  linea: string;
  codigoLinea?: string;
  cuadrilla: string;
  encargados?: string[];
  relevo?: string;
  relevCorte?: string;
  observacion?: string;
  prioritarios?: string[];
}

// ---------------- Remitos ----------------

interface DestinoRemito {
  senor: string; nombre: string; tel: string; localidad: string; domicilio: string;
  cp: string; provincia: string; cuit: string; ubic: string; div: string;
}

/** Un renglón del remito: una herramienta (k 'hta'), un insumo del pañol (k 'panol') o algo libre. */
interface ItemRemito {
  k: 'hta' | 'panol' | 'libre' | string;
  d: string;
  q: number;
  [campo: string]: any;
}

/** destinatarios/{id}: a quién se le hacen remitos (base propia del portal desde 1.30.0). */
interface Destinatario {
  id?: string;
  clase: 'persona' | 'deposito' | 'taller' | 'laboratorio' | string;
  senor?: string;
  nombre?: string;
  tel?: string;
  localidad?: string;
  domicilio?: string;
  cp?: string;
  provincia?: string;
  cuit?: string;
  ubic?: string;
  div?: string;
  notas?: string;
  activo?: boolean;
  [campo: string]: any;
}

/** remitos/{id}: remito emitido desde el portal (lo guarda el Apps Script RemitosPortal.gs). */
interface Remito {
  id?: string;
  nro: string;
  nros?: string[];
  tipo: string;
  tipoNombre?: string;
  fecha: string;
  destino: DestinoRemito;
  estadoHta?: string;
  obs?: string;
  items: ItemRemito[];
  estado: 'emitido' | 'firmado' | 'anulado' | string;
  emisor?: { uid: string; nombre: string };
  anio?: number;
  creado?: string;
  firmadoPor?: { uid: string; nombre: string };
  firmadoEn?: string;
  anulado?: { motivo: string; por?: { uid?: string; nombre: string }; fecha?: string };
}

// ---------------- Recordatorios ----------------

/** usuarios/{uid}/recordatorios/{id} */
interface Recordatorio {
  id: string;
  texto: string;
  fecha: string;
  hora?: string;
  nota?: string;
  hecho?: boolean;
  hechoEn?: string;
  /** Se repite: '' (no), 'semana' o 'mes'. Al marcarlo hecho pasa a la próxima fecha. */
  repite?: string;
  /** Con repite 'mes': día del mes elegido (para que el 31 no se corra después de febrero). */
  diaMes?: number;
  /** Si lo mandó otro usuario (un supervisor), quién. */
  de?: { uid: string; nombre: string };
}

// ---------------- Registro de errores y panel técnico ----------------

/** errores/{id} (lo arma js/errores.js); ms: la fecha en milisegundos, para ordenar. */
interface ErrorRegistrado {
  id: string;
  uid: string;
  nombre?: string;
  rol?: string;
  pantalla?: string;
  origen?: string;
  mensaje: string;
  pila?: string;
  version?: string;
  navegador?: string;
  enLinea?: boolean;
  fecha?: FechaFirebase;
  ms: number;
}

/** conexiones/{uid}: con qué versión y navegador entró cada uno la última vez. */
interface Conexion {
  uid: string;
  version: string;
  navegador: string;
  nombre: string;
  rol: string;
  fecha?: FechaFirebase;
  ms: number;
}

/** Error con un dato extra: si falló por falta de conexión. */
interface ErrorConConexion extends Error { conexion?: boolean; }

/** Un período de trabajo de la OT (logica.jornadasDeOT): uno de los casilleros de "Fecha Ejecución". */
interface Jornada {
  n: number;
  fecha: string;
  fechas: string[];
  texto: string;
  color: string;
  excedida: boolean;
}

// ---------------- Estado de la pantalla (S, en js/nucleo.js) ----------------

/**
 * Lo que recuerda el portal mientras está abierto. Los campos conocidos se revisan con su tipo;
 * las pantallas guardan además datos propios (filtros, borradores), por eso admite otros campos.
 */
interface EstadoPortal {
  user: { uid: string; email: string } | null;
  perfil: Perfil | null;
  config: Config;
  subs: (() => void)[];
  ot: OT | null;
  listaOts?: OT[];
  reclamos: Reclamo[] | null;
  usuarios: Usuario[] | null;
  rec: Recordatorio[];
  [campo: string]: any;
}

/** registro/{id}: un renglón del registro de actividad (quién hizo qué). ms: la fecha en milisegundos. */
interface RenglonRegistro {
  id: string;
  uid: string;
  nombre: string;
  rol?: string;
  accion: string;
  detalle: string;
  ref?: string;
  fecha?: FechaFirebase;
  ms: number;
}

/** Un agente en la planilla de licencias: id (del nombre), nombre tal como está en la hoja y grupo (1, 2, …). */
interface AgenteFrancos { id: string; n: string; g: number; }

/**
 * francos/{AAAA-MM}: un mes de la planilla de licencias, francos y 63o (lo sincroniza FrancosSync.gs).
 * m: por agente, un carácter por día ('.', 'L' licencia anual, 'F' franco, 'P' 63 "o", 'V' viaje).
 * fer: 'F' en los días feriados. sem: letra del día de la semana de cada día.
 */
interface FrancosMes {
  id?: string;
  t: string;
  dias: number;
  sem: string;
  ag: AgenteFrancos[];
  m: { [agente: string]: string };
  fer: string;
  act?: FechaFirebase;
  por?: string;
  sinc?: FechaFirebase;
}

/** francos/indice: los meses que hay en la planilla y cómo salió la última sincronización. */
interface FrancosIndice {
  meses: { id: string; t: string }[];
  sync?: { en?: FechaFirebase; ok?: boolean; msg?: string };
}

/** Un archivo .maqueta ya leído: una maqueta 3D puede venir en varios (parte / de). */
interface PaqueteMaqueta {
  id: string; parte: number; de: number;
  meta: { nombre: string; fecha?: string; nota?: string; tapa?: string; base?: number[]; vistas?: Record<string, number[][]>; carteles?: string[]; fotos?: any[] };
  /** k: clave (modelo, suelo, mini, v000, t000) */
  archivos: { k: string; t: 'json' | 'jpg'; blob: Blob }[];
}
