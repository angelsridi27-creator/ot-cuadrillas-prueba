// Ayuda breve de cada pantalla (desde 1.34.0): un botón "?" junto al título que explica qué muestra,
// qué significa cada número y de dónde salen los datos.
import { esc } from '../nucleo.js';

/** sección → { de: de dónde salen los datos, items: [qué significa cada cosa] } */
export const AYUDA = {
  inicio: { de: 'Resume lo tuyo: recordatorios vencidos o de hoy, la última novedad del portal y el clima de Córdoba (Open-Meteo).',
    items: ['Los accesos llevan a las pantallas que más se usan; solo aparecen las que tenés habilitadas.'] },
  ots: { de: 'Las OT que se emitieron desde el portal y lo que las cuadrillas tacharon en el celular.',
    items: ['OT abiertas: las que todavía no se cerraron.', 'Avance de las abiertas: reclamos hechos (o tachados por privados) sobre el total de reclamos de las OT abiertas.',
      'En proceso: reclamos empezados y no terminados (por ejemplo, poda sin grúa alta).', 'Prioritarios pendientes: reclamos marcados como prioritarios que todavía no se hicieron.',
      'OT cerradas: las que ya se cerraron; se pueden volver a abrir.'] },
  emitir: { de: 'Los reclamos pendientes que llegan de la planilla RelevamientoCBA.',
    items: ['Se eligen la línea y los reclamos; la OT sale con su número y queda en "OT emitidas".'] },
  privada: { de: 'Reclamos de poda de las OT que pueden coincidir con un vano que ya certificó una empresa privada (APP_Poda).',
    items: ['La poda que hacen los privados se tacha en negro en la OT.'] },
  mapa: { de: 'Reclamos de poda (RelevamientoCBA y APP_Poda) y puntos calientes (RAT - Termografía) sobre el mapa de líneas y E.T.',
    items: ['Cada tipo de reclamo es una capa que se prende o apaga arriba.', 'El color es la severidad: alta (rojo), media (naranja) o baja (amarillo).',
      '"En el punto exacto": reclamos con ubicación de su piquete; el resto se dibuja en el medio de la línea.'] },
  peligrosa: { de: 'Los vanos que los inspectores marcaron como poda peligrosa en la app de poda (APP_Poda).',
    items: ['Vanos en total: vanos con poda peligrosa pendiente.', 'Cada tarjeta de color es un nivel de peligro (cerca, muy cerca, en altura).'] },
  termo: { de: 'Puntos calientes pendientes de la planilla RAT - Termografía.',
    items: ['Cada tarjeta es una prioridad y filtra la lista al tocarla.', 'ΔT: diferencia de temperatura con un punto normal; cuanto más alto, más urgente.',
      'Antigüedad: días desde la inspección en que se encontró.'] },
  perfilado: { de: 'Resultados de la app de perfilado de aisladores: el último perfilado de cada piquete, por línea. Los envía la planilla App_Perfilado_v3 cada 10 minutos.',
    items: ['Tocá una línea y elegí un piquete: se ven sus cadenas dibujadas con cada lectura y, debajo, las curvas.', 'Cuanto más oscuro el aislador, más alta la lectura (en modo oscuro, más claro). La escala es la misma para toda la línea.', 'Arriba de las curvas se elige qué fases se ven: tocá una para ver solo esa, otra para sumarla, o "Todas".', 'El informe PDF trae una hoja por piquete, con el valor de cada plato, un gráfico por fase, observaciones y lugar para las firmas. Se puede bajar de toda la línea o de un piquete.', 'En rojo, las lecturas en 0. Con línea punteada, los aisladores sin lectura.', 'Las lecturas del perfilador no tienen unidad.',
      'Aislador 1 es el más cercano al conductor. En las curvas, la cara externa va en línea llena y la interna, punteada.'] },
  maquetas: { de: 'El modelo se arma aparte con las fotos del dron y se carga acá. Las fotos quedan en la base del portal: las ve solo quien tiene el permiso.',
    items: ['Puntos: desde dónde sacó fotos el dron; el número es cuántas hay. En los rojos hay algo para revisar.', '"Ver desde acá" pone la maqueta casi en el mismo encuadre que la foto.',
      'En la térmica, lo más claro es lo más caliente de esa foto; no indica grados.', 'Las medidas son aproximadas: no sirven para distancias de seguridad ni para obra.'] },
  ubicacion: { de: 'Las novedades de EPEC de hoy: la línea sale de la licencia y la cuadrilla, del apellido que figura en el texto.',
    items: ['Tocá el botón para leer las novedades en el momento.', 'Trabajando: la licencia de hoy sigue abierta. Terminó: ya se canceló.', 'Los trabajos sin licencia, o con una licencia que no nombra a nadie, no aparecen.'] },
  flujo: { de: 'La fecha del último cambio de cada dato en la base, en vivo. No lee las planillas. Lo de línea punteada va directo al portal y no tiene fecha guardada.',
    items: ['Puntos verdes: el dato que vino de la planilla cambió en las últimas 24 horas.', 'Puntos ámbar: en las últimas 24 horas se cargó algo en el portal o en la app de poda que vuelve a la planilla.',
      'Línea apagada: no hubo cambios en 24 horas. No es una falla: los scripts solo escriben cuando la planilla cambió.', 'Tocando una planilla se ve su recorrido completo; tocando una pantalla de la derecha se abre esa sección.',
      'El punto de cada script: verde funciona bien, ámbar está atrasado o tuvo algunas fallas, rojo falla o no corre, gris no hay información. Se revisa cada una hora.'] },
  tct: { de: 'Se cargan en el portal (antes, el Word "PARA TcT"). No vienen de ninguna planilla.',
    items: ['Pendientes: trabajos sin hacer, agrupados por línea o E.T.; tocá una línea para ver sus fotos.',
      'Nidos, Poda y Otros: cuántos pendientes hay de cada tipo.', 'Realizados: los que se marcaron como hechos (quedan con la fecha y quién los marcó).',
      'Cargar y marcar realizado necesita el permiso "Cargar trabajos TcT", que se habilita uno por uno.'] },
  avance: { de: 'La certificación de poda de las empresas privadas (APP_Poda).',
    items: ['Avance total: vanos certificados sobre el total de vanos a podar.', 'Líneas completas: líneas con el 100 % certificado.',
      'En curso: con algo certificado pero sin terminar. Sin empezar: 0 %.'] },
  vehiculos: { de: 'La planilla LISTADO DE VEHÍCULO RAT NUEVO y la hoja de cada vehículo.',
    items: ['Cada tarjeta filtra por estado (operativo, en taller, fuera de servicio…) o por la ITV.',
      'La ITV sale de la fecha de vencimiento de la hoja de cada vehículo; sin fecha cargada, figura como "no apto".',
      'En la ficha: historial de reparaciones y días fuera de servicio.'] },
  inv: { de: 'La planilla Inventario Htas (herramientas y pértigas).',
    items: ['Cada tarjeta es un estado y filtra la lista: operativas, a reparar, en reparación, en laboratorio, de baja.',
      '"Dónde está" es la ubicación que tiene en la planilla; cambia sola al emitir un remito.', 'Las bajas no se cuentan salvo que marques "Mostrar bajas".'] },
  cargo: { de: 'La planilla Inventario Htas, agrupada por ubicación.',
    items: ['Herramientas activas: todas menos las bajas.', 'Entrando a una persona o lugar se ve qué tiene y se baja el informe en PDF para firmar.'] },
  afuera: { de: 'La planilla Inventario Htas.',
    items: ['Herramientas que no están en un depósito de RAT o que esperan reparación, ordenadas por días desde el último movimiento.'] },
  pertigas: { de: 'La planilla Inventario Htas (pértigas) y los ensayos del laboratorio de la UNC.',
    items: ['El ensayo vence al año. "Vence en 30 días" avisa con tiempo para mandarlas al laboratorio.', 'Sin ensayo: pértigas sin fecha de ensayo cargada.'] },
  panol: { de: 'La planilla Gestión de Stock - Pañol.',
    items: ['Artículos: cantidad de insumos y herrajes distintos.', 'Bajo el mínimo: los que tienen menos stock que el mínimo cargado en la planilla.'] },
  remito: { de: 'Herramientas de Inventario Htas, insumos del pañol y la base de Destinatarios.',
    items: ['El remito no lleva tipo: se entiende por el destinatario.', 'Si va a un taller o al laboratorio, las herramientas quedan "En reparación" o "En laboratorio".',
      'Queda sin firmar hasta que se marca como firmado; el papel firmado se guarda como siempre.'] },
  remitosp: { de: 'Los remitos emitidos desde el portal. Arriba se puede pasar a los históricos de la planilla vieja.',
    items: ['Sin firmar: emitidos que todavía no se marcaron como firmados.', 'Anulados: quedan registrados pero no cuentan.'] },
  remitos: { de: 'Los remitos de la planilla vieja "Remito Tipo Materiales" (solo consulta).', items: ['Se buscan por persona, destino, artículo o código.'] },
  destinatarios: { de: 'Base propia del portal, cargada una vez desde la planilla de remitos.',
    items: ['La clase (persona, depósito, taller, laboratorio) no sale en el remito: solo define el estado de las herramientas.',
      'Dar de baja no borra: deja de aparecer al emitir.'] },
  recordatorios: { de: 'Tus recordatorios y los que te mandan otros usuarios.', items: ['El globito rojo cuenta los vencidos y los de hoy.'] },
  calendario: { de: 'Los mismos recordatorios de la pantalla Recordatorios, ordenados por mes.',
    items: ['Tocá un día para ver lo que tiene y agregar uno nuevo.', 'Rojo: vencido. Naranja: hoy. Verde: próximo. Tachado: hecho.', 'Al marcar como hecho uno que se repite, pasa solo a su próxima fecha.'] },
  registro: { de: 'Lo que hace cada usuario en el portal: OT, remitos, permisos, cargas.', items: ['Sirve para saber quién hizo qué y cuándo.'] },
  calidad: { de: 'Revisa las planillas que llegan al portal: vehículos, inventario, pértigas, reclamos de poda y termografía.',
    items: ['Cada bloque dice qué falta, en qué planilla se corrige y la lista de casos.', 'Al corregir la planilla, el dato se arregla solo en la próxima sincronización.'] },
  usuarios: { de: 'Quién entra al portal y a la app de cuadrillas.',
    items: ['Los permisos se habilitan por persona; algunos (como remitos o datos del personal) se habilitan uno por uno.'] }
};

