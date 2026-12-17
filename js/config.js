// Entorno de prueba: el mismo código publicado en https://angelsridi27-creator.github.io/ot-cuadrillas-prueba/
// se conecta a otra base (ot-cuadrillas-prueba), para probar antes de publicar sin tocar los datos reales.
export const ES_PRUEBA = typeof location !== 'undefined' && /^\/ot-cuadrillas-prueba(\/|$)/.test(location.pathname);

// Configuración de los proyectos de Firebase (no es secreta: identifica el proyecto).
const FIREBASE_REAL = {
  apiKey: 'AIzaSyBGU7LNm1I36GN_vjzOmEHO6yVB1oClMFo',
  authDomain: 'ot-cuadrillas.firebaseapp.com',
  projectId: 'ot-cuadrillas',
  storageBucket: 'ot-cuadrillas.firebasestorage.app',
  messagingSenderId: '936584539568',
  appId: '1:936584539568:web:5f8a5ec142f97629bd3a75'
};
const FIREBASE_PRUEBA = {
  apiKey: 'AIzaSyBxda2YuDAuzA5wSfUMSMfJVre90O7pRO0',
  authDomain: 'ot-cuadrillas-prueba.firebaseapp.com',
  projectId: 'ot-cuadrillas-prueba',
  storageBucket: 'ot-cuadrillas-prueba.firebasestorage.app',
  messagingSenderId: '35145606117',
  appId: '1:35145606117:web:0cbcae8eb6f411e551450c'
};
export const firebaseConfig = ES_PRUEBA ? FIREBASE_PRUEBA : FIREBASE_REAL;

// App Check (Fraud Defense, antes reCAPTCHA Enterprise: el reCAPTCHA clásico quedó obsoleto): demuestra que los pedidos a la base salen del portal publicado y no de
// otro lado. Cada proyecto de Firebase tiene su propia clave (es pública: va en la página).
// Vacía = App Check apagado. Mientras Firebase no lo "exija", solo mide.
const APP_CHECK = { real: '6LeXqUcuAAAAADLaDwBgeWFlif4fLXrV4C9NvBGL', prueba: '6LequEcuAAAAAIv0mHlF48UCGzifVhmG8cVa-8_s' };
export const CLAVE_APP_CHECK = ES_PRUEBA ? APP_CHECK.prueba : APP_CHECK.real;

// Cuenta que siempre tiene permisos de supervisor (debe coincidir con firestore.rules).
export const CORREO_ADMIN = 'angelsridi27@gmail.com';

// Los operarios entran con un usuario corto; internamente se usa usuario@DOMINIO.
export const DOMINIO_USUARIOS = 'cuadrillas.app';

// Número de OT que se imprime en el PDF mientras no esté definida la numeración oficial.
// Cuando se defina, poner '' para que el PDF use el número de cada OT.
export const NRO_OT_PDF = 'xxxx-xx-xx';

// App de poda (mismo proyecto de Firebase y mismo sitio: la sesión del administrador se comparte).
export const URL_APP_PODA = 'https://angelsridi27-creator.github.io/poda-epec/';

// Tablero de licencias y recierres (Apps Script aparte).
export const URL_TABLERO_LICENCIAS = 'https://script.google.com/macros/s/AKfycbxA_SO7NAzyMpFCOc70ckOFwm1sqpw3poZ0oMZ2y_TZiNYBQtl4DYDxZGpwkHmFxJ7eRA/exec';

// Planilla de licencias, francos y 63o del personal (la sincroniza con el portal su Apps Script FrancosSync.gs).
// Web app del script FrancosSync.gs (en la planilla de francos): "Actualizar" y el aviso al cargar.
// Vacío = todavía no está publicada (el botón avisa y lo cargado se pasa a la planilla de madrugada).
// Desde la 1.36.2 el script sincroniza con la base del portal REAL: en prueba la sección queda sin sincronizar.
export const URL_FRANCOS_SCRIPT = ES_PRUEBA ? '' : 'https://script.google.com/macros/s/AKfycbz-zcnFTjSIySrGumztLePi_haSU8mGIMXaW1PyVH9UUvtrSA0YLN_CnRO8od53NlV-Hw/exec';
export const URL_PLANILLA_FRANCOS = 'https://docs.google.com/spreadsheets/d/1irUtMwMsvLGcFSxCmuWr4YImbuNCwLHCoLtZKTzOeIw/edit';

// Web app de Apps Script (planilla APP_Poda) que cambia contraseñas, elimina usuarios y emite remitos.
// Es la misma dirección que usa la app de poda para las fotos. En el entorno de prueba no se usa:
// escribe en las planillas y en la base reales.
export const URL_ADMIN_USUARIOS = ES_PRUEBA ? '' : 'https://script.google.com/macros/s/AKfycbz0IMl0nAI7lY8rtjzImtL0_URi38BNl3EETrYz1XiPKWCrdMZiMpM_PG4kfoh53UQ4CQ/exec';

// Nombre de la app y firma
export const TITULO_APP = 'Portal de Mantenimiento · CBA';
export const NOMBRE_DUENO = 'Angel Sridi';
export const FIRMA = 'Desarrollado por ' + NOMBRE_DUENO;

export const VERSION_APP = '1.37.2';
