// Clima sobre las líneas (desde 1.43.0): mapa animado de la provincia con el pronóstico de Open-Meteo y las
// líneas arriba. El pronóstico se pide desde el navegador y se guarda 3 horas en el equipo, para no pasarse
// del límite gratuito; nada queda en Firebase. Muestra datos, sin recomendaciones de trabajo.
// Los rayos (js/rayos.js) son lo único medido: se ven con la barra en la hora actual.
// Permiso "clima": nadie lo tiene por defecto, salvo el administrador.
import * as db from '../db.js';
import { S, esc, puede } from '../nucleo.js';
import { cuadrillasHoy } from '../logica.js';
import { cargarRecursos } from '../mapa.js';
import { indiceLineas } from '../lineas-mapa.js';
import { CAPAS, HORAS, LEJOS, RAFAGA_FUERTE, climaDeLinea, colorDe, leerClima, loQueViene, muestrasDe, nombreCorto, pasoActual, urlClima, valorCampo, valorEn } from '../clima.js';
import { ajustesRayos, resumenPorLinea, seguirRayos } from '../rayos.js';
import { haceCuanto } from './actualizado.js';
import { panelMain } from './gestion.js';

const CLAVE = 'climaProvincia', CADA_MS = 3 * 3600000;
const URL_RADAR = 'https://www.windy.com/-Weather-radar-radar?radar,-31.900,-64.000,7';
const CIUDADES = [['Córdoba', -64.19, -31.42], ['Río Cuarto', -64.35, -33.12], ['Villa María', -63.24, -32.41], ['San Francisco', -62.08, -31.43],
  ['Villa Dolores', -65.19, -31.94], ['Deán Funes', -64.35, -30.42], ['Laboulaye', -63.39, -34.13], ['Marcos Juárez', -62.10, -32.70]];
const TZ = 'America/Argentina/Cordoba';
const fDia = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'short', day: 'numeric' });
const fHora = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dia = s => fDia.format(new Date(s * 1000)).replace(/[.,]/g, '').replace(/^./, c => c.toUpperCase());
const horaSeg = ms => new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(ms));
const hora = s => fHora.format(new Date(s * 1000)).replace(/^24/, '00');
/** @param {import('../clima.js').Capa} capa */
const conUnidad = (capa, v) => capa === 'tor' ? (v ? 'Sí' : 'No') : String(v).replace('.', ',') + CAPAS[capa].unidad;

/** @type {{d: import('../clima.js').Clima|null, en: number, aviso: string}} */
const pron = { d: null, en: 0, aviso: '' };

const CLAVE_RAYOS = 'climaRayos';
/** Lo último que eligió; si nunca eligió, prendidos en la computadora y apagados en el celular (gastan unos 65 MB por hora) */
function rayosPrendidos() {
  try { const g = localStorage.getItem(CLAVE_RAYOS); if (g) return g === '1'; } catch (_) { /* lo de siempre */ }
  const red = /** @type {any} */ (navigator).connection;
  return innerWidth > 900 && !(red && (red.saveData || red.type === 'cellular'));
}

function leerGuardado() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (g && g.v === 3 && g.d && g.d.t.length) { pron.d = g.d; pron.en = g.en; }
  } catch (_) { /* sin guardar: se pide */ }
}

async function pedirPronostico() {
  if (!pron.d) leerGuardado();
  pron.aviso = '';
  if (pron.d && Date.now() - pron.en < CADA_MS) return;
  try {
    const r = await fetch(urlClima(), { cache: 'no-store' });
    if (!r.ok) throw new Error('respuesta ' + r.status);
    pron.d = leerClima(await r.json()); pron.en = Date.now();
    try { localStorage.setItem(CLAVE, JSON.stringify({ v: 3, en: pron.en, d: pron.d })); } catch (_) { /* sin lugar: igual se muestra */ }
  } catch (err) {
    // Con un pronóstico viejo que todavía alcanza para adelante, se sigue mostrando y se avisa
    if (!pron.d || pron.d.t[pron.d.t.length - 1] * 1000 < Date.now() + 6 * 3600000) { pron.d = null; throw err; }
    pron.aviso = 'No se pudo actualizar: se muestra el último pronóstico guardado.';
  }
}

