// Pruebas de las Novedades (js/novedades.js): que cada versión publicada tenga su entrada y que cada uno vea lo suyo.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NOVEDADES, novedadesPara, novedadesNuevas, tipoLector } from '../js/novedades.js';
import { compararVersion } from '../js/logica.js';

const config = readFileSync(new URL('../js/config.js', import.meta.url), 'utf8');
const VERSION_APP = (config.match(/const VERSION_APP\s*=\s*'([^']+)'/) || [])[1];

describe('Novedades: registro de cambios', () => {
  test('la primera entrada es la versión que se está publicando (si no, falta escribir qué trae)', () => {
    assert.equal(NOVEDADES[0].version, VERSION_APP, `agregá arriba de todo en js/novedades.js la entrada de la v${VERSION_APP}`);
  });

  test('si la versión trae algo para los demás, se les avisa (AVISAR_VERSION_APP al día)', () => {
    const avisar = (config.match(/VERSION_APP\s*=\s*'([^']+)'/) || [])[1];   // el primero, igual que js/version.js
    assert.ok(compararVersion(avisar, VERSION_APP) <= 0, 'AVISAR_VERSION_APP no puede ser mayor que VERSION_APP');
    const ultima = NOVEDADES.find(v => v.cambios.some(c => c.para !== 'admin'));
    assert.ok(compararVersion(avisar, ultima.version) >= 0, `subí AVISAR_VERSION_APP en js/config.js a ${ultima.version}`);
  });

  test('las versiones van de la más nueva a la más vieja, sin repetirse', () => {
    for (let i = 1; i < NOVEDADES.length; i++) {
      assert.ok(compararVersion(NOVEDADES[i - 1].version, NOVEDADES[i].version) > 0,
        `${NOVEDADES[i - 1].version} debería ser mayor que ${NOVEDADES[i].version}`);
    }
  });

  test('cada versión tiene nombre, fecha válida y al menos un cambio para alguien conocido', () => {
    for (const v of NOVEDADES) {
      assert.match(v.version, /^\d+\.\d+\.\d+$/);
      assert.ok(v.nombre && v.nombre.trim(), `la v${v.version} no tiene nombre`);
      assert.match(v.fecha, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(!isNaN(new Date(v.fecha)), `fecha inválida en v${v.version}`);
      assert.ok(v.cambios.length, `la v${v.version} no tiene cambios`);
      for (const c of v.cambios) {
        assert.ok(['todos', 'sup', 'admin'].includes(c.para), `"para" desconocido en v${v.version}: ${c.para}`);
        assert.ok(c.txt && c.txt.trim());
      }
    }
  });

  test('las fechas no retroceden', () => {
    for (let i = 1; i < NOVEDADES.length; i++) assert.ok(NOVEDADES[i - 1].fecha >= NOVEDADES[i].fecha, `fecha de v${NOVEDADES[i - 1].version}`);
  });
});

describe('Novedades: quién ve qué', () => {
  const lista = [
    { version: '2.0.0', fecha: '2030-01-02', nombre: 'B', cambios: [{ para: 'admin', txt: 'técnico' }] },
    { version: '1.9.0', fecha: '2030-01-01', nombre: 'A', cambios: [{ para: 'todos', txt: 'para todos' }, { para: 'sup', txt: 'para supervisores' }] }
  ];

  test('tipo de lector', () => {
    assert.equal(tipoLector({ dueno: true, sup: true }), 'admin');
    assert.equal(tipoLector({ dueno: false, sup: true }), 'sup');
    assert.equal(tipoLector({ dueno: false, sup: false }), 'todos');
  });

  test('la cuadrilla no ve lo de supervisores ni lo técnico; una versión sin nada para ella no aparece', () => {
    const r = novedadesPara('todos', lista);
    assert.deepEqual(r.map(v => v.version), ['1.9.0']);
    assert.deepEqual(r[0].cambios.map(c => c.txt), ['para todos']);
  });

  test('el supervisor ve lo de todos y lo suyo; el administrador ve todo', () => {
    assert.deepEqual(novedadesPara('sup', lista).flatMap(v => v.cambios.map(c => c.txt)), ['para todos', 'para supervisores']);
    assert.equal(novedadesPara('admin', lista).flatMap(v => v.cambios).length, 3);
  });

  test('nuevas: solo lo posterior a la última versión vista; sin dato todavía, nada', () => {
    assert.deepEqual(novedadesNuevas('1.8.5', 'admin', lista).map(v => v.version), ['2.0.0', '1.9.0']);
    assert.deepEqual(novedadesNuevas('1.9.0', 'admin', lista).map(v => v.version), ['2.0.0']);
    assert.deepEqual(novedadesNuevas('1.9.0', 'sup', lista), []);
    assert.deepEqual(novedadesNuevas(null, 'admin', lista), []);
  });
});
