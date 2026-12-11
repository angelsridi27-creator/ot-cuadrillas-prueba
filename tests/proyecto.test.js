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

describe('Datos de demostración', () => {
  const demo = JSON.parse(leer('data/demo.json'));
  test('solo usa colecciones que la carga sabe borrar', () => {
    const db = leer('js/db.js');
    const lista = (db.match(/COLECCIONES_DEMO = \[([\s\S]*?)\]/) || [])[1] || '';
    const fuera = Object.keys(demo).filter(c => c !== 'usuarios' && !lista.includes(`'${c}'`));
    assert.deepEqual(fuera, []);
  });
  test('no trae nombres reales del inventario ni del relevamiento', () => {
    const texto = JSON.stringify(demo);
    const reales = ['Serna', 'Ludueña', 'Rodas', 'Coria', 'Juarez', 'Nieva', 'Gazzia', 'Quiroga', 'Maldonado', 'Petitti', 'Giordani'];
    assert.deepEqual(reales.filter(n => texto.includes(n)), []);
    // Lo mismo para el simulador de las pruebas de pantalla, que también es público
    const sim = readdirSync(new URL('./pantalla/simulador/', import.meta.url)).concat('../prueba_pantallas.py')
      .map(f => leer('tests/pantalla/simulador/' + f)).join('\n');
    assert.deepEqual(reales.filter(n => sim.includes(n)), []);
  });
  test('la carga se niega fuera del entorno de prueba', () => {
    assert.match(leer('js/db.js'), /function soloPrueba\(\) \{\s*if \(!ES_PRUEBA \|\| firebaseConfig\.projectId !== 'ot-cuadrillas-prueba'\)/);
  });
});
