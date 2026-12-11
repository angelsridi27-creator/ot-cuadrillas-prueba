# Portal de Mantenimiento · CBA

Portal del Departamento Redes de Alta Tensión de EPEC (Córdoba) para planificar y seguir el mantenimiento de las líneas: órdenes de trabajo de las cuadrillas, reclamos en el mapa, poda, termografía, vehículos, herramientas, pañol y remitos.

Es una aplicación web instalable (PWA) que usa Firebase (inicio de sesión y base Firestore). Los datos de las planillas de Google los trae un Apps Script aparte.

## Estructura

| Archivo | Qué tiene |
| --- | --- |
| `index.html` | Página única del portal |
| `js/main.js` | Pantallas y eventos |
| `js/logica.js` | Cálculos sin Firebase ni pantalla (fechas, avance de OT, ITV, ensayos, remitos, permisos) |
| `js/db.js` | Lectura y escritura en Firebase |
| `js/pdf.js`, `js/pdf-remito.js` | PDF de las OT y de los remitos |
| `js/mapa.js`, `js/lineas-mapa.js` | Mapa de reclamos |
| `js/config.js` | Configuración y número de versión |
| `sw.js` | Caché del celular para abrir sin señal |
| `css/app.css` | Estilos (modo claro y oscuro) |
| `tests/` | Pruebas automáticas |

## Pruebas

Se necesita Node 20 o más nuevo. No hay nada que instalar.

```
npm test
```

Corren solas en GitHub cada vez que se sube un cambio: el resultado está en la pestaña **Actions** del repositorio.

- `tests/logica.test.js`: los cálculos del portal (jornadas de las OT, avance, permisos, ITV, ensayos, recordatorios, remitos).
- `tests/proyecto.test.js`: controles al publicar (la versión de `config.js` y la de `sw.js` coinciden, todos los archivos están en la precarga, los `import` apuntan a archivos que existen).

## Publicar una versión nueva

1. Subir el número en `js/config.js` (`VERSION_APP`) y el mismo en `sw.js` (`VERSION`).
2. Correr `npm test`.
3. Subir los archivos cambiados. GitHub Pages publica solo.
