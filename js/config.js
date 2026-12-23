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

// App de perfilado de cadenas de aisladores: entra con el mismo usuario y contraseña del portal (proyecto real).
// Quién puede usarla se habilita en Usuarios → Permisos ("Usar la app de perfilado", permiso appPerfilado).
export const URL_APP_PERFILADO = 'https://angelsridi27-creator.github.io/AppPerfilado/v3/';

// Tablero de licencias y recierres (Apps Script aparte).
export const URL_TABLERO_LICENCIAS = 'https://script.google.com/macros/s/AKfycby8c6VeGA3VJJfCcmOXmvdsHJM8OctIwkNHx3_aFUKRFFYr9GhEA_9t_xnGsTT1dD4I/exec';

// Planilla de licencias, francos y 63o del personal (la sincroniza con el portal FrancosSync.gs).
// Web app del proyecto "Portal · Scripts", que cambia contraseñas, elimina usuarios y emite remitos.
// En el entorno de prueba no se usa: escribe en las planillas y en la base reales.
export const URL_ADMIN_USUARIOS = ES_PRUEBA ? '' : 'https://script.google.com/macros/s/AKfycbyEENHr2p1Uy2BOeveacSKJrE75Q9xxh7RBlOMx2z6uqlJkuhqKLCpLLYLArDoH8fFI/exec';
export const URL_PLANILLA_FRANCOS = 'https://docs.google.com/spreadsheets/d/1irUtMwMsvLGcFSxCmuWr4YImbuNCwLHCoLtZKTzOeIw/edit';

// FrancosSync.gs vive en "Portal · Scripts" desde el 22/12/2026: "Actualizar" y el aviso al cargar usan esa misma
// dirección. Sincroniza con la base del portal REAL: en prueba la sección queda sin sincronizar.
export const URL_FRANCOS_SCRIPT = URL_ADMIN_USUARIOS;

// Nombre de la app y firma
export const TITULO_APP = 'Portal de Mantenimiento · CBA';
export const NOMBRE_DUENO = 'Angel Sridi';
export const FIRMA = 'Desarrollado por ' + NOMBRE_DUENO;

// Última versión que se le avisa a todos ("Hay una versión nueva del portal"). Normalmente es igual a VERSION_APP;
// si una versión solo trae cosas del administrador, se deja la anterior y a los demás no les aparece nada.
// Tiene que ir ARRIBA de VERSION_APP: js/version.js toma el primer número que encuentra en este archivo.
export const AVISAR_VERSION_APP = '1.50.0';
export const VERSION_APP = '1.58.0';
