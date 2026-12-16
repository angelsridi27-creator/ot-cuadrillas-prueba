// Panel técnico (solo el administrador): versión de cada usuario, errores de la semana,
// estado de las sincronizaciones del Apps Script y última copia de seguridad.
import * as db from '../db.js';
import { VERSION_APP, ES_PRUEBA } from '../config.js';
import { esc } from '../nucleo.js';
import { compararVersion } from '../logica.js';
import { panelMain } from './gestion.js';

const HORA = 3600000, DIA = 24 * HORA;
const fechaHora = ms => !ms ? '—' : new Date(ms).toLocaleString('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});
function hace(ms) {
  if (!ms) return 'sin datos';
  const d = Date.now() - ms;
  if (d < HORA) return `hace ${Math.max(1, Math.round(d / 60000))} min`;
  if (d < DIA) return `hace ${Math.round(d / HORA)} h`;
  return `hace ${Math.round(d / DIA)} día${Math.round(d / DIA) === 1 ? '' : 's'}`;
}
// Semáforo según cuánto pasó: verde, amarillo, rojo
const luz = (ms, amarilloH, rojoH) => !ms ? 'rojo' : Date.now() - ms > rojoH * HORA ? 'rojo' : Date.now() - ms > amarilloH * HORA ? 'amarillo' : 'verde';
const punto = c => `<span class="tec-luz tec-${c}" aria-label="${c}"></span>`;

async function supTecnico() {
  panelMain(`<div class="panel-cab"><div><h1>Panel técnico</h1>
      <p class="gris">Cómo está funcionando el portal por dentro. Solo lo ves vos.</p></div>
      <div class="fila-esp" style="gap:8px"><button class="btn btn-secundario btn-chico" data-accion="tec-actualizar">Actualizar</button></div></div>
    <div data-tecnico><section class="tarjeta"><p class="gris">Cargando…</p></section></div>`);
  pintarTecnico();
}

async function pintarTecnico() {
  const caja = document.querySelector('[data-tecnico]'); if (!caja) return;
  const [conexiones, errores, estado, consumo] = await Promise.all([
    db.listarConexiones().catch(e => ({ error: e.message })),
    db.listarErrores().catch(e => ({ error: e.message })),
    db.leerEstadoTecnico().catch(e => ({ error: e.message })),
    db.leerConsumo().catch(e => ({ error: e.message }))
  ]);
  caja.innerHTML = [tarjetaConsumo(consumo), tarjetaVersiones(conexiones), tarjetaErrores(errores), tarjetaDatos(estado), tarjetaScript(estado)].join('');
}

/** Consumo del plan gratis: minutos de Apps Script (total y por tarea). Las lecturas de Firestore, en la consola. */
function tarjetaConsumo(c) {
  const consola = `https://console.firebase.google.com/project/${ES_PRUEBA ? 'ot-cuadrillas-prueba' : 'ot-cuadrillas'}/firestore/usage`;
  const pieFs = `<p class="chico">Lecturas y escrituras de la base: Google no deja consultarlas por programa en el plan gratis. Se ven en la
    <a href="${consola}" target="_blank" rel="noopener">consola de Firebase → Firestore → Uso ↗</a> (límite diario: 50.000 lecturas y 20.000 escrituras).</p>`;
  if (c && c.error) return `<section class="tarjeta"><h2>Consumo del plan gratis</h2><p class="error">${esc(c.error)}</p>${pieFs}</section>`;
  if (!c || !(c.script || c.errorScript)) return `<section class="tarjeta"><h2>Consumo del plan gratis</h2>
    <p>${punto('amarillo')} Todavía no llegó el consumo de Apps Script. Se ve acá cuando esté instalado <b>ConsumosPortal.gs</b>.</p>${pieFs}</section>`;
  const lim = (c.limites && c.limites.minutosScript) || 90;
  const s = c.script;
  if (!s) return `<section class="tarjeta"><h2>Consumo del plan gratis</h2><p class="error chico">Apps Script: ${esc(c.errorScript)}</p>${pieFs}</section>`;
  const pct = Math.min(100, Math.round(s.ult24 / lim * 100));
  const color = pct >= 90 ? '#B3261E' : pct >= 70 ? '#E8A33D' : '#17734A';
  const max = Math.max(1, ...(s.dias || []));
  const num = x => String(x).replace('.', ',');
  const tareas = (s.tareas || []).filter(t => t.min24 > 0 || t.min7 > 0);
  return `<section class="tarjeta"><h2>Consumo del plan gratis</h2>
    <p class="chico gris">Minutos de tareas automáticas de Apps Script. El plan gratis de Gmail permite ${lim} por día, para todos los scripts de tu cuenta juntos;
      si se pasan, las tareas se cortan con el error "Service using too much computer time" y quedan datos sin sincronizar. Revisado ${fechaHora(c.ms)} (${hace(c.ms)}).</p>
    ${pct >= 70 ? `<p class="nota">${punto(pct >= 100 ? 'rojo' : 'amarillo')} ${pct >= 100 ? 'Se pasó el límite diario: algunas tareas se están cortando.' : 'Se está acercando al límite diario.'} Abajo está qué tarea consume más.</p>` : ''}
    <div class="cons-fila">
      <div class="cons-cab"><b>Últimas 24 h</b><span>${num(s.ult24)} min de ${lim} min · <b style="color:${color}">${Math.round(s.ult24 / lim * 100)} %</b></span></div>
      <div class="cons-barra"><i style="width:${pct}%;background:${color}"></i></div>
      ${s.dias && s.dias.length ? `<div class="cons-dias" title="Últimos 7 días">${s.dias.map(v => `<i style="height:${Math.max(2, Math.round(v / max * 26))}px;${v > lim ? 'background:#B3261E;opacity:.8' : ''}" title="${num(v)} min"></i>`).join('')}<span class="chico gris">7 días</span></div>` : ''}
    </div>
    ${tareas.length ? `<div class="tabla-caja"><table class="tabla"><thead><tr><th>Tarea (función)</th><th>Minutos 24 h</th><th>Corridas 24 h</th><th>Promedio</th><th>Fallaron</th><th>Minutos 7 días</th></tr></thead><tbody>
      ${tareas.map(t => `<tr><td class="mono negrita">${esc(t.funcion)}</td><td><b>${num(t.min24)}</b> <span class="chico gris">(${Math.round(t.min24 / Math.max(s.ult24, 0.1) * 100)} %)</span></td>
        <td>${t.n24}</td><td>${t.n24 ? num(Math.round(t.min24 / t.n24 * 60)) + ' s' : '—'}</td><td>${t.fallas24 ? `<b class="texto-rojo">${t.fallas24}</b>` : '0'}</td><td>${num(t.min7)}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
    ${pieFs}
  </section>`;
}

function tarjetaVersiones(lista) {
  if (lista.error) return `<section class="tarjeta"><h2>Versión de cada usuario</h2><p class="error">${esc(lista.error)}</p></section>`;
  const viejos = lista.filter(c => compararVersion(c.version, VERSION_APP) < 0);
  return `<section class="tarjeta"><h2>Versión de cada usuario</h2>
    <p>${lista.length ? `<b>${lista.length - viejos.length}</b> de <b>${lista.length}</b> usuarios entraron con la versión actual (${esc(VERSION_APP)}).` : 'Todavía nadie entró con esta versión del portal.'}
      ${viejos.length ? `<br><span class="chico">A los que figuran en rojo se les actualiza sola la próxima vez que abran el portal; si siguen igual, que lo cierren y lo abran de nuevo.</span>` : ''}</p>
    ${lista.length ? `<div class="tabla-caja"><table class="tabla">
      <thead><tr><th>Usuario</th><th>Versión</th><th>Última vez</th><th>Navegador</th></tr></thead>
      <tbody>${lista.map(c => `<tr>
        <td>${esc(c.nombre || c.uid)}<br><span class="chico gris">${esc(c.rol || '')}</span></td>
        <td>${punto(compararVersion(c.version, VERSION_APP) < 0 ? 'rojo' : 'verde')} ${esc(c.version || '—')}</td>
        <td class="nowrap">${fechaHora(c.ms)}<br><span class="chico gris">${hace(c.ms)}</span></td>
        <td class="chico">${esc(c.navegador || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>`;
}

function tarjetaErrores(lista) {
  if (lista.error) return `<section class="tarjeta"><h2>Errores</h2><p class="error">${esc(lista.error)}</p></section>`;
  const semana = lista.filter(e => Date.now() - e.ms < 7 * DIA);
  const porPantalla = {};
  semana.forEach(e => { const k = (e.pantalla || '#/').split('/').slice(0, 3).join('/'); porPantalla[k] = (porPantalla[k] || 0) + 1; });
  const top = Object.entries(porPantalla).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<section class="tarjeta"><h2>Errores</h2>
    <p>${punto(semana.length ? (semana.length > 10 ? 'rojo' : 'amarillo') : 'verde')}
      <b>${semana.length}</b> en los últimos 7 días · ${lista.length} en total · de ${new Set(semana.map(e => e.uid)).size} usuario(s).</p>
    ${top.length ? `<p class="chico">Dónde más: ${top.map(([k, n]) => `${esc(k)} (${n})`).join(' · ')}</p>` : ''}
    <a class="btn btn-secundario btn-chico" href="#/sup/errores">Ver los errores</a></section>`;
}

function tarjetaDatos(estado) {
  if (estado.error) return '';
  return `<section class="tarjeta"><h2>Datos que trae el Apps Script</h2>
    <p class="chico gris">Última vez que cambió cada dato en el portal. Si una planilla no tuvo cambios, es normal que pase un tiempo.</p>
    <div class="tabla-caja"><table class="tabla"><thead><tr><th>Dato</th><th>Último cambio</th></tr></thead><tbody>
    ${estado.datos.map(d => `<tr><td>${esc(d.nombre)}</td><td>${!d.existe ? '<span class="gris">sin datos</span>' : !d.ms ? '<span class="gris">cargado (sin fecha)</span>' : `${punto(luz(d.ms, 72, 24 * 14))} ${fechaHora(d.ms)} <span class="chico gris">(${hace(d.ms)})</span>`}</td></tr>`).join('')}
    </tbody></table></div></section>`;
}

function tarjetaScript(estado) {
  if (estado.error) return `<section class="tarjeta"><h2>Apps Script</h2><p class="error">${esc(estado.error)}</p></section>`;
  const s = estado.script;
  const consola = `https://console.firebase.google.com/project/${ES_PRUEBA ? 'ot-cuadrillas-prueba' : 'ot-cuadrillas'}/usage`;
  if (!s) return `<section class="tarjeta"><h2>Apps Script</h2>
    <p>${punto('amarillo')} Todavía no llegó el estado del Apps Script. Se ve acá cuando esté instalado <b>PanelTecnico.gs</b> en APP_Poda.</p>
    <p class="chico"><a href="${consola}" target="_blank" rel="noopener">Lecturas y escrituras de Firebase (consola)</a></p></section>`;
  const copia = s.copia || null;
  const msCopia = copia && copia.fecha ? new Date(copia.fecha + 'T03:00:00-03:00').getTime() : 0;
  return `<section class="tarjeta"><h2>Apps Script (APP_Poda)</h2>
    <p>${punto(luz(s.ms, 2, 6))} Última revisión del script: <b>${fechaHora(s.ms)}</b> <span class="chico gris">(${hace(s.ms)})</span></p>
    <p>${punto(copia ? luz(msCopia, 30, 54) : 'rojo')} Última copia de seguridad: ${copia ? `<b>${esc(copia.fecha)}</b> · ${esc(String(copia.total || ''))} documentos` : 'sin datos'}</p>
    ${s.disparadores ? `<p class="chico">Tareas automáticas activas: ${s.disparadores.map(d => esc(d)).join(' · ')}</p>` : ''}
    ${(s.hojas || []).map(h => `<details class="chico"><summary>Hoja ${esc(h.nombre)}${h.filas && h.filas.length ? '' : ' (no está o está vacía)'}</summary>
      ${(h.filas || []).length ? `<table class="tabla"><tbody>${h.filas.map(f => `<tr><td>${esc(f.c)}</td><td>${esc(f.v)}</td></tr>`).join('')}</tbody></table>` : ''}</details>`).join('')}
    <p class="chico"><a href="${consola}" target="_blank" rel="noopener">Lecturas y escrituras de Firebase (consola)</a></p></section>`;
}

export { supTecnico, pintarTecnico };