/** Agrega el botón "?" al título de la pantalla, si esa sección tiene ayuda. */
export function ponerAyuda(cont, seccion) {
  const a = AYUDA[seccion];
  const h1 = cont.querySelector('.panel-cab h1');
  if (!a || !h1 || h1.querySelector('.btn-ayuda')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-ayuda';
  b.setAttribute('aria-label', 'Qué muestra esta pantalla');
  b.setAttribute('aria-expanded', 'false');
  b.textContent = '?';
  h1.appendChild(b);
  b.addEventListener('click', () => {
    const cab = h1.closest('.panel-cab');
    const abierta = cab && cab.nextElementSibling && cab.nextElementSibling.classList.contains('ayuda-pantalla');
    if (abierta) { cab.nextElementSibling.remove(); b.setAttribute('aria-expanded', 'false'); return; }
    const caja = document.createElement('div');
    caja.className = 'ayuda-pantalla';
    caja.setAttribute('role', 'note');
    caja.innerHTML = `<p><b>De dónde sale:</b> ${esc(a.de)}</p>${a.items.length ? `<ul>${a.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <button type="button" class="enlace" data-cerrar-ayuda>Cerrar</button>`;
    caja.querySelector('[data-cerrar-ayuda]').addEventListener('click', () => { caja.remove(); b.setAttribute('aria-expanded', 'false'); });
    (cab || h1).insertAdjacentElement('afterend', caja);
    b.setAttribute('aria-expanded', 'true');
  });
}
