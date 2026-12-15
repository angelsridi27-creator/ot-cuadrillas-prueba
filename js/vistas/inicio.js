// Inicio del supervisor (diseño A): portada con el saludo y el clima para el trabajo en línea,
// accesos grandes a lo que más se usa y, al costado, los recordatorios de hoy y la última novedad.
import { esc, puede, esDueno, esSup, S } from '../nucleo.js';
import { resumenClima, saludoDeHora, estadoRecordatorio, textoFechaRecordatorio, ordenarRecordatorios } from '../logica.js';
import { VERSION_APP } from '../config.js';
import { novedadesPara, tipoLector } from '../novedades.js';
import { panelMain } from './gestion.js';
import { mensajeHtml, iniciarMensaje } from './mensaje.js';

// Dónde se toma el clima (Córdoba capital) y cada cuánto se vuelve a pedir
const CLIMA = { lat: -31.42, lon: -64.19, lugar: 'Córdoba', cadaMin: 30 };
const URL_CLIMA = `https://api.open-meteo.com/v1/forecast?latitude=${CLIMA.lat}&longitude=${CLIMA.lon}`
  + '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max'
  + '&timezone=America%2FArgentina%2FCordoba&forecast_days=2';
const CLAVE_CLIMA = 'climaInicio';

// Accesos en orden de prioridad; se muestran los primeros 6 que el usuario tiene habilitados
const ACCESOS = [
  ['emitir', 'emitir', 'Emitir OT', 'Desde los reclamos pendientes', 'M12 5v14M5 12h14'],
  ['ots', 'ots', 'OT emitidas', 'Avance y lo que tacharon', 'M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01'],
  ['mapa', 'mapa', 'Mapa de reclamos', 'Poda y puntos calientes', 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15'],
  ['remito', 'remitos', 'Emitir remito', 'Herramientas y pañol', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5'],
  ['termo', 'termo', 'Puntos calientes', 'Termografía por prioridad', 'M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 1 1 4 0z'],
  ['vehiculos', 'vehiculos', 'Vehículos', 'ITV y reparaciones', 'M3 13l2-6h11l3 6v5H3zM7.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4M16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4'],
  ['inv', 'inventario', 'Herramientas', 'Inventario y a cargo de', 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z'],
  ['avance', 'avance', 'Avance de poda', 'Certificación de los privados', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
  ['recordatorios', null, 'Recordatorios', 'Tuyos y los que te mandan', 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0']
];

const svg = (d, t = 20) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const FECHA_LARGA = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const DIA_CORTO = new Intl.DateTimeFormat('es-AR', { weekday: 'long' });

function supInicio() {
  const nombre = ((S.perfil && S.perfil.nombre) || '').split(/\s+/)[0];
  const accesos = ACCESOS.filter(([, p]) => !p || puede(p)).slice(0, 6);
  const nov = novedadesPara(tipoLector({ dueno: esDueno(), sup: esSup() }))[0];
  panelMain(`
    <div class="ini-top"><span>Inicio</span><a class="ini-nov" href="#/sup/novedades">Novedades de la v${esc(VERSION_APP)}</a></div>
    <div data-mensaje="editor">${mensajeHtml(true)}</div>
    <section class="inicio-hero">
      <img class="inicio-fondo" src="img/inicio.svg" alt="">
      <div class="inicio-hero-txt">
        <img class="inicio-logo" src="icons/logo-epec.png" alt="EPEC">
        <h1>${saludoDeHora()}${nombre ? ', ' + esc(nombre) : ''}</h1>
        <p>${esc(mayuscula(FECHA_LARGA.format(new Date())))} · ${CLIMA.lugar}</p>
      </div>
      <div class="inicio-clima" id="inicio-clima" aria-live="polite">${climaHtml(leerClimaGuardado())}</div>
    </section>
    <div class="ini-cuerpo">
      <section class="ini-accesos">
        <h2 class="inicio-sub">¿Qué querés hacer?</h2>
        <nav class="inicio-accesos" aria-label="Accesos rápidos">
          ${accesos.map(([k, , t, d, ico], i) => `<a class="inicio-acceso${i === 0 ? ' ia-principal' : ''}" href="#/sup/${k}"><span class="ia-ico">${svg(ico)}</span><span><strong>${t}</strong><small>${d}</small></span></a>`).join('')}
        </nav>
      </section>
      <aside class="ini-lateral">
        <div class="ini-cab"><h2 class="inicio-sub">Para hoy</h2><a href="#/sup/recordatorios">Ver todos</a></div>
        <div class="ini-hoy" data-ini-hoy>${paraHoyHtml()}</div>
        ${nov ? `<a class="ini-novedad" href="#/sup/novedades">${svg('M12 3v12M7 10l5 5 5-5M5 21h14')}<span><strong>Nuevo en la v${esc(nov.version)}: ${esc(nov.nombre)}</strong><span>${esc(nov.cambios[0].txt)}</span></span></a>` : ''}
      </aside>
    </div>`);
  // Los recordatorios llegan en vivo: si cambian mientras se ve el Inicio, se actualiza "Para hoy"
  if (!S.iniOyente) {
    S.iniOyente = true;
    document.addEventListener('recordatorios', () => { const c = document.querySelector('[data-ini-hoy]'); if (c) c.innerHTML = paraHoyHtml(); });
  }
  iniciarMensaje();
  actualizarClima();
}

/** Recordatorios vencidos y de hoy (los primeros 4) */
function paraHoyHtml() {
  const ahora = new Date();
  const l = (S.rec || []).filter(r => ['vencido', 'hoy'].includes(estadoRecordatorio(r, ahora))).sort(ordenarRecordatorios).slice(0, 4);
  if (!l.length) return '<div class="ini-vacio">No tenés nada pendiente para hoy.</div>';
  return l.map(r => {
    const e = estadoRecordatorio(r, ahora);
    return `<a href="#/sup/recordatorios"><span class="caja" aria-hidden="true"></span><span><strong>${esc(r.texto)}</strong><small>${esc(textoFechaRecordatorio(r, ahora))}${r.de && r.de.uid !== (S.user && S.user.uid) ? ' · De: ' + esc(r.de.nombre) : ''}</small></span>
      <span class="estado ${e === 'vencido' ? 'estado-vencido' : 'estado-hoy'}">${e === 'vencido' ? 'Vencido' : 'Hoy'}</span></a>`;
  }).join('');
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

// Ícono según el código de tiempo
function iconoTiempo(c) {
  const nube = '<path d="M10 19h8a4 4 0 0 0 0-8 5 5 0 0 0-9.5 1.5A3.3 3.3 0 0 0 10 19z" stroke="#fff"/>';
  const sol = '<circle cx="9" cy="9" r="3.5" stroke="#F2B65C"/><path d="M9 2v1.5M3.5 9H2M4.4 4.4l1 1M13.6 4.4l-1 1" stroke="#F2B65C"/>';
  const lluvia = '<path d="M9 21l1-2M13 21l1-2M17 21l1-2" stroke="#8DBDF5"/>';
  const rayo = '<path d="M13 14l-3 4h4l-3 4" stroke="#F2B65C"/>';
  const p = c >= 95 ? nube + rayo : c >= 51 ? nube + lluvia : c >= 3 ? nube : c === 2 ? sol + nube
    : '<circle cx="12" cy="12" r="5" stroke="#F2B65C"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="#F2B65C"/>';
  return `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

/** @param {{guardado: number, datos: any} | null} g */
function climaHtml(g) {
  const c = g && resumenClima(g.datos);
  if (!c) return '<p class="gris">Cargando el clima…</p>';
  const [hoy, man] = c.dias;
  const hace = Math.round((Date.now() - g.guardado) / 60000);
  const viejo = hace > 120 ? ` · datos de hace ${hace >= 1440 ? Math.round(hace / 1440) + ' d' : Math.round(hace / 60) + ' h'}` : '';
  const avisos = (d, siNada) => d.avisos.length
    ? `<ul class="clima-avisos">${d.avisos.map(a => `<li class="clima-aviso clima-${a.nivel}">${esc(a.texto)}</li>`).join('')}</ul>`
    : `<div class="cl-ok">${siNada}</div>`;
  return `<div class="cl-ahora">${iconoTiempo(c.ahora.codigo)}
      <div><div class="cl-temp">${Math.round(c.ahora.temp)}°</div><div class="gris chico">${esc(c.ahora.texto)}</div></div>
      <div class="cl-hoy">Hoy<br><span class="mono">${Math.round(hoy.min)}° / ${Math.round(hoy.max)}°</span></div></div>
    <div class="clima-dia">${avisos(hoy, 'Hoy sin alertas para trabajo en línea')}</div>
    ${man ? `<div class="cl-sep"></div>
    <div class="clima-dia"><div class="cl-man"><span>Mañana · ${esc(DIA_CORTO.format(new Date(man.fecha + 'T12:00')))} · ${esc(man.texto.toLowerCase())}</span><span class="mono">${Math.round(man.min)}° / ${Math.round(man.max)}°</span></div>
      ${avisos(man, 'Sin alertas')}</div>` : ''}
    <p class="cl-fuente">Viento hasta ${Math.round(hoy.rafaga)} km/h · lluvia ${hoy.lluvia}% · Open-Meteo${viejo}</p>`;
}

export { supInicio };
