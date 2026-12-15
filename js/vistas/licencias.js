// Licencias y recierres: el tablero de licencias (antes solo en el Apps Script) como sección del panel.
// La página licencias/index.html dibuja el tablero con d3; los datos los entrega el Apps Script del
// tablero (?datos=1) y las trazas salen de data/geo.json. Se muestra en un marco del mismo sitio,
// que toma el tema del portal y el alto de su contenido.
import { panelMain } from './gestion.js';
import { URL_TABLERO_LICENCIAS } from '../config.js';

function supLicencias() {
  panelMain(`
    <div class="panel-cab"><div><h1>Licencias y recierres</h1>
      <p class="gris">Mapa de calor por línea de las licencias (planilla "Licencias para Analisis V2") y de los recierres (EPEC Alertas).</p></div>
      <a class="btn btn-secundario" href="${URL_TABLERO_LICENCIAS}" target="_blank" rel="noopener">Abrir el tablero anterior ↗</a></div>
    <iframe class="licencias-marco" src="licencias/index.html" title="Tablero de licencias y recierres"></iframe>`);
}

export { supLicencias };
