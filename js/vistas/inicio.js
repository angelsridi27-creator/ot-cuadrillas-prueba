// Inicio del supervisor: bienvenida con imagen, el clima para el trabajo en línea y accesos grandes.
import { esc, puede, S } from '../nucleo.js';
import { resumenClima, saludoDeHora } from '../logica.js';
import { panelMain } from './gestion.js';

// Dónde se toma el clima (Córdoba capital) y cada cuánto se vuelve a pedir
const CLIMA = { lat: -31.42, lon: -64.19, lugar: 'Córdoba', cadaMin: 30 };
const URL_CLIMA = `https://api.open-meteo.com/v1/forecast?latitude=${CLIMA.lat}&longitude=${CLIMA.lon}`
  + '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max'
  + '&timezone=America%2FArgentina%2FCordoba&forecast_days=2';
const CLAVE_CLIMA = 'climaInicio';

// Accesos en orden de prioridad; se muestran los primeros 6 que el usuario tiene habilitados
const ACCESOS = [
  ['emitir', 'emitir', 'Emitir OT', 'M12 5v14M5 12h14'],
  ['ots', 'ots', 'OT emitidas', 'M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01'],
  ['mapa', 'mapa', 'Mapa de reclamos', 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3zM9 3v15M15 6v15'],
  ['remito', 'remitos', 'Emitir remito', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5'],
  ['termo', 'termo', 'Puntos calientes', 'M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 1 1 4 0z'],
  ['vehiculos', 'vehiculos', 'Vehículos', 'M3 13l2-6h11l3 6v5h-2M3 13v5h2M3 13h16M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0'],
  ['inv', 'inventario', 'Herramientas', 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z'],
  ['avance', 'avance', 'Avance de poda', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
  ['recordatorios', null, 'Recordatorios', 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0']
];

const svg = d => `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const FECHA_LARGA = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const DIA_CORTO = new Intl.DateTimeFormat('es-AR', { weekday: 'long' });

function supInicio() {
  const nombre = ((S.perfil && S.perfil.nombre) || '').split(/\s+/)[0];
  const accesos = ACCESOS.filter(([, p]) => !p || puede(p)).slice(0, 6);
  panelMain(`
    <section class="inicio-hero">
      <img class="inicio-fondo" src="img/inicio.svg" alt="">
      <div class="inicio-hero-txt">
        <img class="inicio-logo" src="icons/logo-epec.png" alt="EPEC">
        <h1>${saludoDeHora()}${nombre ? ', ' + esc(nombre) : ''}</h1>
        <p>${esc(mayuscula(FECHA_LARGA.format(new Date())))}</p>
      </div>
    </section>
    <section class="inicio-clima tarjeta" id="inicio-clima" aria-live="polite">${climaHtml(leerClimaGuardado())}</section>
    <h2 class="inicio-sub">¿Qué querés hacer?</h2>
    <nav class="inicio-accesos" aria-label="Accesos rápidos">
      ${accesos.map(([k, , t, d]) => `<a class="inicio-acceso" href="#/sup/${k}">${svg(d)}<span>${t}</span></a>`).join('')}
    </nav>`);
  actualizarClima();
}

/** @returns {{guardado: number, datos: any} | null} */
function leerClimaGuardado() {
  try { return JSON.parse(localStorage.getItem(CLAVE_CLIMA) || 'null'); } catch (_) { return null; }
}

async function actualizarClima() {
  const g = leerClimaGuardado();
  if (g && Date.now() - g.guardado < CLIMA.cadaMin * 60000) return;
  try {
    const r = await fetch(URL_CLIMA, { cache: 'no-store' });
    if (!r.ok) throw new Error('clima ' + r.status);
    const nuevo = { guardado: Date.now(), datos: await r.json() };
    try { localStorage.setItem(CLAVE_CLIMA, JSON.stringify(nuevo)); } catch (_) { /* sin almacenamiento */ }
    const caja = document.getElementById('inicio-clima');
    if (caja) caja.innerHTML = climaHtml(nuevo);
  } catch (_) {
    const caja = document.getElementById('inicio-clima');
    if (caja && !g) caja.innerHTML = '<p class="gris">No se pudo cargar el clima (sin conexión).</p>';
  }
}

/** @param {{guardado: number, datos: any} | null} g */
function climaHtml(g) {
  const c = g && resumenClima(g.datos);
  if (!c) return '<p class="gris">Cargando el clima…</p>';
  const [hoy, man] = c.dias;
  const hace = Math.round((Date.now() - g.guardado) / 60000);
  const viejo = hace > 120 ? `<span class="chico gris"> · datos de hace ${hace >= 1440 ? Math.round(hace / 1440) + ' d' : Math.round(hace / 60) + ' h'}</span>` : '';
  const avisos = d => d.avisos.map(a => `<li class="clima-aviso clima-${a.nivel}">${esc(a.texto)}</li>`).join('');
  const dia = (d, titulo) => `<div class="clima-dia">
      <strong>${titulo}</strong><span>${esc(d.texto)}</span>
      <span class="mono">${Math.round(d.min)}° / ${Math.round(d.max)}°</span>
      <span class="chico gris">Viento ${Math.round(d.viento)} km/h · ráfagas ${Math.round(d.rafaga)} · lluvia ${d.lluvia}%</span>
      ${d.avisos.length ? `<ul class="clima-avisos">${avisos(d)}</ul>` : '<span class="chico verde">Sin alertas para trabajo en línea</span>'}
    </div>`;
  return `<div class="clima-cab"><div><span class="clima-temp">${Math.round(c.ahora.temp)}°</span>
      <span>${esc(c.ahora.texto)} · ${CLIMA.lugar}${viejo}</span></div></div>
    <div class="clima-dias">${dia(hoy, 'Hoy')}${man ? dia(man, 'Mañana · ' + DIA_CORTO.format(new Date(man.fecha + 'T12:00'))) : ''}</div>
    <p class="chico gris clima-fuente">Pronóstico de Open-Meteo</p>`;
}

export { supInicio };
