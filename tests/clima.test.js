// Clima sobre las líneas: lectura del pronóstico, interpolación y peor valor de cada traza.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../js/clima.js';

const N = C.GRILLA.nx * C.GRILLA.ny + C.LEJOS.nx * C.LEJOS.ny;
/** Respuesta como la de Open-Meteo: f(punto, hora) → datos */
const respuesta = (horas, f) => Array.from({ length: N }, (_, p) => {
  const x = Array.from({ length: horas }, (_, h) => ({ t: 20, l: 0, c: 1, v: 10, d: 0, g: 20, ...f(p, h) }));
  return { hourly: { time: x.map((_, h) => 1000000 + h * 3600), temperature_2m: x.map(a => a.t), precipitation: x.map(a => a.l), weather_code: x.map(a => a.c),
    wind_speed_10m: x.map(a => a.v), wind_direction_10m: x.map(a => a.d), wind_gusts_10m: x.map(a => a.g) } };
});

describe('clima', () => {
  test('el pedido lleva todos los puntos y entra en una dirección', () => {
    const u = C.urlClima();
    assert.equal(new URL(u).searchParams.get('latitude').split(',').length, N);
    assert.equal(new URL(u).searchParams.get('longitude').split(',').length, N);
    assert.ok(u.length < 4000, String(u.length));
  });
  test('la grilla cubre todas las líneas', () => {
    const g = C.GRILLA, geo = JSON.parse(readFileSync(new URL('../data/geo.json', import.meta.url), 'utf8'));
    for (const l of geo.lines) for (const p of C.muestrasDe(l.g)) {
      assert.ok(p[0] >= g.lon0 && p[0] <= g.lon0 + g.paso * (g.nx - 1) && p[1] >= g.lat0 && p[1] <= g.lat0 + g.paso * (g.ny - 1), l.n + ' ' + p);
    }
  });
  test('viento: del norte va hacia el sur; del oeste, hacia el este', () => {
    const d = C.leerClima(respuesta(2, (p, h) => ({ d: h ? 270 : 0 })));
    assert.equal(d.v[0][0], -10); assert.equal(d.u[0][0], 0);
    assert.equal(d.u[1][0], 10); assert.equal(d.v[1][0], 0);
  });
  test('interpola entre puntos y afuera usa el borde', () => {
    const { lon0, lat0, paso, nx } = C.GRILLA, v = Array.from({ length: N }, (_, k) => k % nx);
    assert.ok(Math.abs(C.valorEn(v, lon0 + paso * 2.5, lat0 + paso) - 2.5) < 1e-9);
    assert.equal(C.valorEn(v, -90, -32), 0); assert.equal(C.valorEn(v, 0, -10), nx - 1);
  });
  test('el fondo usa el detalle en la provincia y la otra grilla lejos', () => {
    const v = Array.from({ length: N }, (_, k) => k < C.LEJOS.desde ? 1 : 5);
    assert.equal(C.valorCampo(v, -64, -32), 1); assert.equal(C.valorCampo(v, -70, -32), 5);
    const m = C.valorCampo(v, C.GRILLA.lon0 + 0.3, -32); assert.ok(m > 1 && m < 5);
  });
  test('línea: toma el peor punto; lo que viene junta las horas seguidas', () => {
    const { lon0, lat0, paso, nx } = C.GRILLA, foco = 5 * nx + 5;
    const d = C.leerClima(respuesta(6, (p, h) => p === foco && h >= 2 && h <= 3 ? { g: 80, c: 95 } : {}));
    const m = C.muestrasDe([[[lon0 + paso * 3, lat0 + paso * 5], [lon0 + paso * 5, lat0 + paso * 5]]]);
    assert.deepEqual(C.climaDeLinea(d, m, 0), { raf: 20, tor: false, llu: 0, tmp: 20 });
    assert.equal(C.climaDeLinea(d, m, 2).raf, 80); assert.equal(C.climaDeLinea(d, m, 2).tor, true);
    const q = C.loQueViene(d, m, 0);
    assert.deepEqual(q.max, { v: 80, h: 2 }); assert.deepEqual(q.tormentas, [[2, 3]]);
  });
  test('un dato que falta repite el anterior; una respuesta incompleta avisa', () => {
    const r = respuesta(3, () => ({ g: 33 })); r[0].hourly.wind_gusts_10m[2] = null;
    assert.equal(C.leerClima(r).raf[2][0], 33);
    assert.throws(() => C.leerClima([]), /incompleto/);
  });
  test('hora actual, colores y nombres', () => {
    const d = { t: [0, 3600, 7200] };
    assert.equal(C.pasoActual(d, 3700 * 1000), 1); assert.equal(C.pasoActual(d, 9e9), 2);
    assert.deepEqual(C.colorDe('raf', -5), C.CAPAS.raf.colores[0]); assert.deepEqual(C.colorDe('raf', 500), C.CAPAS.raf.colores.at(-1));
    assert.equal(C.nombreCorto('LAT 132 kV E.T. JARDIN - E.T. PILAR TRAMO 1 (SUBT.)'), 'Jardin – Pilar');
    assert.equal(C.nombreCorto('LAT 132 kV E.T. LAS FERIAS - E.T. MARANZANA II'), 'Las Ferias – Maranzana II');
  });
});
