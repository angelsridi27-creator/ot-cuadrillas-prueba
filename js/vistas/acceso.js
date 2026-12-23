// Ingreso, carga y usuario sin perfil.
import { VERSION_APP, TITULO_APP, FIRMA, URL_APP_PODA } from '../config.js';
import { esc, render, icono } from '../nucleo.js';

// ---------------- Vistas: acceso ----------------

function vistaCargando(msg = 'Cargando…') {
  render(`<div class="centro"><div class="spinner" aria-hidden="true"></div><p>${esc(msg)}</p></div>`);
}

function vistaLogin(error = '') {
  render(`
  <div class="login">
    <div class="login-marca"><span class="marca-chica">EPEC · Redes de Alta Tensión</span><h1>${TITULO_APP}</h1><span class="firma">${FIRMA}</span></div>
    <form class="tarjeta login-form" data-form="login" novalidate>
      <label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="ej.: rojo.g"></label>
      <label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
      ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primario btn-grande" type="submit">Ingresar</button>
      <p class="nota">La primera vez necesitás señal para ingresar. Después la app funciona sin conexión.</p>
    </form>
    <p class="version">v${VERSION_APP}</p>
  </div>`);
}

function vistaInspector() {
  render(`
  <div class="centro">
    <h1>Usuario de inspección de poda</h1>
    <p>Este usuario es para la app de certificación de poda, no para las OT de cuadrillas.</p>
    <button class="btn" data-accion="salir">${icono.salir} Salir</button>
  </div>`);
}

function vistaEmpresa() {
  render(`
  <div class="centro">
    <h1>Usuario de empresa privada</h1>
    <p>Este usuario es para consultar el estado de los vanos en la app de poda.</p>
    <a class="btn btn-primario" href="${esc(URL_APP_PODA)}">Abrir la app de poda</a>
    <button class="btn" data-accion="salir">${icono.salir} Salir</button>
  </div>`);
}

function vistaSinPerfil(inactivo = false) {
  render(`
  <div class="centro">
    <h1>${inactivo ? 'Usuario desactivado' : 'Usuario sin permisos'}</h1>
    <p>${inactivo ? 'Tu usuario fue desactivado.' : 'Tu usuario todavía no tiene una cuadrilla asignada.'} Pedile al supervisor que lo revise.</p>
    <button class="btn" data-accion="salir">${icono.salir} Salir</button>
  </div>`);
}

export { vistaCargando, vistaLogin, vistaInspector, vistaEmpresa, vistaSinPerfil };
