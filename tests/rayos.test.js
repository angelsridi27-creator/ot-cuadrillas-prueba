// Rayos del satélite: nombres de los archivos, distancias y resumen por línea.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rayos.js';

describe('rayos', () => {
  test('carpeta, clave y hora salen del momento (día del año, UTC)', () => {
    const t = Date.UTC(2026, 11, 23, 0, 38, 20);
    assert.equal(R.carpeta(t), 'GLM-L2-LCFA/2026/357/00/');
    assert.equal(R.claveDesde(t), 'GLM-L2-LCFA/2026/357/00/OR_GLM-L2-LCFA_G19_s2026357003820');
    assert.equal(R.horaDeClave('GLM-L2-LCFA/2026/357/00/OR_GLM-L2-LCFA_G19_s20263570038200_e20263570038400_c20263570038418.nc'), t);
    assert.equal(R.carpeta(Date.UTC(2027, 0, 1, 5)), 'GLM-L2-LCFA/2027/001/05/');
    assert.equal(R.horaDeClave('otra cosa'), 0);
  });
  test('ajustes: por defecto 10 km y 15 min, siempre dentro de los límites', () => {
    assert.deepEqual(R.ajustesRayos(null), { km: 10, min: 15 });
    assert.deepEqual(R.ajustesRayos({ km: '5', min: 30 }), { km: 5, min: 30 });
    assert.deepEqual(R.ajustesRayos({ km: 900, min: -3 }), { km: 50, min: 5 });
    assert.deepEqual(R.ajustesRayos({ km: 'x', min: '' }), { km: 10, min: 15 });
  });
  test('distancia a la traza, no a sus vértices', () => {
    const g = [[[-64, -32], [-63, -32]]];
    assert.ok(Math.abs(R.distanciaKm(-32.05, -63.5, g) - 5.56) < 0.05);
    assert.ok(Math.abs(R.distanciaKm(-32, -64.1, g) - 9.43) < 0.05);
  });
  test('cuenta las cercanas y se queda con la última', () => {
    const cerca = R.buscadorDeLineas([[[[-64, -32], [-63, -32]]], [[[-64, -34], [-63, -34]]]], 10);
    const r = [[-32.02, -63.5, 1], [-32.08, -63.2, 3], [-32.01, -63.4, 2], [-33, -63.5, 4]].map(([lat, lon, t]) => ({ lat, lon, t, cerca: cerca(lat, lon) }));
    const m = R.resumenPorLinea(r);
    assert.equal(R.buscadorDeLineas([[[[-64, -32], [-63, -32]]]], 40)(-32.3, -63.5).length, 1);
    assert.equal(m.size, 1);
    assert.equal(m.get(0).n, 3); assert.equal(m.get(0).t, 3); assert.ok(Math.abs(m.get(0).km - 8.9) < 0.1);
  });
});
