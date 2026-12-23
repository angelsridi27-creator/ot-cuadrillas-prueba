# Portal de Mantenimiento · CBA

Portal del Departamento Redes de Alta Tensión de EPEC (Córdoba) para planificar y seguir el mantenimiento de las líneas: órdenes de trabajo de las cuadrillas, reclamos en el mapa, poda, termografía, vehículos, herramientas, pañol y remitos.

Es una aplicación web instalable (PWA) que usa Firebase (inicio de sesión y base Firestore). Los datos de las planillas de Google los trae un Apps Script aparte.

## Estructura

| Archivo | Qué tiene |
| --- | --- |
| `index.html` | Página única del portal |
| `js/main.js` | Arranque y router (qué pantalla mostrar según la dirección) |
| `js/nucleo.js` | Estado compartido, utilidades, permisos, tema claro/oscuro, íconos |
| `licencias/index.html` | Tablero de licencias y recierres (d3), que el panel muestra en la sección "Licencias y recierres". Los datos los entrega el Apps Script del tablero con `?datos=1`; las trazas salen de `data/geo.json` |
| `js/vistas/` | Una pantalla o grupo de pantallas por archivo: `licencias` (marco del tablero), `acceso`, `cuadrilla` (celular), `panel` (menú del supervisor), `gestion` (OT, usuarios, opciones), `portal` (termografía, vehículos, mapa), `recordatorios` (propios y para otros usuarios), `calendario` (los recordatorios por mes), `maquetas` (estaciones en 3D), `herramientas` (inventario, pértigas, pañol), `remitos`, `inicio`, `buscar` (buscador general), `registro` (registro de actividad), `demo` |
| `maqueta3d/` | Visor 3D de las maquetas (three.js) que la sección "Maquetas 3D" muestra en un marco. No trae datos: el modelo y las fotos salen de la base (`maquetas`, `maquetas_archivos`) con el permiso del usuario. **No subir fotos ni modelos de estaciones a este repositorio: es público** |
| `js/acciones.js` | Qué pasa al tocar botones, cambiar campos y enviar formularios |
| `js/logica.js` | Cálculos sin Firebase ni pantalla (fechas, avance de OT, ITV, ensayos, remitos, permisos) |
| `js/db.js` | Lectura y escritura en Firebase |
| `js/pdf.js`, `js/pdf-remito.js` | PDF de las OT y de los remitos |
| `js/mapa.js`, `js/lineas-mapa.js` | Mapa de reclamos |
| `js/config.js` | Configuración y número de versión |
| `sw.js` | Caché del celular para abrir sin señal |
| `css/app.css` | Estilos (modo claro y oscuro) |
| `js/excel.js` | Arma los .xlsx del botón "Excel" de cada tabla (sin librerías) |
| `js/novedades.js` | Versiones con nombre y lo que trae cada una (pantalla Novedades) |
| `tipos/` | Forma de los datos (OT, reclamos, remitos, usuarios…) para el control de tipos |
| `tests/` | Pruebas automáticas |

## Pruebas

Se necesita Node 20 o más nuevo. No hay nada que instalar.

```
npm test
```

Corren solas en GitHub cada vez que se sube un cambio: el resultado está en la pestaña **Actions** del repositorio.

- `tests/logica.test.js`: los cálculos del portal (jornadas de las OT, avance, permisos, ITV, ensayos, recordatorios, remitos).
- `tests/proyecto.test.js`: controles al publicar (la versión de `config.js` y la de `sw.js` coinciden, todos los archivos están en la precarga, los `import` apuntan a archivos que existen).

### Pruebas de pantalla

Abren el portal en un navegador sin ventana y lo recorren como una persona: entrar (y equivocar la contraseña), abrir cada sección, abrir una OT, emitir y anular un remito, el modo oscuro, el celular y el entorno de prueba.

```
pip install playwright
python -m playwright install chromium
python -m unittest discover -s tests/pantalla -p "prueba_*.py" -v
```

No tocan nada real: Firebase se reemplaza por el simulador de `tests/pantalla/simulador/` (arranca con los datos ficticios de `data/demo.json`), las llamadas al Apps Script las responde `script-falso.js`, y la prueba falla si el portal intenta conectarse a Firebase o al Apps Script verdaderos. Usuarios de prueba: el administrador y los de `data/demo.json` (por ejemplo `rojo.g`), todos con la contraseña `123456`.

### Pruebas de las reglas de Firebase

`firestore.rules` es la copia de las reglas que están publicadas en el proyecto real. `tests/reglas/reglas.test.mjs` las prueba con el emulador oficial de Firebase contra una base de mentira: que cada operario vea solo sus OT, que nadie se dé permisos a sí mismo, que los remitos con datos personales los lea solo quien tiene el permiso, que lo que escribe el Apps Script no se pueda tocar desde el portal, etc. Necesitan Java; en GitHub corren solas.

Cuando se cambian las reglas: se edita `firestore.rules`, se sube, se espera el ✓ verde y recién ahí se pegan en Firebase.

### Control de tipos

`tipos/portal.d.ts` describe cómo es cada dato del portal (una OT, sus renglones y marcas, un reclamo, un remito, un usuario, la configuración…), y las funciones de `js/db.js` y `js/logica.js` dicen en comentarios JSDoc qué reciben y qué devuelven. TypeScript revisa todo el código con eso, sin cambiar cómo se publica: el portal sigue siendo JavaScript común. Avisa, por ejemplo, si una pantalla usa `ot.numero` en lugar de `ot.nro`, si se le pasa un texto a una función que espera una OT o si falta un campo obligatorio.

```
npm install
npm run tipos
```

Si se agrega un campo nuevo a un documento de Firebase, se agrega también en `tipos/portal.d.ts`. Las versiones de Firebase y pdf-lib de `package.json` tienen que ser las mismas que carga `index.html` (`npm test` lo controla).

GitHub corre las cuatro tandas de pruebas solas en cada cambio (pestaña *Actions*): lógica, tipos, pantallas y reglas.

## Publicar una versión nueva

1. Subir el número en `js/config.js` (`VERSION_APP`) y el mismo en `sw.js` (`VERSION`). Subir también `AVISAR_VERSION_APP`, salvo que la versión traiga solo cosas del administrador: así a los demás no les sale el aviso de versión nueva.
2. Agregar arriba de todo en `js/novedades.js` la entrada de la versión: número, fecha, un nombre corto y qué trae, en palabras del usuario. Cada cambio dice para quién es: `todos` (cuadrillas y supervisores), `sup` o `admin` (solo el administrador). Es lo que ve cada uno en la pantalla Novedades y en el aviso que sale después de actualizar.
3. Correr `npm test` (avisa si falta la entrada de la versión nueva).
4. Subir los archivos cambiados. GitHub Pages publica solo.
