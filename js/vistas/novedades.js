// Novedades: lo que trae cada versión del portal, y el aviso después de una actualización.
import { VERSION_APP } from '../config.js';
import { novedadesPara, novedadesNuevas, tipoLector } from '../novedades.js';
import { esc, esSup, esDueno, render, icono, temaActual, contenidoBotonTema } from '../nucleo.js';
import { panelMain } from './gestion.js';

const CLAVE = 'novedadesVistas';
const leerVista = () => { try { return localStorage.getItem(CLAVE); } catch (_) { return null; } };
function marcarVistas() {
  try { localStorage.setItem(CLAVE, VERSION_APP); } catch (_) { /* sin almacenamiento */ }
  const a = document.querySelector('.aviso-novedades'); if (a) a.remove();
  document.querySelectorAll('.punto-nuevo').forEach(p => p.remove());
}
const lector = () => tipoLector({ dueno: esDueno(), sup: esSup() });
const hayNuevas = () => novedadesNuevas(leerVista(), lector()).length > 0;

const fechaCorta = iso => { const [a, m, d] = String(iso).split('-'); return d ? `${d}/${m}/${a}` : iso; };

function listaHtml() {
  const vistaHasta = leerVista();
  return novedadesPara(lector()).map(v => {
    const nueva = vistaHasta && novedadesNuevas(vistaHasta, lector(), [v]).length;
    return `<article class="tarjeta novedad${nueva ? ' novedad-nueva' : ''}">
      <div class="fila-esp"><strong>${esc(v.nombre)}</strong><span class="mono gris chico">v${esc(v.version)} · ${fechaCorta(v.fecha)}</span></div>
      ${v.version === VERSION_APP ? '<span class="chico verde">Versión actual</span>' : ''}${nueva && v.version !== VERSION_APP ? '<span class="chico verde">Nueva para vos</span>' : ''}
      <ul>${v.cambios.map(c => `<li>${esc(c.txt)}</li>`).join('')}</ul>
    </article>`;
  }).join('');
}

// Dentro del panel del supervisor
function supNovedades() {
  panelMain(`<div class="panel-cab"><div><h1>Novedades</h1>
      <p class="gris">Lo que trae cada versión del portal. Estás usando la <b>v${esc(VERSION_APP)}</b>.</p></div></div>
    <div class="lista-novedades">${listaHtml()}</div>`);
  marcarVistas();
}

// Pantalla suelta para las cuadrillas
function vistaNovedades() {
  render(`<div class="pantalla">
    <header class="barra">
      <a class="btn-icono" href="#/" aria-label="Volver">${icono.volver}</a>
      <div class="barra-titulo"><span class="barra-sub">Versión ${esc(VERSION_APP)}</span><strong>Novedades</strong></div>
      <button class="btn-icono" data-accion="tema" aria-label="${temaActual() === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}">${contenidoBotonTema(true)}</button>
    </header>
    <main class="scroll contenido lista-novedades">${listaHtml()}</main>
  </div>`);
  marcarVistas();
}

// Enlace con el número de versión (punto verde si hay algo sin ver)
const enlaceVersion = destino => `<a class="enlace-version" href="${destino}">v${esc(VERSION_APP)} · Novedades${hayNuevas() ? '<span class="punto-nuevo" aria-label="hay novedades"></span>' : ''}</a>`;

// Al iniciar sesión: la primera vez solo anota la versión; después de una actualización avisa una vez
function avisarNovedades(irA) {
  if (!leerVista()) { marcarVistas(); return; }
  const nuevas = novedadesNuevas(leerVista(), lector());
  if (!nuevas.length) { if (leerVista() !== VERSION_APP) marcarVistas(); return; }
  if (document.querySelector('.aviso-novedades')) return;
  const n = nuevas.reduce((t, v) => t + v.cambios.length, 0);
  const el = document.createElement('div');
  el.className = 'aviso aviso-verde aviso-novedades';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div><strong>Portal actualizado a la v${esc(VERSION_APP)}</strong><span>${esc(nuevas[0].cambios[0].txt)}${n > 1 ? ` (y ${n - 1} cambio${n > 2 ? 's' : ''} más)` : ''}</span></div>
    <button class="btn btn-chico" data-nov="ver">Ver</button><button class="btn-icono" data-nov="cerrar" aria-label="Cerrar">✕</button>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-nov]'); if (!b) return;
    // "Ver" abre la pantalla (que las marca como vistas después de resaltar lo nuevo); la cruz solo las marca
    if (b.dataset.nov === 'ver') { el.remove(); location.hash = irA; } else marcarVistas();
  });
  document.body.appendChild(el);
}

export { supNovedades, vistaNovedades, enlaceVersion, avisarNovedades };
