// Controles del proyecto: errores fáciles de cometer al publicar una versión nueva.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const leer = f => readFileSync(join(raiz, f), 'utf8');
const sw = leer('sw.js');
const config = leer('js/config.js');

describe('Publicación', () => {
  test('la versión del portal coincide con la del caché del celular (si no, los teléfonos no se actualizan)', () => {
    const app = (config.match(/VERSION_APP\s*=\s*'([^']+)'/) || [])[1];
    const cache = (sw.match(/VERSION\s*=\s*'cuadrillas-v([^']+)'/) || [])[1];
    assert.ok(app, 'no se encontró VERSION_APP en js/config.js');
    assert.equal(cache, app, `sw.js dice ${cache} y config.js dice ${app}`);
  });

  test('todos los archivos de js/ están en la lista de precarga (para que abra sin señal)', () => {
    const lista = (sw.match(/const APP = \[([\s\S]*?)\];/) || [])[1] || '';
    const faltan = readdirSync(join(raiz, 'js')).filter(f => f.endsWith('.js') && !lista.includes(`'./js/${f}'`));
    assert.deepEqual(faltan, [], 'agregá a sw.js: ' + faltan.join(', '));
  });

  test('todo lo que precarga el sw.js existe', () => {
    const lista = (sw.match(/const APP = \[([\s\S]*?)\];/) || [])[1] || '';
    const rutas = [...lista.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
    const faltan = rutas.filter(r => !existsSync(join(raiz, r)));
    assert.deepEqual(faltan, []);
  });

  test('los import entre archivos del portal apuntan a archivos que existen', () => {
    const faltan = [];
    for (const f of readdirSync(join(raiz, 'js')).filter(f => f.endsWith('.js'))) {
      for (const m of leer('js/' + f).matchAll(/(?:import|from)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
        if (!existsSync(join(raiz, 'js', m[1]))) faltan.push(`${f} → ${m[1]}`);
      }
    }
    assert.deepEqual(faltan, []);
  });

  test('index.html aplica el tema antes de cargar (sin parpadeo en modo oscuro)', () => {
    assert.match(leer('index.html'), /dataset\.tema/);
  });
});

describe('Entorno de prueba', () => {
  test('la dirección de prueba usa la base de prueba y la real usa la real', async () => {
    const cargar = async ruta => {
      globalThis.location = { pathname: ruta };
      return import('../js/config.js?ruta=' + encodeURIComponent(ruta));
    };
    const real = await cargar('/ot-cuadrillas/');
    const prueba = await cargar('/ot-cuadrillas-prueba/');
    delete globalThis.location;
    assert.equal(real.ES_PRUEBA, false);
    assert.equal(real.firebaseConfig.projectId, 'ot-cuadrillas');
    assert.ok(real.URL_ADMIN_USUARIOS.startsWith('https://script.google.com/'));
    assert.equal(prueba.ES_PRUEBA, true);
    assert.equal(prueba.firebaseConfig.projectId, 'ot-cuadrillas-prueba');
    assert.equal(prueba.URL_ADMIN_USUARIOS, '', 'en prueba no se llama al Apps Script real');
  });
});
