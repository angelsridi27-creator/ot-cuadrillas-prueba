// Clima sobre las líneas (desde 1.43.0): mapa animado de la provincia con el pronóstico de Open-Meteo y las
// líneas arriba. El pronóstico se pide desde el navegador y se guarda 3 horas en el equipo, para no pasarse
// del límite gratuito; nada queda en Firebase. Muestra datos, sin recomendaciones de trabajo.
// Permiso "clima": nadie lo tiene por defecto, salvo el administrador.
import * as db from '../db.js';
import { S, esc, puede } from '../nucleo.js';
import { cuadrillasHoy } from '../logica.js';
import { cargarRecursos } from '../mapa.js';
import { indiceLineas } from '../lineas-mapa.js';
import { CAPAS, GRILLA, HORAS, RAFAGA_FUERTE, climaDeLinea, colorDe, leerClima, loQueViene, muestrasDe, nombreCorto, pasoActual, urlClima, valorEn } from '../clima.js';
import { panelMain } from './gestion.js';

const CLAVE = 'climaProvincia', CADA_MS = 3 * 3600000;
const URL_RADAR = 'https://www.windy.com/-Weather-radar-radar?radar,-31.900,-64.000,7';
const CIUDADES = [['Córdoba', -64.19, -31.42], ['Río Cuarto', -64.35, -33.12], ['Villa María', -63.24, -32.41], ['San Francisco', -62.08, -31.43],
  ['Villa Dolores', -65.19, -31.94], ['Deán Funes', -64.35, -30.42], ['Laboulaye', -63.39, -34.13], ['Marcos Juárez', -62.10, -32.70]];
const ICONO = {
  raf: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5', tor: 'M13 3 5 14h6l-1 7 8-11h-6z',
  llu: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', tmp: 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z'
};
const TZ = 'America/Argentina/Cordoba';
const fDia = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'short', day: 'numeric' });
const fHora = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dia = s => fDia.format(new Date(s * 1000)).replace(/[.,]/g, '').replace(/^./, c => c.toUpperCase());
const hora = s => fHora.format(new Date(s * 1000)).replace(/^24/, '00');
/** @param {import('../clima.js').Capa} capa */
const conUnidad = (capa, v) => capa === 'tor' ? (v ? 'Sí' : 'No') : String(v).replace('.', ',') + CAPAS[capa].unidad;

/** @type {{d: import('../clima.js').Clima|null, en: number, aviso: string}} */
const pron = { d: null, en: 0, aviso: '' };

function leerGuardado() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (g && g.v === 1 && g.d && g.d.t.length) { pron.d = g.d; pron.en = g.en; }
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
    try { localStorage.setItem(CLAVE, JSON.stringify({ v: 1, en: pron.en, d: pron.d })); } catch (_) { /* sin lugar: igual se muestra */ }
  } catch (err) {
    // Con un pronóstico viejo que todavía alcanza para adelante, se sigue mostrando y se avisa
    if (!pron.d || pron.d.t[pron.d.t.length - 1] * 1000 < Date.now() + 6 * 3600000) { pron.d = null; throw err; }
    pron.aviso = 'No se pudo actualizar: se muestra el último pronóstico guardado.';
  }
}