function supClima() {
  panelMain('<h1 class="sr">Clima sobre las líneas</h1><div class="clima-lineas" data-cl><p class="cl-espera" role="status">Cargando el pronóstico…</p></div>');
  const caja = /** @type {HTMLElement} */ (document.querySelector('[data-cl]'));
  // El mapa ocupa todo el alto que queda en la pantalla (en el celular va una cosa abajo de la otra)
  const alto = () => { caja.style.height = innerWidth > 900 && !document.fullscreenElement ? Math.max(480, innerHeight - Math.max(0, caja.getBoundingClientRect().top + scrollY)) + 'px' : ''; };
  alto(); addEventListener('resize', alto); S.subs.push(() => removeEventListener('resize', alto));
  Promise.all([cargarRecursos(), pedirPronostico()]).then(([geo]) => { if (caja.isConnected) iniciar(caja, geo); })
    .catch(err => {
      console.warn('clima', err);
      if (!caja.isConnected) return;
      caja.innerHTML = '<div class="cl-espera" role="alert"><p>No se pudo cargar el pronóstico. Revisá la conexión.</p><button type="button" class="btn">Reintentar</button></div>';
      caja.querySelector('button').addEventListener('click', supClima);
    });
}

/** @param {HTMLElement} caja */
function iniciar(caja, geo) {
  const d = pron.d, L = window.L;
  const h0 = pasoActual(d), hMax = Math.min(d.t.length - 1, h0 + HORAS);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  /** @type {{h: number, capa: import('../clima.js').Capa, sel: number, viento: boolean, cuad: boolean, corre: any, rayos: boolean}} */
  const st = { h: h0, capa: 'raf', sel: -1, viento: true, cuad: true, corre: 0, rayos: rayosPrendidos() };
  const lineas = geo.lines.map((l, i) => ({ i, n: nombreCorto(l.n), kv: l.v, m: muestrasDe(l.g) }));
  /** @type {any[]} */
  let ahora = [];

  // Marcas de los días en la barra de tiempo
  const dias = [];
  for (let h = h0; h <= hMax; h++) if (h === h0 || hora(d.t[h]) === '00:00') dias.push([(h - h0) / Math.max(1, hMax - h0) * 100, h === h0 ? 'Ahora' : dia(d.t[h])]);
  if (dias.length > 1 && Number(dias[1][0]) < 9) dias.shift();
  const fuente = `<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, bajado ${esc(dia(pron.en / 1000).toLowerCase())}, ${hora(pron.en / 1000)}`;
  caja.innerHTML = `
    <div class="cl-mapa" data-cl-mapa></div>
    <div class="cl-izq">
      <div data-cl-linea-elegida></div>
      <div class="cl-ver"><label><input type="checkbox" data-cl-rayos ${st.rayos ? 'checked' : ''}>Rayos</label><label><input type="checkbox" data-cl-viento checked>Viento</label>
        ${puede('ubicacion') ? '<label><input type="checkbox" data-cl-cuad checked>Cuadrillas</label>' : ''}</div>
      <p class="cl-estado" data-cl-rayos-estado></p>
      ${puede('opciones') ? '<a class="cl-ajustar" href="#/sup/opciones">Cambiar distancia y tiempo de los rayos</a>' : ''}
      <p class="cl-fuente">Pronóstico por modelo, no una medición. ${fuente}. Rayos: satélite GOES-19 (NOAA), dentro de la nube y a tierra, con unos km de error.${pron.aviso ? ` <b>${esc(pron.aviso)}</b>` : ''}</p>
      <div class="cl-botones"><a href="${URL_RADAR}" target="_blank" rel="noopener">Radar en Windy ↗</a>${caja.requestFullscreen ? '<button type="button" data-cl-pantalla>Pantalla completa</button>' : ''}</div>
    </div>
    <div class="cl-der"><div data-cl-lista></div><div data-cl-rayos-lista></div><p class="cl-nota">Líneas gruesas: ráfagas de ${RAFAGA_FUERTE} km/h o más, o tormenta prevista.</p></div>
    <div class="cl-escala" data-cl-escala></div>
    <div class="cl-tiempo">
      <button type="button" class="cl-play" data-cl-play aria-label="Reproducir"></button>
      <strong class="cl-hora" data-cl-hora aria-live="polite"></strong>
      <div class="cl-barra"><input type="range" data-cl-rango min="${h0}" max="${hMax}" step="1" value="${h0}" aria-label="Hora del pronóstico">
        <div class="cl-dias">${dias.map(([x, t]) => `<span style="left:${Number(x).toFixed(1)}%">${esc(t)}</span>`).join('')}</div></div>
      <div class="cl-capas" role="group" aria-label="Qué ver en el mapa">${Object.entries(CAPAS).map(([k, c]) => `<button type="button" data-cl-capa="${k}">${c.nombre}</button>`).join('')}</div>
    </div>`;
  const $ = s => /** @type {any} */ (caja.querySelector(s));

  // ---- Mapa ----
  const mapa = L.map($('[data-cl-mapa]'), { zoomControl: false, attributionControl: false, minZoom: 5.5, maxZoom: 12, zoomSnap: 0.25, maxBoundsViscosity: 1 });
  const panel = (n, z) => { const p = mapa.createPane(n); p.style.zIndex = String(z); p.style.pointerEvents = 'none'; return p; };
  const paneRayos = panel('cl-rayos', 410);
  panel('cl-campo', 250); panel('cl-fuera', 300);
  const paneViento = panel('cl-viento', 350);
  mapa.createPane('cl-lineas').style.zIndex = '420';
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  // El encuadre deja libre lo que tapan los paneles en la pantalla grande
  const encuadrar = () => { const ancho = caja.clientWidth > 900; mapa.fitBounds([[-35.02, -65.8], [-29.48, -61.75]], ancho ? { paddingTopLeft: [330, 14], paddingBottomRight: [320, 100] } : { padding: [8, 8] }); };
  encuadrar();
  /** @type {(c: number[]) => [number, number]} */
  const ll = c => [c[1], c[0]];

  const { lon0, lat0, paso, nx, ny } = LEJOS, lon1 = lon0 + paso * (nx - 1), lat1 = lat0 + paso * (ny - 1);
  /** @type {[[number, number], [number, number]]} */
  const todo = [[lat0, lon0], [lat1, lon1]];
  mapa.setMaxBounds(todo);
  const merc = y => Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360)), inv = m => (Math.atan(Math.exp(m)) - Math.PI / 4) * 360 / Math.PI;
  const lienzo = document.createElement('canvas'); lienzo.width = 500; lienzo.height = 476;
  const campo = L.imageOverlay('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', todo, { pane: 'cl-campo', className: 'cl-campo' }).addTo(mapa);
  const my0 = merc(lat0), my1 = merc(lat1);
  function pintarCampo() {
    const x = lienzo.getContext('2d'), im = x.createImageData(lienzo.width, lienzo.height), datos = d[st.capa][st.h];
    for (let j = 0, p = 0; j < lienzo.height; j++) {
      const lat = inv(my1 + (my0 - my1) * (j + 0.5) / lienzo.height);
      for (let i = 0; i < lienzo.width; i++, p += 4) {
        const c = colorDe(st.capa, valorCampo(datos, lon0 + (lon1 - lon0) * (i + 0.5) / lienzo.width, lat));
        im.data[p] = c[0]; im.data[p + 1] = c[1]; im.data[p + 2] = c[2]; im.data[p + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    campo.setUrl(lienzo.toDataURL());
  }
  // Afuera de la provincia, un poco más oscuro: un velo con la provincia recortada (el trazo tapa las juntas entre departamentos)
  const VX = 2500, VY = Math.round(VX * (my1 - my0) / ((lon1 - lon0) * Math.PI / 180));
  const trazo = geo.base.prov.flatMap(g => g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
    .map(pol => 'M' + pol[0].map(p => `${((p[0] - lon0) / (lon1 - lon0) * VX).toFixed(1)} ${((my1 - merc(p[1])) / (my1 - my0) * VY).toFixed(1)}`).join('L') + 'Z').join('');
  const velo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  velo.setAttribute('viewBox', `0 0 ${VX} ${VY}`);
  velo.innerHTML = `<mask id="cl-recorte"><rect width="${VX}" height="${VY}" fill="#fff"/><path d="${trazo}" fill="#000" stroke="#000" stroke-width="1.5"/></mask><rect width="${VX}" height="${VY}" fill="#0A1836" fill-opacity=".2" mask="url(#cl-recorte)"/>`;
  L.svgOverlay(velo, todo, { pane: 'cl-fuera' }).addTo(mapa);
  const pv = geo.base.provline;
  L.polyline(pv.type === 'MultiLineString' ? pv.coordinates.map(p => p.map(ll)) : pv.type ? pv.coordinates.map(ll) : [], { pane: 'cl-fuera', color: '#FFFFFF', weight: 1, opacity: 0.35, interactive: false }).addTo(mapa);

  const rend = L.canvas({ pane: 'cl-lineas', padding: 0.3, tolerance: 7 });
  const bordes = geo.lines.map(l => L.polyline(l.g.map(s => s.map(ll)), { renderer: rend, color: '#0A1836', opacity: 0.8, interactive: false }).addTo(mapa));
  const trazos = geo.lines.map((l, i) => L.polyline(l.g.map(s => s.map(ll)), { renderer: rend, color: '#FFFFFF' })
    .on('click', () => elegir(i)).bindTooltip(`${esc(lineas[i].n)} · ${l.v} kV`, { sticky: true, className: 'map-tip' }).addTo(mapa));

  const ciudades = CIUDADES.map(([n, lon, lat]) => ({ n, lon, lat, mk: L.marker([Number(lat), Number(lon)], { interactive: false, icon: L.divIcon({ className: 'cl-ciudad', html: '', iconSize: [0, 0] }) }).addTo(mapa) }));
  const capaCuad = L.layerGroup().addTo(mapa);
  /** @type {{n: string, i: number, mk: any}[]} */
  const cuadrillas = [];
  if (puede('ubicacion')) db.pedirUbicacion('leer').then(u => {
    if (!caja.isConnected) return;
    const buscar = indiceLineas(geo.lines.map(l => l.n));
    for (const c of cuadrillasHoy(u)) {
      const lic = c.lic.find(x => !x.can && !x.sus);
      const i = lic ? buscar(lic.linea)[0] : undefined;
      if (i === undefined) continue;
      const p = lineas[i].m[Math.floor(lineas[i].m.length / 2)];
      const mk = L.marker(ll(p), { icon: L.divIcon({ className: 'cl-cuad', html: `<span>${esc(c.n)}</span>`, iconSize: [0, 0] }), title: `${c.n}: ${lineas[i].n}`, zIndexOffset: 500 }).on('click', () => elegir(i)).addTo(capaCuad);
      cuadrillas.push({ n: c.n, i, mk });
    }
    pintarRayosPanel();
  }).catch(err => console.warn('clima: cuadrillas', err));

  // ---- Viento en movimiento ----
  const cv = document.createElement('canvas'); paneViento.appendChild(cv);
  const CEL = 14, P = [];
  let vec = null, cols = 0, filas = 0, cuadro = 0;
  function prepararViento() {
    cancelAnimationFrame(cuadro);
    const t = mapa.getSize(); cv.width = t.x; cv.height = t.y;
    L.DomUtil.setPosition(cv, mapa.containerPointToLayerPoint([0, 0]));
    if (!st.viento || !t.x) return;
    cols = Math.ceil(t.x / CEL); filas = Math.ceil(t.y / CEL); vec = new Float32Array(cols * filas * 2);
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const g = mapa.containerPointToLatLng([(i + 0.5) * CEL, (j + 0.5) * CEL]), k = j * cols + i;
      vec[k * 2] = valorCampo(d.u[st.h], g.lng, g.lat); vec[k * 2 + 1] = -valorCampo(d.v[st.h], g.lng, g.lat);
    }
    const nace = p => { p.x = Math.random() * cv.width; p.y = Math.random() * cv.height; p.e = Math.random() * 90; return p; };
    P.length = 0;
    for (let i = Math.min(1300, Math.round(cols * filas * 0.24)); i > 0; i--) P.push(nace({}));
    const x = cv.getContext('2d');
    const avanzar = () => {
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = 'rgba(0,0,0,.94)'; x.fillRect(0, 0, cv.width, cv.height);
      x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.2; x.beginPath();
      for (const p of P) {
        const k = Math.floor(p.y / CEL) * cols + Math.floor(p.x / CEL), u = p.x >= 0 && p.x < cv.width && p.y >= 0 && p.y < cv.height ? vec[k * 2] : NaN;
        if (++p.e > 95 || !(u === u)) { nace(p); if (p.e > 95) p.e = 0; continue; }
        x.moveTo(p.x, p.y); p.x += u * 0.05; p.y += vec[k * 2 + 1] * 0.05; x.lineTo(p.x, p.y);
      }
      x.stroke();
    };
    for (let i = 0; i < 25; i++) avanzar();
    if (quieto.matches) return;   // sin movimiento: quedan las estelas dibujadas
    const seguir = () => { if (!cv.isConnected) return; avanzar(); cuadro = requestAnimationFrame(seguir); };
    cuadro = requestAnimationFrame(seguir);
  }
  mapa.on('movestart zoomstart', () => { cancelAnimationFrame(cuadro); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); });
  mapa.on('moveend resize', prepararViento);
  quieto.addEventListener('change', prepararViento);

  // ---- Rayos ----
  /** @type {{rayos: import('../rayos.js').Rayo[], nuevos: any[], ultimo: number, error: string, cargando: boolean}} */
  let tormenta = { rayos: [], nuevos: [], ultimo: 0, error: '', cargando: false };
  let cortar = null, cuadroRayo = 0;
  /** Destellos en curso: las descargas de cada archivo se reparten en los 20 segundos siguientes */
  const destellos = [];
  const cr = document.createElement('canvas'); paneRayos.appendChild(cr);
  /** Distancia y tiempo que se eligieron en Configuración → Opciones */
  let aj = ajustesRayos(S.config.rayos);
  const alVivo = () => st.rayos && st.h === h0;
  /** Cuántas líneas entran en la lista de la derecha (con rayos se reparte el lugar) */
  const cuantas = () => alVivo() && innerWidth > 900 ? (caja.clientHeight > 760 ? 5 : 3) : 6;
  function pintarRayos() {
    cancelAnimationFrame(cuadroRayo);
    const t = mapa.getSize(), r = Math.min(2, devicePixelRatio || 1), x = cr.getContext('2d');
    if (cr.width !== t.x * r || cr.height !== t.y * r) { cr.width = t.x * r; cr.height = t.y * r; cr.style.width = t.x + 'px'; cr.style.height = t.y + 'px'; }
    L.DomUtil.setPosition(cr, mapa.containerPointToLayerPoint([0, 0]));
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, t.x, t.y);
    if (!alVivo() || !t.x) return;
    const ahoraMs = Date.now();
    /** @type {[number, number, number][]} [x, y, edad de 0 a 1] */
    const pts = [];
    for (const y of tormenta.rayos) {
      if ((y.en || 0) > ahoraMs) continue;   // todavía no destelló
      const p = mapa.latLngToContainerPoint([y.lat, y.lon]);
      if (p.x > -10 && p.y > -10 && p.x < t.x + 10 && p.y < t.y + 10) pts.push([p.x, p.y, Math.min(1, (ahoraMs - y.t) / (aj.min * 60000))]);
    }
    // primero las viejas (chicas y tenues), arriba las recientes con borde
    pts.sort((a, b) => b[2] - a[2]);
    for (const [px, py, e] of pts) {
      const rad = e < 0.15 ? 2.5 : e < 0.4 ? 1.8 : 1.2;
      if (e < 0.4) { x.globalAlpha = 0.8; x.fillStyle = '#0A1836'; x.beginPath(); x.arc(px, py, rad + 1.1, 0, 7); x.fill(); }
      x.globalAlpha = e < 0.15 ? 1 : e < 0.4 ? 0.9 : 0.75 - 0.55 * e;
      x.fillStyle = '#FFFFFF'; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    }
    // los que llegan: un destello que se abre
    let sigue = false;
    for (let i = destellos.length - 1; i >= 0; i--) {
      const q = destellos[i], f = (ahoraMs - q.en) / 700;
      if (f >= 1) { destellos.splice(i, 1); continue; }
      sigue = true;
      if (f < 0) continue;
      const p = mapa.latLngToContainerPoint([q.r.lat, q.r.lon]);
      x.globalAlpha = 1 - f; x.strokeStyle = '#FFFFFF'; x.lineWidth = 2.5; x.beginPath(); x.arc(p.x, p.y, 4 + 16 * f, 0, 7); x.stroke();
    }
    x.globalAlpha = 1;
    if (sigue && cr.isConnected) cuadroRayo = requestAnimationFrame(pintarRayos);
  }
  const contar = n => n === 1 ? '1 descarga' : n.toLocaleString('es-AR') + ' descargas';
  /** Lo escrito sobre los rayos: estado, lista por línea, línea elegida y cuadrillas */
  function pintarRayosPanel() {
    const vivo = alVivo(), por = vivo ? resumenPorLinea(tormenta.rayos) : new Map(), estado = $('[data-cl-rayos-estado]'), lista = $('[data-cl-rayos-lista]'), linea = $('[data-cl-rayos-linea]');
    if (!estado || !lista) return;
    const T = tormenta, atrasado = T.ultimo && Date.now() - T.ultimo > 240000;
    const enProv = T.rayos.filter(r => r.lon > -65.8 && r.lon < -61.75 && r.lat > -35.02 && r.lat < -29.48).length;
    estado.textContent = !st.rayos ? '' : st.h !== h0 ? 'Los rayos se ven con la barra en la hora actual.'
      : !T.ultimo ? (T.error || 'Buscando rayos en el satélite…')
        : `${contar(enProv)} en ${aj.min} min en la zona de la provincia. ${atrasado || T.error ? 'Sin datos nuevos desde las' : 'Satélite:'} ${horaSeg(T.ultimo)}.`;
    const vistos = new Set(), orden = [...por].map(([i, x]) => ({ ...x, l: lineas[i] })).sort((a, b) => b.n - a.n).filter(x => { const k = x.l.kv + x.l.n; return !vistos.has(k) && vistos.add(k); });
    lista.innerHTML = !vivo || !T.ultimo ? '' : `<h3 class="cl-h-rayos">Rayos a menos de ${aj.km} km, ${aj.min} min</h3>${orden.length
      ? `<div class="cl-lista">${orden.slice(0, cuantas()).map(x => `<button type="button" data-cl-linea="${x.l.i}" ${x.l.i === st.sel ? 'aria-current="true"' : ''}><span>${esc(x.l.n)}</span><b>${x.n.toLocaleString('es-AR')}</b></button>`).join('')}</div>`
      : '<p>Ninguna línea con rayos cerca.</p>'}`;
    if (linea) {
      const x = por.get(st.sel);
      linea.textContent = !vivo || !T.ultimo ? '' : x ? `Rayos: ${contar(x.n)} a menos de ${aj.km} km en ${aj.min} min. La última, a ${Math.max(1, Math.round(x.km))} km, ${haceCuanto(x.t)}.` : `Rayos: ninguno a menos de ${aj.km} km en ${aj.min} min.`;
    }
    for (const c of cuadrillas) {
      const x = por.get(c.i);
      c.mk.setIcon(L.divIcon({ className: 'cl-cuad', html: `<span>${esc(c.n)}${x ? ` <i title="${contar(x.n)} a menos de ${aj.km} km en ${aj.min} min"><svg width="9" height="12" viewBox="0 0 11 14" fill="currentColor" aria-hidden="true"><path d="M7 0 0 8h4l-1 6 8-9H6z"/></svg>${x.n.toLocaleString('es-AR')}</i>` : ''}</span>`, iconSize: [0, 0] }));
    }
  }
  function prenderRayos(si) {
    st.rayos = si;
    if (cortar) { cortar(); cortar = null; }
    destellos.length = 0; tormenta = { rayos: [], nuevos: [], ultimo: 0, error: '', cargando: false };
    if (si) cortar = seguirRayos(geo.lines.map(l => l.g), aj, n => {
      if (!caja.isConnected) return;
      tormenta = n;
      if (!quieto.matches && alVivo()) for (const r of n.nuevos.slice(-400)) { r.en = Date.now() + Math.random() * 19000; destellos.push({ r, en: r.en }); }
      pintarRayos(); pintarRayosPanel();
    });
    pintarPanel(); pintarRayos();
  }
  mapa.on('movestart zoomstart', () => { cancelAnimationFrame(cuadroRayo); cr.getContext('2d').clearRect(0, 0, cr.width, cr.height); });
  mapa.on('moveend resize', pintarRayos);
  // Si cambian los ajustes con el mapa abierto (o llegan después que el mapa), se vuelve a contar
  const alAjustar = () => { const n = ajustesRayos(S.config.rayos); if (n.km === aj.km && n.min === aj.min) return; aj = n; if (st.rayos) prenderRayos(true); };
  addEventListener('ajustes-rayos', alAjustar);
  S.subs.push(() => { removeEventListener('ajustes-rayos', alAjustar); if (cortar) cortar(); cancelAnimationFrame(cuadroRayo); });

  // ---- Lo que cambia con la hora, la capa y la línea elegida ----
  function pintarLineas() {
    const cerca = mapa.getZoom() >= 9 ? 1.4 : 1, arriba = [];
    ahora.forEach((c, i) => {
      const fuerte = c.raf >= RAFAGA_FUERTE || c.tor, elegida = st.sel === i;
      const w = (elegida ? 6.5 : fuerte ? 4 : 2.1) * cerca;
      trazos[i].setStyle({ weight: w });
      bordes[i].setStyle({ weight: w + (elegida ? 7 : fuerte ? 3.4 : 2.4) });
      if (fuerte && !elegida) arriba.push(i);
    });
    if (st.sel >= 0) arriba.push(st.sel);
    for (const i of arriba) { bordes[i].bringToFront(); trazos[i].bringToFront(); }
  }
  const rato = ([a, b]) => `${esc(dia(d.t[a]).toLowerCase())}, ${a === b ? 'a las ' + hora(d.t[a]) : hora(d.t[a]) + ' a ' + hora(d.t[b])}`;
  function pintarPanel() {
    const capa = CAPAS[st.capa], vistos = new Set();
    const orden = ahora.map((c, i) => ({ c, l: lineas[i] })).filter(x => st.capa === 'tor' ? x.c.tor : st.capa === 'llu' ? x.c.llu > 0 : true)
      .sort((a, b) => st.capa === 'tor' ? b.c.raf - a.c.raf : Number(b.c[st.capa]) - Number(a.c[st.capa]))
      .filter(x => { const k = x.l.kv + x.l.n; return !vistos.has(k) && vistos.add(k); });
    const nTor = new Set(ahora.map((c, i) => c.tor ? lineas[i].kv + lineas[i].n : '').filter(Boolean)).size;
    const elegida = st.sel >= 0, max = Math.max(...ahora.map(c => Number(c[st.capa])));
    const c = elegida ? ahora[st.sel] : null, l = elegida ? lineas[st.sel] : null;
    /** El número grande: lo de la línea elegida o, si no hay, lo máximo de toda la red */
    const [num, un] = st.capa === 'tor' ? (c ? [c.tor ? 'Sí' : 'No', ''] : [String(nTor), nTor === 1 ? ' línea' : ' líneas']) : [String(c ? c[st.capa] : max).replace('.', ','), capa.unidad];
    const q = elegida ? loQueViene(d, l.m, h0) : null;
    $('[data-cl-linea-elegida]').innerHTML = `<div class="cl-cab"><h2>${elegida ? esc(l.n) : 'Toda la red'}</h2>${elegida ? '<button type="button" class="cl-cerrar" data-cl-cerrar aria-label="Volver a toda la red">×</button>' : ''}</div>
      <p class="cl-num">${num}<small>${un}</small></p>
      ${elegida ? `<p>${esc(l.kv)} kV. Ráfagas ${conUnidad('raf', c.raf)}, ${c.tor ? 'con tormenta prevista' : 'sin tormenta prevista'}, lluvia ${conUnidad('llu', c.llu)}, ${conUnidad('tmp', c.tmp)}.</p>
        <p class="cl-viene"><b>Próximas ${hMax - h0} horas</b><span>Ráfaga máxima: ${q.max.v} km/h, ${rato([q.max.h, q.max.h])}</span>
        <span>${q.tormentas.length ? 'Tormenta: ' + q.tormentas.slice(0, 3).map(rato).join('; ') + (q.tormentas.length > 3 ? ' y más' : '') : 'Sin tormenta prevista'}</span></p>
        <p class="cl-de-rayos" data-cl-rayos-linea></p>`
        : `<p>${st.capa === 'tor' ? 'con tormenta prevista a esta hora.' : { raf: 'La ráfaga más fuerte sobre una línea.', llu: 'La lluvia más fuerte sobre una línea.', tmp: 'La temperatura más alta sobre una línea.' }[st.capa]} Tocá una línea para ver sus datos.</p>`}`;
    $('[data-cl-lista]').innerHTML = `<h3>${capa.lista}</h3>${orden.length ? `<div class="cl-lista">${orden.slice(0, cuantas()).map(x => `<button type="button" data-cl-linea="${x.l.i}" ${x.l.i === st.sel ? 'aria-current="true"' : ''}><span>${esc(x.l.n)}</span><b>${st.capa === 'tor' ? x.c.raf + ' km/h' : conUnidad(st.capa, x.c[st.capa])}</b></button>`).join('')}</div>`
      : `<p>${st.capa === 'tor' ? 'Ninguna línea con tormenta prevista.' : 'Sin lluvia prevista sobre las líneas.'}</p>`}`;
    pintarRayosPanel();
  }
  function pintarHora() {
    ahora = lineas.map(l => climaDeLinea(d, l.m, st.h));
    pintarCampo(); pintarLineas(); pintarPanel(); prepararViento(); pintarRayos();
    ciudades.forEach(c => c.mk.setIcon(L.divIcon({ className: 'cl-ciudad' + (c.n === 'San Francisco' ? ' izq abajo' : c.n === 'Marcos Juárez' ? ' izq' : ''), html: `<span>${c.n} ${Math.round(valorEn(d.tmp[st.h], c.lon, c.lat))}°</span>`, iconSize: [0, 0] })));
    $('[data-cl-hora]').textContent = `${dia(d.t[st.h])} · ${hora(d.t[st.h])}`;
    $('[data-cl-rango]').value = String(st.h);
  }
  function pintarCapa() {
    const c = CAPAS[st.capa];
    caja.querySelectorAll('[data-cl-capa]').forEach(b => b.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (b).dataset.clCapa === st.capa)));
    $('[data-cl-escala]').innerHTML = `<i style="background:linear-gradient(90deg,${c.colores.map(x => `rgb(${x.join(',')})`).join(',')})"></i><div>${st.capa === 'tor' ? '<span>Sin tormenta</span><span>Con tormenta</span>' : c.marcas.map((m, k) => `<span>${m}${k === c.marcas.length - 1 ? c.unidad : ''}</span>`).join('')}</div>`;
  }
  function elegir(i) { st.sel = i; pintarLineas(); pintarPanel(); }
  function reproducir(si) {
    clearInterval(st.corre); st.corre = 0;
    if (si) { if (st.h >= hMax) { st.h = h0; pintarHora(); } st.corre = setInterval(() => { if (!caja.isConnected) return reproducir(false); st.h = st.h >= hMax ? h0 : st.h + 1; pintarHora(); }, 800); }
    const b = $('[data-cl-play]');
    if (b) { b.setAttribute('aria-label', si ? 'Pausar' : 'Reproducir'); b.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${si ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5l12 7-12 7z'}"/></svg>`; }
  }

  caja.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('button'));
    if (!b) return;
    if (b.dataset.clCapa) { st.capa = /** @type {any} */ (b.dataset.clCapa); pintarCapa(); pintarCampo(); pintarPanel(); }
    else if (b.dataset.clLinea) elegir(Number(b.dataset.clLinea));
    else if (b.dataset.clCerrar !== undefined) elegir(-1);
    else if (b.dataset.clPlay !== undefined) reproducir(!st.corre);
    else if (b.dataset.clPantalla !== undefined) { if (document.fullscreenElement) document.exitFullscreen(); else caja.requestFullscreen().catch(() => null); }
  });
  $('[data-cl-rango]').addEventListener('input', e => { reproducir(false); st.h = Number(e.target.value); pintarHora(); });
  $('[data-cl-rayos]').addEventListener('change', e => {
    try { localStorage.setItem(CLAVE_RAYOS, e.target.checked ? '1' : '0'); } catch (_) { /* no se recuerda */ }
    if (e.target.checked && st.h !== h0) { st.h = h0; pintarHora(); }
    prenderRayos(e.target.checked);
  });
  $('[data-cl-viento]').addEventListener('change', e => { st.viento = e.target.checked; prepararViento(); });
  if ($('[data-cl-cuad]')) $('[data-cl-cuad]').addEventListener('change', e => { if (e.target.checked) capaCuad.addTo(mapa); else capaCuad.remove(); });
  mapa.on('zoomend', pintarLineas);
  const alCambiar = () => { const b = $('[data-cl-pantalla]'); if (b) b.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; dispatchEvent(new Event('resize')); mapa.invalidateSize(); encuadrar(); };
  document.addEventListener('fullscreenchange', alCambiar);
  S.subs.push(() => { document.removeEventListener('fullscreenchange', alCambiar); if (document.fullscreenElement) document.exitFullscreen().catch(() => null); });
  S.subs.push(() => { reproducir(false); cancelAnimationFrame(cuadro); quieto.removeEventListener('change', prepararViento); try { mapa.remove(); } catch (_) { /* ya no está */ } });

  reproducir(false); pintarCapa(); pintarHora();
  if (st.rayos) prenderRayos(true);
}

export { supClima };
