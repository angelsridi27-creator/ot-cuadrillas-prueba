// Versiones del portal con nombre y lo que trae cada una (registro de cambios).
// Al publicar una versión nueva, agregar su entrada ARRIBA de todo, con el mismo número que VERSION_APP.
//   para: 'todos' (cuadrillas y supervisores), 'sup' (supervisores) o 'admin' (solo el administrador)
import { compararVersion } from './logica.js';

export const NOVEDADES = [
  { version: '1.58.0', fecha: '2026-12-23', nombre: 'La app de perfilado, en Permisos', cambios: [
    { para: 'admin', txt: 'El acceso a la app de perfilado pasa a ser un permiso más: Usuarios → Permisos → Perfilado de aisladores. Se sacó la columna aparte. El botón Permisos aparece también en operarios e inspectores.' }
  ] },
  { version: '1.57.0', fecha: '2026-12-23', nombre: 'Maquetas 3D de las estaciones', cambios: [
    { para: 'admin', txt: 'Sección nueva "Maquetas 3D": las estaciones en 3D armadas con las fotos del dron. Tocando un equipo o un punto se ven sus fotos, común y térmica, y se pueden medir distancias.' },
    { para: 'admin', txt: 'Las maquetas se cargan con el botón "Cargar maqueta" (solo el administrador). Las fotos quedan guardadas en la base, no en la página.' },
    { para: 'admin', txt: 'Permiso nuevo en Permisos → Otros: "Maquetas 3D de las estaciones". Nadie lo tiene por defecto.' }
  ] },
  { version: '1.56.0', fecha: '2026-12-23', nombre: 'Informe del perfilado como planilla', cambios: [
    { para: 'admin', txt: 'El informe PDF del perfilado pasa a ser una planilla con recuadros: datos, lecturas de cada plato, un gráfico por fase, observaciones y lugar para las firmas (perfiló, revisó, aprobó). Sigue siendo una hoja por piquete.' }
  ] },
  { version: '1.55.0', fecha: '2026-12-23', nombre: 'Informe PDF del perfilado', cambios: [
    { para: 'admin', txt: 'Perfilado de aisladores: informe PDF nuevo, con una hoja por piquete. Trae el valor de cada plato, la mínima y la máxima, las observaciones y un gráfico por fase. Se baja de toda la línea o de un solo piquete.' }
  ] },
  { version: '1.54.0', fecha: '2026-12-23', nombre: 'Perfilado: elegir las fases del gráfico', cambios: [
    { para: 'admin', txt: 'Perfilado de aisladores: arriba de las curvas se elige qué fases se ven. Tocando una se ve solo esa, tocando otra se suma, y "Todas" vuelve a mostrar todas. La elección se mantiene al cambiar de piquete.' }
  ] },
  { version: '1.53.0', fecha: '2026-12-23', nombre: 'Perfilado con las cadenas dibujadas', cambios: [
    { para: 'admin', txt: 'Perfilado de aisladores: se elige el piquete arriba y se ven sus cadenas dibujadas, con la lectura al lado de cada aislador y el color según el valor, y debajo las curvas de las tres fases. Marca las lecturas en 0 y los aisladores sin lectura.' }
  ] },
  { version: '1.52.0', fecha: '2026-12-23', nombre: 'Resultados del perfilado de aisladores', cambios: [
    { para: 'admin', txt: 'Sección nueva "Perfilado de aisladores": el último perfilado de cada piquete que llega de la app de perfilado, por línea. Tocando un piquete se ven sus lecturas por lado y fase y las curvas.' },
    { para: 'admin', txt: 'Permisos → Otros: "Resultados del perfilado de aisladores". Por defecto nadie la ve salvo el administrador; se habilita por persona.' }
  ] },
  { version: '1.51.0', fecha: '2026-12-23', nombre: 'Calendario de recordatorios', cambios: [
    { para: 'admin', txt: 'Sección nueva "Calendario": tus recordatorios por mes. Tocando un día se ve lo que tiene y se agrega uno nuevo.' },
    { para: 'admin', txt: 'Los recordatorios se pueden repetir cada semana o cada mes: al marcarlos como hechos pasan solos a la próxima fecha.' },
    { para: 'admin', txt: 'Permiso nuevo en Permisos → Otros: "Calendario de recordatorios". Nadie lo tiene por defecto.' }
  ] },
  { version: '1.50.0', fecha: '2026-12-23', nombre: 'App de perfilado en los permisos', cambios: [
    { para: 'admin', txt: 'Permisos → Otros: "App de perfilado". Por defecto nadie la ve salvo el administrador (ni el acceso del menú ni la columna Perfilado de Usuarios); se habilita por persona desde Permisos.' }
  ] },
  { version: '1.49.0', fecha: '2026-12-23', nombre: 'App de perfilado con los usuarios del portal', cambios: [
    { para: 'sup', txt: 'Usuarios: columna nueva "Perfilado". La app de perfilado de aisladores ahora se usa con el mismo usuario y contraseña del portal; acá se habilita o se saca el acceso a cada uno, y las contraseñas se cambian como siempre con "Contraseña".' },
    { para: 'sup', txt: 'Quien tiene la app de perfilado habilitada ve el acceso "App de perfilado" en el menú.' }
  ] },
  { version: '1.48.0', fecha: '2026-12-23', nombre: 'Empresas privadas en la app de poda', cambios: [
    { para: 'sup', txt: 'Usuarios: rol nuevo "Empresa privada (solo consulta)". Se crea un usuario por empresa y se elige la empresa de la lista. Con ese usuario la empresa entra a la app de poda y ve solo sus vanos (estado, fecha y avance), sin poder cambiar nada.' }
  ] },
  { version: '1.47.0', fecha: '2026-12-22', nombre: 'Flujo de la información completo', cambios: [
    { para: 'admin', txt: 'Flujo de la información: se suman Ubicación de cuadrillas, Tablero de licencias y Clima, que llegan directo al portal sin pasar por Firebase. Inventario y pañol aclaran que hoy se trabaja sobre una copia.' }
  ] },
  { version: '1.46.3', fecha: '2026-12-22', nombre: 'Francos y tablero en proyectos aparte', cambios: [
    { para: 'admin', txt: 'Licencias y francos y el Tablero de licencias usan direcciones nuevas: sus scripts ya no viven dentro de las planillas. El link viejo del tablero sigue funcionando.' }
  ] },
  { version: '1.46.1', fecha: '2026-12-22', nombre: 'Rayos: distancia y tiempo a elección', cambios: [
    { para: 'admin', txt: 'Configuración → Opciones: se puede cambiar a cuántos kilómetros de una línea y de cuántos minutos para atrás se cuentan los rayos del mapa del clima. Vienen en 10 km y 15 minutos.' }
  ] },
  { version: '1.45.0', fecha: '2026-12-22', nombre: 'Rayos en vivo y mapa de calor', cambios: [
    { para: 'admin', txt: 'Clima sobre las líneas: los rayos que detecta el satélite GOES-19 aparecen en el mapa casi en el momento, con cuántos hubo cerca de cada línea y de cada cuadrilla en los últimos 15 minutos. Se prenden y se apagan con "Rayos"; en el celular arrancan apagados porque gastan datos.' },
    { para: 'admin', txt: 'Clima sobre las líneas: colores de mapa de calor, del azul al rojo, y pronóstico con más detalle.' }
  ] },
  { version: '1.44.0', fecha: '2026-12-22', nombre: 'Mapa del clima renovado', cambios: [
    { para: 'admin', txt: 'Clima sobre las líneas: diseño nuevo, con el mapa a todo el ancho y las líneas más gruesas y con borde. También se puede ver en pantalla completa.' }
  ] },
  { version: '1.43.1', fecha: '2026-12-22', nombre: 'Clima sobre las líneas', cambios: [
    { para: 'admin', txt: 'Sección nueva "Clima sobre las líneas": mapa animado de la provincia con el viento, las tormentas, la lluvia y la temperatura previstos para las próximas 48 horas, y las líneas arriba. Tocando una línea se ve su pronóstico.' },
    { para: 'admin', txt: 'Permiso nuevo en Configuración: "Clima sobre las líneas". Nadie lo tiene por defecto.' }
  ] },
  { version: '1.42.0', fecha: '2026-12-22', nombre: 'Cuadrillas en el Inicio', cambios: [
    { para: 'admin', txt: 'El Inicio muestra en qué línea está hoy cada cuadrilla, con el botón para actualizar. Lo ve quien tenga el permiso "Ubicación de cuadrillas".' }
  ] },
  { version: '1.41.2', fecha: '2026-12-22', nombre: 'Ubicación de cuadrillas', cambios: [
    { para: 'admin', txt: 'Sección nueva "Ubicación de cuadrillas": en qué línea está hoy cada cuadrilla, según las licencias a su nombre. El botón "Actualizar ubicación de cuadrillas" lee las novedades en el momento.' },
    { para: 'admin', txt: 'Permiso nuevo en Configuración: "Ubicación de cuadrillas". Nadie lo tiene por defecto.' }
  ] },
  { version: '1.40.1', fecha: '2026-12-22', nombre: 'Alerta de la sincronización de reclamos', cambios: [
    { para: 'admin', txt: 'Flujo de la información: también avisa si la sincronización de reclamos (planilla OT Cuadrillas) falla, se atrasa o se para. Ahora corre cada hora.' }
  ] },
  { version: '1.40.0', fecha: '2026-12-22', nombre: 'Flujo con detalle y alertas', cambios: [
    { para: 'admin', txt: 'Flujo de la información: tocando una planilla se ilumina su recorrido y se ve qué se lee, qué script la lleva, dónde queda, cuándo llegó el último dato y qué vuelve. También el link para abrirla.' },
    { para: 'admin', txt: 'Flujo de la información: avisa en rojo si un script falla o dejó de correr, y en ámbar si está atrasado o tuvo algunas fallas.' }
  ] },
  { version: '1.39.0', fecha: '2026-12-22', nombre: 'Flujo de la información', cambios: [
    { para: 'admin', txt: 'Configuración → Flujo de la información: dibujo en vivo de cada planilla, su script, Firebase y las pantallas del portal. Las líneas se mueven si el dato cambió en las últimas 24 horas y se iluminan cuando llega un cambio. Se puede ver en pantalla completa.' },
    { para: 'admin', txt: 'Permiso nuevo en Configuración: "Flujo de la información (en vivo)". Nadie lo tiene por defecto.' }
  ] },
  { version: '1.38.4', fecha: '2026-12-20', nombre: 'Clima sin recomendaciones', cambios: [
    { para: 'sup', txt: 'Inicio: el clima muestra solo el pronóstico de hoy y mañana. Se sacaron los avisos y recomendaciones para el trabajo.' }
  ] },
  { version: '1.38.3', fecha: '2026-12-20', nombre: 'Scripts en un proyecto aparte', cambios: [
    { para: 'admin', txt: 'Remitos y alta de usuarios usan la dirección nueva del proyecto "Portal · Scripts", que vive fuera de la planilla APP_Poda y solo atiende pedidos con sesión iniciada.' }
  ] },
  { version: '1.38.2', fecha: '2026-12-20', nombre: 'Tablero de licencias solo como link', cambios: [
    { para: 'sup', txt: 'Se saca la sección "Licencias y recierres" de adentro del portal. El tablero se sigue abriendo desde el menú: "Tablero de licencias ↗".' }
  ] },
  { version: '1.38.1', fecha: '2026-12-18', nombre: 'Fotos TcT más grandes', cambios: [
    { para: 'sup', txt: 'Trabajos TcT: al tocar una foto se ve ocupando toda la pantalla.' }
  ] },
  { version: '1.38.0', fecha: '2026-12-18', nombre: 'Trabajos con tensión (TcT)', cambios: [
    { para: 'sup', txt: 'Reclamos → Trabajos con tensión (TcT): lo que estaba en el Word "PARA TcT", por línea o E.T., con fotos, ubicación en Google Maps y filtros. Quien tenga el permiso puede cargar trabajos nuevos (con fotos, desde el celular) y marcarlos realizados.' },
    { para: 'admin', txt: 'Permisos nuevos en Reclamos: "Trabajos TcT (ver)" y "Cargar trabajos TcT" (uno por uno). Necesita las reglas v18.' }
  ] },
  { version: '1.37.2', fecha: '2026-12-17', nombre: 'Listado de recierres por línea', cambios: [
    { para: 'sup', txt: 'Licencias y recierres, vista Recierres: nueva casilla en el ranking para marcar líneas (por ejemplo, todos los tramos de un corredor) y un "Listado de recierres" con una fila por falla, las distancias de las dos puntas, el vano y la causa. Se puede copiar o bajar en CSV.' },
    { para: 'sup', txt: 'Los recierres sin vano se ubican con la distancia informada, y las dos puntas de una misma falla cuentan una sola vez, en el tramo que da la punta más cercana (requiere la versión nueva de Alertas.gs del tablero).' }
  ] },
  { version: '1.37.1', fecha: '2026-12-17', nombre: 'Correcciones en Licencias y recierres', cambios: [
    { para: 'sup', txt: 'Licencias y recierres: el titular escribe bien los nombres de las estaciones después del guion ("Ausonia – Las Playas") y la Metodología describe la escala de colores actual (de ámbar claro a rojo oscuro).' }
  ] },
  { version: '1.37.0', fecha: '2026-12-17', nombre: 'Un solo número por remito', cambios: [
    { para: 'sup', txt: 'Cada remito tiene un solo número, NNNN-AA y correlativo por año (el primero de 2027 es el 0001-27), aunque lleve varias herramientas. Ese número va en la columna "Nombre PDF" de los movimientos del inventario y es el nombre del PDF que se baja.' }
  ] },
  { version: '1.36.3', fecha: '2026-12-17', nombre: 'Arreglo de ingreso', cambios: [
    { para: 'admin', txt: 'El portal vuelve a Firebase 11.0.2: comparte la memoria del navegador con la app de poda, que usa esa versión, y con la 13.5.1 se quedaba en "Cargando tu usuario". Se actualizan las dos juntas más adelante.' }
  ] },
  { version: '1.36.2', fecha: '2026-12-17', nombre: 'Licencias y francos en el portal real', cambios: [
    { para: 'admin', txt: 'Licencias y francos se sincroniza con el portal real. En el portal de prueba la sección queda sin sincronizar.' }
  ] },
  { version: '1.36.1', fecha: '2026-12-17', nombre: 'Actualizar francos conectado', cambios: [
    { para: 'admin', txt: 'Licencias y francos: el botón "Actualizar" ya está conectado con el script de la planilla.' }
  ] },
  { version: '1.36.0', fecha: '2026-12-17', nombre: 'Licencias y francos: botón Actualizar', cambios: [
    { para: 'sup', txt: 'Licencias y francos: lo que se pinta en la planilla aparece en el portal al tocar "Actualizar" (ya no se actualiza solo). Lo que se carga en el portal pasa a la planilla en unos segundos.' },
    { para: 'admin', txt: 'Por ahora solo el administrador puede cargar licencias, francos, 63o y feriados: el permiso "Cargar…" queda bloqueado para los demás (reglas v17).' }
  ] },
  { version: '1.35.1', fecha: '2026-12-16', nombre: 'Consumo de Apps Script por tarea', cambios: [
    { para: 'admin', txt: 'Panel técnico: el consumo de Apps Script se ve por tarea (minutos, corridas, promedio y las que fallaron). Las lecturas de la base se ven en la consola de Firebase, con link directo.' }
  ] },
  { version: '1.35.0', fecha: '2026-12-16', nombre: 'Evolución del ΔT y consumos', cambios: [
    { para: 'sup', txt: 'Puntos calientes: en la ficha de cada línea o E.T., un gráfico con la evolución del ΔT de cada punto medido en más de una inspección, y cuáles empeoraron.' },
    { para: 'admin', txt: 'Panel técnico: consumo del plan gratis (lecturas, escrituras y borrados de la base de hoy y minutos de Apps Script), con aviso al pasar el 70 %.' },
    { para: 'admin', txt: 'El portal usa la versión 13.5.1 de Firebase (antes 11.0.2).' }
  ] },
  { version: '1.34.0', fecha: '2026-12-16', nombre: 'Ayuda, actualizado y calidad de datos', cambios: [
    { para: 'sup', txt: 'Cada pantalla tiene un botón "?" junto al título que explica qué muestra, qué significa cada número y de qué planilla sale.' },
    { para: 'sup', txt: 'Las pantallas que traen datos de planillas dicen de cuál y cuándo se actualizaron por última vez.' },
    { para: 'sup', txt: 'Nueva pantalla Configuración → Calidad de datos: vehículos sin fecha de ITV, herramientas sin ubicación, pértigas sin ensayo, líneas de reclamos que no se encuentran en el mapa y puntos calientes sin prioridad.' }
  ] },
  { version: '1.33.2', fecha: '2026-12-16', nombre: 'Informe más fácil de leer', cambios: [
    { para: 'sup', txt: 'PDF de licencias y francos: cuadrícula más marcada en todas las celdas y filas alternadas en un verde muy suave, para seguir cada agente de punta a punta.' }
  ] },
  { version: '1.33.1', fecha: '2026-12-16', nombre: 'Informe de licencias y francos', cambios: [
    { para: 'sup', txt: 'Licencias y francos: nuevo PDF con una hoja A4 por mes, la grilla con los colores de la planilla, feriados y fines de semana marcados, los totales de cada agente y del mes, y la leyenda. Se baja el mes que se está viendo o el año entero (una hoja por mes).' },
    { para: 'sup', txt: 'El Excel de la sección ahora sale ordenado: una fila por agente, una columna por día y los totales al final.' }
  ] },
  { version: '1.33.0', fecha: '2026-12-16', nombre: 'Licencias y francos del personal', cambios: [
    { para: 'sup', txt: 'Nueva sección "Licencias y francos": la planilla mensual del personal (licencia anual, franco compensatorio, permiso 63 "o", días de viaje y feriados), con los totales de cada agente y del mes.' },
    { para: 'sup', txt: 'Quien tiene permiso de carga marca los días tocando o arrastrando sobre la grilla, y los feriados tocando el número del día. Lo cargado pasa solo a la planilla de Google, y lo que se pinta en la planilla aparece en el portal.' },
    { para: 'admin', txt: 'Dos permisos nuevos en Usuarios → Permisos, grupo Personal: "Ver licencias, francos y 63o del personal" y "Cargar licencias, francos, 63o y feriados". Se habilitan uno por uno (quien carga también ve).' }
  ] },
  { version: '1.32.0', fecha: '2026-12-15', nombre: 'Licencias y recierres con diseño nuevo', cambios: [
    { para: 'sup', txt: 'Licencias y recierres cambia de estética: los filtros en una columna a la izquierda, un titular que resume el período elegido, los números clave en una franja y el ranking como tabla.' },
    { para: 'sup', txt: 'El mapa de calor pasa a una escala de ámbar a rojo (más licencias, más oscuro) y los gráficos usan los colores del portal: verde para F/S y ámbar para REE.' }
  ] },
  { version: '1.31.0', fecha: '2026-12-15', nombre: 'Licencias y recierres en el portal', cambios: [
    { para: 'sup', txt: 'Nueva sección "Licencias y recierres": el mapa de calor de licencias y recierres por línea, con la evolución, la grilla línea × mes y la comparación de períodos, ahora dentro del portal y con su mismo tema claro u oscuro.' },
    { para: 'sup', txt: 'El acceso al tablero anterior sigue en el menú ("Tablero de licencias ↗") y en la cabecera de la sección nueva.' }
  ] },
  { version: '1.30.1', fecha: '2026-12-15', nombre: 'Remitos en un solo lugar', cambios: [
    { para: 'sup', txt: 'Un solo "Remitos" en el menú: arriba se elige entre los emitidos desde el portal y los históricos de la planilla vieja.' }
  ] },
  { version: '1.30.0', fecha: '2026-12-14', nombre: 'Destinatarios y remito sin tipo', cambios: [
    { para: 'sup', txt: 'Remitos: nueva base de Destinatarios (Herramientas y pañol → Destinatarios), cargada desde la planilla de remitos. Desde ahora los datos de cada persona, sector, taller o laboratorio se mantienen en el portal.' },
    { para: 'sup', txt: 'Emitir remito: ya no se elige un tipo. Se elige el destinatario y sus datos se completan solos; si es un taller o el laboratorio, las herramientas quedan "En reparación" o "En laboratorio".' },
    { para: 'sup', txt: 'Cada tabla se puede bajar en Excel o en PDF.' },
    { para: 'todos', txt: 'Si tenés abierta una versión vieja del portal, aparece un aviso para actualizar (Ctrl + F5).' },
    { para: 'admin', txt: 'Mensaje para todos: el administrador lo escribe en el Inicio y lo ven todos los usuarios.' }
  ] },
  { version: '1.29.0', fecha: '2026-12-14', nombre: 'Diseño en todas las pantallas', cambios: [
    { para: 'sup', txt: 'Todas las tarjetas de números (inventario, pértigas, pañol, remitos, vehículos, puntos calientes) tienen el estilo nuevo; las que filtran se pintan al elegirlas.' },
    { para: 'sup', txt: 'Usuarios, Opciones y Colores con cabecera nueva; Usuarios suma tarjetas con cuántos supervisores, operarios e inspectores hay.' },
    { para: 'admin', txt: 'App Check activado en modo medición: cada pedido a la base lleva un comprobante de que sale del portal. Todavía no se exige.' }
  ] },
  { version: '1.28.1', fecha: '2026-12-14', nombre: 'Informe de herramientas a cargo', cambios: [
    { para: 'sup', txt: 'En "A cargo de…", al entrar a una persona aparece el botón "Generar informe (PDF)" con todas las herramientas que tiene, desde cuándo y lugar para las firmas.' },
    { para: 'sup', txt: 'Porcentaje de avance de poda: se puede ordenar por mayor avance primero.' },
    { para: 'sup', txt: 'Tarjetas con los números principales en Órdenes de trabajo, Poda peligrosa, Avance de poda y A cargo de.' },
    { para: 'todos', txt: 'El saludo del inicio usa tu nombre.' }
  ] },
  { version: '1.28.0', fecha: '2026-12-14', nombre: 'Menú del celular', cambios: [
    { para: 'sup', txt: 'En el celular, el menú se abre con el botón ☰ de arriba y se desliza desde el costado; la barra muestra dónde estás, el buscador y la campanita.' },
    { para: 'sup', txt: 'Cada pantalla muestra arriba del título el grupo del menú al que pertenece.' }
  ] },
  { version: '1.27.0', fecha: '2026-12-14', nombre: 'Nuevo diseño', cambios: [
    { para: 'todos', txt: 'Nuevo diseño del portal: colores, tipografía y modo oscuro renovados.' },
    { para: 'sup', txt: 'Menú lateral nuevo: secciones Operación, Recursos y Sistema, con íconos, buscador y tu usuario abajo.' },
    { para: 'sup', txt: 'Inicio rediseñado: portada con el clima integrado, accesos grandes y tus recordatorios de hoy al costado.' }
  ] },
  { version: '1.26.0', fecha: '2026-12-14', nombre: 'Excel, buscador y registro', cambios: [
    { para: 'sup', txt: 'Todas las tablas del panel tienen un botón "Excel" para bajarlas como planilla (con filtros y fechas de verdad).' },
    { para: 'sup', txt: 'Buscador arriba del menú: encuentra líneas, OT, vehículos, herramientas, pañol y remitos.' },
    { para: 'sup', txt: 'Recordatorios para otros: al crear uno podés elegir a qué usuarios mandárselo (le aparece "De: tu nombre").' },
    { para: 'todos', txt: 'Si un supervisor te manda un recordatorio, aparece en tu lista con su nombre.' },
    { para: 'admin', txt: 'Registro de actividad (Configuración): quién emitió o cerró OT, remitos, usuarios, permisos y configuración. Se puede habilitar a un supervisor.' }
  ] },
  { version: '1.25.1', fecha: '2026-12-14', nombre: 'Historial de vehículos en columnas', cambios: [
    { para: 'sup', txt: 'En la ficha de cada vehículo, el historial de reparaciones se ve en columnas como en la planilla: N°, turno, fuera de servicio, entregado, motivo, taller, remito y días. Lo que sigue en el taller se marca en ámbar.' }
  ] },
  { version: '1.25.0', fecha: '2026-12-14', nombre: 'Pantalla de inicio', cambios: [
    { para: 'sup', txt: 'Al entrar aparece la pantalla de Inicio: saludo, el clima de hoy y mañana con avisos para trabajo en línea (tormenta, viento, calor) y accesos grandes a lo que más se usa.' }
  ] },
  { version: '1.24.2', fecha: '2026-12-14', nombre: 'Menú Privados', cambios: [
    { para: 'sup', txt: 'Nuevo grupo Privados en el menú: el Porcentaje de avance de poda pasó ahí (antes estaba en Reclamos > Poda peligrosa).' }
  ] },
  { version: '1.24.1', fecha: '2026-12-14', nombre: 'Control de tipos', cambios: [
    { para: 'sup', txt: 'Al editar el nombre o el link de una planilla del menú ya no se pierde a qué supervisores estaba oculta.' },
    { para: 'admin', txt: 'GitHub revisa en cada cambio que el código use bien los datos (OT, remitos, usuarios…) con TypeScript.' }
  ] },
  { version: '1.24.0', fecha: '2026-12-14', nombre: 'Novedades', cambios: [
    { para: 'todos', txt: 'Nueva pantalla de Novedades: lo que trae cada versión del portal. Se abre tocando el número de versión.' },
    { para: 'todos', txt: 'Después de una actualización aparece un aviso con lo nuevo, una sola vez.' }
  ] },
  { version: '1.23.0', fecha: '2026-12-14', nombre: 'Panel técnico', cambios: [
    { para: 'admin', txt: 'Panel técnico: con qué versión y navegador entra cada usuario, estado de las sincronizaciones del Apps Script y de la copia de seguridad.' }
  ] },
  { version: '1.22.0', fecha: '2026-12-13', nombre: 'Registro de errores', cambios: [
    { para: 'todos', txt: 'Si algo falla en el portal, queda anotado solo para poder arreglarlo.' },
    { para: 'admin', txt: 'Pantalla Errores registrados: qué falló, a quién, en qué pantalla y con qué versión.' }
  ] },
  { version: '1.21.0', fecha: '2026-12-11', nombre: 'Alta de usuarios', cambios: [
    { para: 'admin', txt: 'Los usuarios nuevos se crean desde el portal a través del Apps Script (el registro libre quedó cerrado).' },
    { para: 'sup', txt: 'Remitos históricos pasa a ser un permiso que se habilita por usuario.' }
  ] },
  { version: '1.20.0', fecha: '2026-12-11', nombre: 'Orden interno', cambios: [
    { para: 'admin', txt: 'El código quedó dividido en una pantalla por archivo. Para el usuario no cambia nada.' }
  ] },
  { version: '1.19.1', fecha: '2026-12-11', nombre: 'Pruebas de pantalla', cambios: [
    { para: 'sup', txt: 'OT emitidas ya no se sale de la pantalla en el celular.' },
    { para: 'admin', txt: 'GitHub recorre el portal solo en cada cambio (pruebas de pantalla).' }
  ] },
  { version: '1.19.0', fecha: '2026-12-11', nombre: 'Datos de demostración', cambios: [
    { para: 'admin', txt: 'En el portal de prueba, botón para cargar o vaciar datos ficticios.' }
  ] },
  { version: '1.18.0', fecha: '2026-12-11', nombre: 'Portal de prueba', cambios: [
    { para: 'admin', txt: 'Segundo portal con su propia base para probar antes de publicar (franja naranja arriba).' }
  ] },
  { version: '1.17.3', fecha: '2026-12-10', nombre: 'Ajustes del modo oscuro', cambios: [
    { para: 'sup', txt: 'Las filas de alerta se leen bien en modo oscuro.' },
    { para: 'sup', txt: 'Se quitó por ahora el envío del remito firmado a SharePoint.' }
  ] },
  { version: '1.17.2', fecha: '2026-12-10', nombre: 'Vencimiento de la ITV', cambios: [
    { para: 'sup', txt: 'La ITV de cada vehículo se toma de su propia hoja.' }
  ] },
  { version: '1.17.1', fecha: '2026-12-10', nombre: 'Burbujas de estado', cambios: [
    { para: 'todos', txt: 'Las burbujas de estado tienen reborde y se distinguen mejor.' }
  ] },
  { version: '1.17.0', fecha: '2026-12-10', nombre: 'Modo oscuro', cambios: [
    { para: 'todos', txt: 'Modo oscuro, con el botón de sol y luna.' },
    { para: 'sup', txt: 'Las tablas tienen filas alternadas para leerlas mejor.' }
  ] },
  { version: '1.16.0', fecha: '2026-12-10', nombre: 'Remitos desde el portal', cambios: [
    { para: 'sup', txt: 'Emitir remitos de herramientas y pañol desde el portal, con su PDF.' }
  ] },
  { version: '1.15.1', fecha: '2026-12-10', nombre: 'Pantallas de grupo', cambios: [
    { para: 'sup', txt: 'Al tocar un grupo del menú se abre una pantalla con todas sus opciones.' }
  ] },
  { version: '1.15.0', fecha: '2026-12-10', nombre: 'Herramientas y pañol', cambios: [
    { para: 'sup', txt: 'Inventario de herramientas, a cargo de quién están, pértigas, pañol y remitos históricos.' }
  ] },
  { version: '1.14.0', fecha: '2026-12-09', nombre: 'Recordatorios', cambios: [
    { para: 'todos', txt: 'Recordatorios personales con la campanita.' }
  ] },
  { version: '1.10.1', fecha: '2026-12-04', nombre: 'Mantenimiento General CBA', cambios: [
    { para: 'todos', txt: 'Nuevo nombre del portal.' }
  ] }
];

const VE = { todos: ['todos'], sup: ['todos', 'sup'], admin: ['todos', 'sup', 'admin'] };

// Quién lee: 'admin', 'sup' o 'todos' (cuadrilla)
export const tipoLector = ({ dueno, sup }) => dueno ? 'admin' : sup ? 'sup' : 'todos';

// Las versiones con solo los cambios que le interesan a ese lector (sin versiones vacías)
export function novedadesPara(tipo, lista = NOVEDADES) {
  const ve = VE[tipo] || VE.todos;
  return lista.map(v => ({ ...v, cambios: v.cambios.filter(c => ve.includes(c.para)) })).filter(v => v.cambios.length);
}

// Las que todavía no vio: más nuevas que la última versión vista
export function novedadesNuevas(vistaHasta, tipo, lista = NOVEDADES) {
  if (!vistaHasta) return [];
  return novedadesPara(tipo, lista).filter(v => compararVersion(v.version, vistaHasta) > 0);
}