function supClima() {
  panelMain(`
    <div class="panel-cab"><div><h1>Clima sobre las líneas</h1><p class="gris" data-cl-cuando>Pronóstico de las próximas ${HORAS} horas en toda la provincia.</p></div>
      <a class="btn btn-secundario" href="${URL_RADAR}" target="_blank" rel="noopener">Ver el radar en Windy ↗</a></div>
    <div class="clima-lineas" data-cl><p class="cl-espera" role="status">Cargando el pronóstico…</p></div>`);
  const caja = /** @type {HTMLElement} */ (document.querySelector('[data-cl]'));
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
  /** @type {{h: number, capa: import('../clima.js').Capa, sel: number, viento: boolean, cuad: boolean, corre: any}} */
  const st = { h: h0, capa: 'raf', sel: -1, viento: true, cuad: true, corre: 0 };
  const lineas = geo.lines.map((l, i) => ({ i, n: nombreCorto(l.n), kv: l.v, m: muestrasDe(l.g) }));
  /** @type {any[]} */
  let ahora = [];

  const cuando = document.querySelector('[data-cl-cuando]');
  if (cuando) cuando.innerHTML = `Pronóstico de <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> bajado ${esc(dia(pron.en / 1000).toLowerCase())}, ${hora(pron.en / 1000)}. Es un cálculo por modelo, no una medición.${pron.aviso ? ` <b class="ambar">${esc(pron.aviso)}</b>` : ''}`;

  // Marcas de los días en la barra de tiempo
  const dias = [];
  for (let h = h0; h <= hMax; h++) if (h === h0 || hora(d.t[h]) === '00:00') dias.push([(h - h0) / Math.max(1, hMax - h0) * 100, h === h0 ? 'Ahora' : dia(d.t[h])]);
  if (dias.length > 1 && Number(dias[1][0]) < 9) dias.shift();
  const svg = (p, n = 20) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
  caja.innerHTML = `
    <div class="cl-mapa" data-cl-mapa></div>
    <div class="cl-capas" role="group" aria-label="Qué ver en el mapa">${Object.entries(CAPAS).map(([k, c]) => `<button type="button" data-cl-capa="${k}">${c.nombre}${svg(ICONO[/** @type {'raf'} */ (k)])}</button>`).join('')}
      <div class="cl-ver"><label>Viento animado<input type="checkbox" data-cl-viento checked></label>
      ${puede('ubicacion') ? '<label>Cuadrillas<input type="checkbox" data-cl-cuad checked></label>' : ''}</div></div>
    <div class="cl-tiempo">
      <button type="button" class="cl-play" data-cl-play aria-label="Reproducir"></button>
      <strong class="cl-hora" data-cl-hora aria-live="polite"></strong>
      <div class="cl-barra"><input type="range" data-cl-rango min="${h0}" max="${hMax}" step="1" value="${h0}" aria-label="Hora del pronóstico">
        <div class="cl-dias">${dias.map(([x, t]) => `<span style="left:${Number(x).toFixed(1)}%">${esc(t)}</span>`).join('')}</div></div>
      <div class="cl-escala" data-cl-escala></div>
    </div>
    <div class="cl-panel" data-cl-panel></div>`;
  const $ = s => /** @type {any} */ (caja.querySelector(s));

  // ---- Mapa ----
  const mapa = L.map($('[data-cl-mapa]'), { zoomControl: false, attributionControl: false, minZoom: 5, maxZoom: 12, zoomSnap: 0.25 });
  const panel = (n, z) => { const p = mapa.createPane(n); p.style.zIndex = String(z); p.style.pointerEvents = 'none'; return p; };
  panel('cl-campo', 250); panel('cl-fuera', 300);
  const paneViento = panel('cl-viento', 350);
  mapa.createPane('cl-lineas').style.zIndex = '420';
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  // El encuadre deja libre lo que tapan los paneles en la pantalla grande
  const encuadrar = () => { const ancho = caja.clientWidth > 900; mapa.fitBounds([[-35.02, -65.8], [-29.48, -61.75]], ancho ? { paddingTopLeft: [330, 16], paddingBottomRight: [200, 104] } : { padding: [8, 8] }); };
  encuadrar();
  /** @type {(c: number[]) => [number, number]} */
  const ll = c => [c[1], c[0]];

  const { lon0, lat0, paso, nx, ny } = GRILLA, lon1 = lon0 + paso * (nx - 1), lat1 = lat0 + paso * (ny - 1);
  const merc = y => Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360)), inv = m => (Math.atan(Math.exp(m)) - Math.PI / 4) * 360 / Math.PI;
  /** Cuánto se ve el campo cerca del borde de la grilla: se desvanece en los últimos 0,7° */
  const borde = (lon, lat) => Math.max(0, Math.min(1, Math.min(lon - lon0, lon1 - lon, lat - lat0, lat1 - lat) / 0.35));
  const lienzo = document.createElement('canvas'); lienzo.width = 156; lienzo.height = 224;
  const campo = L.imageOverlay('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', [[lat0, lon0], [lat1, lon1]], { pane: 'cl-campo', className: 'cl-campo' }).addTo(mapa);
  function pintarCampo() {
    const x = lienzo.getContext('2d'), im = x.createImageData(lienzo.width, lienzo.height), a = merc(lat0), b = merc(lat1), datos = d[st.capa][st.h];
    for (let j = 0, p = 0; j < lienzo.height; j++) {
      const lat = inv(b + (a - b) * (j + 0.5) / lienzo.height);
      for (let i = 0; i < lienzo.width; i++, p += 4) {
        const lon = lon0 + (lon1 - lon0) * (i + 0.5) / lienzo.width, c = colorDe(st.capa, valorEn(datos, lon, lat));
        im.data[p] = c[0]; im.data[p + 1] = c[1]; im.data[p + 2] = c[2]; im.data[p + 3] = 255 * borde(lon, lat);
      }
    }
    x.putImageData(im, 0, 0);
    campo.setUrl(lienzo.toDataURL());
  }
  // Afuera de la provincia, más oscuro: un velo con la provincia recortada (el trazo tapa las juntas entre departamentos)
  const velo = document.createElement('canvas'); velo.width = 780; velo.height = 1120;
  const vx = velo.getContext('2d'), my0 = merc(lat0), my1 = merc(lat1);
  vx.fillStyle = 'rgba(8,17,14,.55)'; vx.fillRect(0, 0, velo.width, velo.height);
  vx.globalCompositeOperation = 'destination-out'; vx.fillStyle = vx.strokeStyle = '#000'; vx.lineWidth = 3; vx.lineJoin = 'round';
  for (const g of geo.base.prov) for (const pol of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) {
    vx.beginPath();
    pol[0].forEach((p, k) => vx[k ? 'lineTo' : 'moveTo']((p[0] - lon0) / (lon1 - lon0) * velo.width, (my1 - merc(p[1])) / (my1 - my0) * velo.height));
    vx.closePath(); vx.fill(); vx.stroke();
  }
  L.imageOverlay(velo.toDataURL(), [[lat0, lon0], [lat1, lon1]], { pane: 'cl-fuera' }).addTo(mapa);
  const pv = geo.base.provline;
  L.polyline(pv.type === 'MultiLineString' ? pv.coordinates.map(p => p.map(ll)) : pv.type ? pv.coordinates.map(ll) : [], { pane: 'cl-fuera', color: '#08110E', weight: 1.5, opacity: 0.8, interactive: false }).addTo(mapa);

  const rend = L.canvas({ pane: 'cl-lineas', padding: 0.3, tolerance: 7 });
  const bordes = geo.lines.map(l => L.polyline(l.g.map(s => s.map(ll)), { renderer: rend, color: '#08110E', opacity: 0.7, interactive: false }).addTo(mapa));
  const trazos = geo.lines.map((l, i) => L.polyline(l.g.map(s => s.map(ll)), { renderer: rend, color: '#FFFFFF' })
    .on('click', () => elegir(i)).bindTooltip(`${esc(lineas[i].n)} · ${l.v} kV`, { sticky: true, className: 'map-tip' }).addTo(mapa));

  const ciudades = CIUDADES.map(([n, lon, lat]) => ({ n, lon, lat, mk: L.marker([Number(lat), Number(lon)], { interactive: false, icon: L.divIcon({ className: 'cl-ciudad', html: '', iconSize: [0, 0] }) }).addTo(mapa) }));
  const capaCuad = L.layerGroup().addTo(mapa);
  if (puede('ubicacion')) db.pedirUbicacion('leer').then(u => {
    if (!caja.isConnected) return;
    const buscar = indiceLineas(geo.lines.map(l => l.n));
    for (const c of cuadrillasHoy(u)) {
      const lic = c.lic.find(x => !x.can && !x.sus);
      const i = lic ? buscar(lic.linea)[0] : undefined;
      if (i === undefined) continue;
      const p = lineas[i].m[Math.floor(lineas[i].m.length / 2)];
      L.marker(ll(p), { icon: L.divIcon({ className: 'cl-cuad', html: `<span>${esc(c.n)}</span>`, iconSize: [0, 0] }), title: `${c.n}: ${lineas[i].n}`, zIndexOffset: 500 }).on('click', () => elegir(i)).addTo(capaCuad);
    }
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
    cols = Math.ceil(t.x / CEL); filas = Math.ceil(t.y / CEL); vec = new Float32Array(cols * filas * 2); const libres = [];
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const g = mapa.containerPointToLatLng([(i + 0.5) * CEL, (j + 0.5) * CEL]), k = j * cols + i;
      if (borde(g.lng, g.lat) < 0.5) { vec[k * 2] = NaN; continue; }
      vec[k * 2] = valorEn(d.u[st.h], g.lng, g.lat); vec[k * 2 + 1] = -valorEn(d.v[st.h], g.lng, g.lat); libres.push(k);
    }
    if (!libres.length) return;
    const nace = p => { const k = libres[Math.floor(Math.random() * libres.length)]; p.x = (k % cols + Math.random()) * CEL; p.y = (Math.floor(k / cols) + Math.random()) * CEL; p.e = Math.random() * 90; return p; };
    P.length = 0;
    for (let i = Math.min(1400, Math.round(libres.length * 0.45)); i > 0; i--) P.push(nace({}));
    const x = cv.getContext('2d');
    const avanzar = () => {
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = 'rgba(0,0,0,.94)'; x.fillRect(0, 0, cv.width, cv.height);
      x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.2; x.beginPath();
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

  // ---- Lo que cambia con la hora, la capa y la línea elegida ----
  function pintarLineas() {
    const cerca = mapa.getZoom() >= 9 ? 1.4 : 1, arriba = [];
    ahora.forEach((c, i) => {
      const fuerte = c.raf >= RAFAGA_FUERTE || c.tor, elegida = st.sel === i;
      const w = (elegida ? 5.5 : fuerte ? 3 : 1.4) * cerca;
      trazos[i].setStyle({ weight: w, opacity: elegida || fuerte ? 1 : 0.85 });
      bordes[i].setStyle({ weight: w + (elegida ? 7 : fuerte ? 3 : 1.8) });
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
    const dato = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
    let cab;
    if (st.sel >= 0) {
      const c = ahora[st.sel], l = lineas[st.sel], q = loQueViene(d, l.m, h0);
      cab = `<div class="cl-cab"><div><h2>${esc(l.n)}</h2><span>${esc(l.kv)} kV · el peor punto de la traza</span></div><button type="button" class="cl-cerrar" data-cl-cerrar aria-label="Cerrar la línea">×</button></div>
        <dl class="cl-datos">${dato('Ráfagas', conUnidad('raf', c.raf))}${dato('Tormenta', conUnidad('tor', c.tor))}${dato('Lluvia', conUnidad('llu', c.llu))}${dato('Temperatura', conUnidad('tmp', c.tmp))}</dl>
        <p class="cl-viene"><b>Próximas ${hMax - h0} horas</b><span>Ráfaga máxima: ${q.max.v} km/h, ${rato([q.max.h, q.max.h])}</span>
        <span>${q.tormentas.length ? 'Tormenta: ' + q.tormentas.slice(0, 3).map(rato).join('; ') + (q.tormentas.length > 3 ? ' y más' : '') : 'Sin tormenta prevista'}</span></p>`;
    } else {
      const nTor = new Set(ahora.map((c, i) => c.tor ? lineas[i].kv + lineas[i].n : '').filter(Boolean)).size, max = Math.max(...ahora.map(c => c.raf));
      cab = `<div class="cl-cab"><div><h2>Toda la red</h2><span>Tocá una línea para ver sus datos</span></div></div>
        <dl class="cl-datos">${dato('Ráfaga máxima', max + ' km/h')}${dato('Con tormenta', nTor + (nTor === 1 ? ' línea' : ' líneas'))}</dl>`;
    }
    $('[data-cl-panel]').innerHTML = `${cab}<h3>${capa.lista}</h3>${orden.length ? `<div class="cl-lista">${orden.slice(0, 6).map(x => `<button type="button" data-cl-linea="${x.l.i}" ${x.l.i === st.sel ? 'aria-current="true"' : ''}><span>${esc(x.l.n)}</span><b>${st.capa === 'tor' ? x.c.raf + ' km/h' : conUnidad(st.capa, x.c[st.capa])}</b></button>`).join('')}</div>`
      : `<p class="cl-nada">${st.capa === 'tor' ? 'Ninguna línea con tormenta prevista.' : 'Sin lluvia prevista sobre las líneas.'}</p>`}
      <p class="cl-nota">Líneas gruesas: ráfagas de ${RAFAGA_FUERTE} km/h o más, o tormenta prevista.</p>`;
  }
  function pintarHora() {
    ahora = lineas.map(l => climaDeLinea(d, l.m, st.h));
    pintarCampo(); pintarLineas(); pintarPanel(); prepararViento();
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
  });
  $('[data-cl-rango]').addEventListener('input', e => { reproducir(false); st.h = Number(e.target.value); pintarHora(); });
  $('[data-cl-viento]').addEventListener('change', e => { st.viento = e.target.checked; prepararViento(); });
  if ($('[data-cl-cuad]')) $('[data-cl-cuad]').addEventListener('change', e => { if (e.target.checked) capaCuad.addTo(mapa); else capaCuad.remove(); });
  mapa.on('zoomend', pintarLineas);
  S.subs.push(() => { reproducir(false); cancelAnimationFrame(cuadro); quieto.removeEventListener('change', prepararViento); try { mapa.remove(); } catch (_) { /* ya no está */ } });

  reproducir(false); pintarCapa(); pintarHora();
}

export { supClima };
