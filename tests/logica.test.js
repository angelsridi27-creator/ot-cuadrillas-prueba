// Pruebas de la lógica del portal (js/logica.js): cálculos que, si fallan, muestran un dato equivocado sin que nadie lo note.
// Se corren con:  npm test   (o  node --test tests/*.test.js)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logica.js';

describe('OT: categorías y textos', () => {
  test('la categoría del relevamiento va a la fila correcta de la OT', () => {
    assert.equal(L.categoriaOT('Poda'), 'PODA');
    assert.equal(L.categoriaOT('poda peligrosa'), 'PODA');
    assert.equal(L.categoriaOT('Nido'), 'NIDO');
    assert.equal(L.categoriaOT('Aisladores'), 'AISLADORES');
    assert.equal(L.categoriaOT('HDG'), 'HILO DE GUARDIA');
    assert.equal(L.categoriaOT('PAT'), 'PUESTA A TIERRA');
    assert.equal(L.categoriaOT('Punto caliente'), 'OTROS');
    assert.equal(L.categoriaOT(''), 'OTROS');
  });
  test('en "Otros" se antepone la categoría original, sin repetirla', () => {
    assert.equal(L.textoInicialOT('Punto caliente', 'grampa'), 'Punto caliente: grampa');
    assert.equal(L.textoInicialOT('Punto caliente', 'Punto caliente en grampa'), 'Punto caliente en grampa');
    assert.equal(L.textoInicialOT('Fenómeno Meteorológico (Viento)', 'rama caída'), 'Viento: rama caída');
    assert.equal(L.textoInicialOT('Poda', 'rama cerca'), 'rama cerca');
  });
  test('los reclamos que solo marcan ubicación o dicen "sin observaciones" no van a la OT', () => {
    assert.equal(L.excluidoDeOT({ observacion: 'Sin observaciones.' }), true);
    assert.equal(L.excluidoDeOT({ observacion: 'Ubicación salida desde MSU' }), true);
    assert.equal(L.excluidoDeOT({ observacion: 'ubicacion' }), true);
    assert.equal(L.excluidoDeOT({ observacion: 'Poda cerca de conductor' }), false);
  });
  test('fechas del relevamiento y texto del relevador', () => {
    assert.equal(L.fechaRelevISO('9/6/2026'), '2026-06-09');
    assert.equal(L.fechaRelevISO('20/10/26'), '2026-10-20');
    assert.equal(L.fechaRelevISO('cualquier cosa'), '');
    assert.equal(L.textoRelevamiento([
      { responsable: 'Juarez P.', fecha: '20/10/2026' },
      { responsable: 'Rodas J.', fecha: '3/2/2026' }
    ]), 'Juarez P. (20/10/2026)');
    assert.equal(L.textoRelevamiento([]), '');
  });
  test('código de línea: primero el de la planilla, después el último usado', () => {
    const config = { codigosOT: { [L.claveLinea('Malagueño - Alta Gracia')]: '0055' }, codigosLinea: { 'Otra': '0018' } };
    assert.equal(L.claveLinea('Malagueño - Alta Gracia'), 'MALAGUENOALTAGRACIA');
    assert.equal(L.codigoDeLinea(config, 'Malagueño - Alta Gracia'), '0055');
    assert.equal(L.codigoDeLinea(config, 'Otra'), '0018');
    assert.equal(L.codigoDeLinea(config, 'Nueva'), '');
  });
  test('orden natural de piquetes', () => {
    const p = ['166-167RT', '19/20', 'sin número', '8/10rt', '19/21'];
    assert.deepEqual([...p].sort(L.compararPiquetes), ['8/10rt', '19/20', '19/21', '166-167RT', 'sin número']);
  });
  test('número de OT NNNN-MM-AA', () => {
    assert.equal(L.formatoNroOT(55, new Date('2026-08-15T15:00:00Z')), '0055-08-26');
    assert.equal(L.secuenciaDeNro('0055-08-26'), 55);
    assert.equal(L.secuenciaDeNro('basura'), 0);
  });
  test('las categorías se agrupan en el orden del formulario', () => {
    const g = L.agruparPorCategoria([{ categoria: 'Nido' }, { categoria: 'Poda' }, { fila: 'OTROS' }, { categoria: 'raro' }]);
    assert.deepEqual(g.map(x => x.nombre), L.CATEGORIAS_OT);
    assert.equal(g[0].items.length, 1);
    assert.equal(g.find(x => x.nombre === 'OTROS').items.length, 2);
  });
});

describe('OT: fechas de ejecución (jornadas)', () => {
  test('fechas con menos de 3 días libres son el mismo período', () => {
    const j = L.jornadasDeOT({ a: { fecha: '2026-11-24' }, b: { fecha: '2026-11-25' }, c: { fecha: '2026-11-28' }, d: { fecha: '2026-12-10' } });
    assert.equal(j.length, 2);
    assert.deepEqual(j[0].fechas, ['2026-11-24', '2026-11-25', '2026-11-28']);
    assert.equal(j[0].texto, '24-25 y 28/11/2026');
    assert.equal(j[1].texto, '10/12/2026');
    assert.equal(j[0].color, L.COLORES_DEFECTO[0]);
  });
  test('un trabajo "en proceso" conserva su período', () => {
    const j = L.jornadasDeOT({ a: { estado: 'proceso', proceso: { fecha: '2026-10-01' } } });
    assert.equal(j.length, 1);
    assert.equal(j[0].fecha, '2026-10-01');
  });
  test('desde el sexto período se marca como excedido (el formulario tiene 5 casilleros)', () => {
    const marcas = {};
    ['01', '10', '20'].forEach((d, i) => { marcas['a' + i] = { fecha: `2026-01-${d}` }; marcas['b' + i] = { fecha: `2026-02-${d}` }; });
    const j = L.jornadasDeOT(marcas);
    assert.equal(j.length, 6);
    assert.equal(j[4].excedida, false);
    assert.equal(j[5].excedida, true);
  });
  test('texto de un período', () => {
    assert.equal(L.textoPeriodo(['2026-11-24']), '24/11/2026');
    assert.equal(L.textoPeriodo(['2026-11-24', '2026-11-25', '2026-11-26']), '24-26/11/2026');
    assert.equal(L.textoPeriodo(['2026-10-27', '2026-10-30']), '27 y 30/10/2026');
    assert.equal(L.textoPeriodo(['2026-11-30', '2026-12-01', '2026-12-02']), '30/11-02/12/2026');
    assert.equal(L.textoPeriodo(['2026-12-30', '2027-01-02']), '30/12/2026 y 02/01/2027');
    assert.equal(L.textoPeriodo([]), '');
  });
  test('período de una fecha', () => {
    const j = L.jornadasDeOT({ a: { fecha: '2026-11-24' }, b: { fecha: '2026-11-25' } });
    assert.equal(L.jornadaDeFecha(j, '2026-11-25').n, 1);
    assert.equal(L.jornadaDeFecha(j, '2026-12-25'), null);
  });
});

describe('OT: avance y poda privada', () => {
  const ot = {
    items: [{ rid: 'r1' }, { rid: 'r2' }, { rid: 'r3' }, { rid: 'r4' }],
    marcas: { r1: { fecha: '2026-11-24' }, r2: { estado: 'proceso' } },
    prioritarios: { r3: true, r4: true },
    privados: { r4: { empresa: 'Efus', fecha: '2026-05-10' } }
  };
  test('cuenta hechos, en proceso, privados y prioritarios pendientes', () => {
    L.activarPrivados(true);
    assert.deepEqual(L.avanceOT(ot), { total: 4, hechos: 1, privados: 1, enProceso: 1, prioPendientes: 1, pct: 50 });
  });
  test('con la poda privada apagada no cuenta como hecha', () => {
    L.activarPrivados(false);
    const a = L.avanceOT(ot);
    L.activarPrivados(true);
    assert.equal(a.privados, 0);
    assert.equal(a.prioPendientes, 2);
    assert.equal(a.pct, 25);
  });
  test('una OT vacía tiene 0 %', () => {
    assert.equal(L.avanceOT({}).pct, 0);
  });
  test('leyenda de poda privada y aviso de conflicto', () => {
    assert.equal(L.resumenPrivados(ot).leyenda, 'PODA EMPRESA PRIVADA - EFUS MAYO 2026');
    assert.equal(L.resumenPrivados(ot).conflicto, false);
    const dos = { privados: { a: { empresa: 'Efus', fecha: '2026-05-10' }, b: { empresa: 'Otra', fecha: '2026-06-01' } } };
    assert.equal(L.resumenPrivados(dos).conflicto, true);
    assert.equal(L.resumenPrivados({}).hay, false);
  });
  test('estado de una marca', () => {
    assert.equal(L.estadoMarca(null), 'pendiente');
    assert.equal(L.estadoMarca({ estado: 'proceso' }), 'proceso');
    assert.equal(L.estadoMarca({ fecha: '2026-01-01' }), 'realizado');
  });
});

describe('Permisos', () => {
  test('por defecto un supervisor ve todo, salvo lo oculto', () => {
    assert.equal(L.puedeVer({}, 'inventario', false), true);
    assert.equal(L.puedeVer({ permisos: { ocultos: ['inventario'] } }, 'inventario', false), false);
  });
  test('"Emitir remitos" hay que habilitarlo uno por uno', () => {
    assert.equal(L.puedeVer({}, 'remitos', false), false);
    assert.equal(L.puedeVer({ permisos: { ocultos: [] } }, 'remitos', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['remitos'] } }, 'remitos', false), true);
    // Remitos históricos (nombres de personas) también se habilita uno por uno
    assert.equal(L.puedeVer({}, 'remitosHist', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['remitosHist'] } }, 'remitosHist', false), true);
    assert.equal(L.puedeVer({}, 'remitosHist', true), true);
  });
  test('licencias del personal: ver y cargar se habilitan uno por uno; quien carga también ve', () => {
    assert.equal(L.puedeVer({}, 'francos', false), false);
    assert.equal(L.puedeVer({}, 'francosCargar', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['francos'] } }, 'francos', false), true);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['francos'] } }, 'francosCargar', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['francosCargar'] } }, 'francos', false), true);
    assert.equal(L.puedeVer({}, 'francosCargar', true), true);
    // Cargar licencias y francos: por ahora solo el administrador, aunque se lo hayan habilitado a alguien
    assert.equal(L.puedeVer({ permisos: { habilitados: ['francosCargar'] } }, 'francosCargar', false), false);
  });
  test('app de perfilado: oculta salvo para el administrador o quien la tenga habilitada', () => {
    assert.equal(L.puedeVer({}, 'appPerfilado', false), false);
    assert.equal(L.puedeVer({ perfilado: true }, 'appPerfilado', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['appPerfilado'] } }, 'appPerfilado', false), true);
    assert.equal(L.puedeVer({}, 'appPerfilado', true), true);
  });

  test('app de perfilado: el campo viejo cuenta como permiso y cada rol ve los suyos', () => {
    assert.deepEqual(L.habilitadosDe({ perfilado: true }), ['appPerfilado']);
    assert.deepEqual(L.habilitadosDe({ perfilado: true, permisos: { habilitados: ['clima', 'appPerfilado'] } }), ['clima', 'appPerfilado']);
    assert.deepEqual(L.habilitadosDe({}), []);
    assert.equal(L.permisosDeRol('supervisor'), L.PERMISOS_PANEL);
    assert.deepEqual(L.permisosDeRol('operario').flatMap(g => g.items.map(i => i[0])), ['appPerfilado']);
    assert.deepEqual(L.permisosDeRol('empresa'), []);
  });
  test('el administrador ve todo', () => {
    assert.equal(L.puedeVer({ permisos: { ocultos: ['inventario'] } }, 'inventario', true), true);
    assert.equal(L.puedeVer({}, 'remitos', true), true);
  });
  test('todas las claves de permisos son únicas', () => {
    const claves = L.PERMISOS_PANEL.flatMap(g => g.items.map(([k]) => k));
    assert.equal(new Set(claves).size, claves.length);
    L.PERMISOS_OPT_IN.forEach(k => assert.ok(claves.includes(k), `falta ${k} en PERMISOS_PANEL`));
  });
  test('planillas ocultas por id o por link', () => {
    const perfil = { permisos: { planillasOcultas: ['p1', 'https://x'] } };
    assert.equal(L.puedeVerPlanilla(perfil, { id: 'p1' }, false), false);
    assert.equal(L.puedeVerPlanilla(perfil, { id: 'p2', url: 'https://x' }, false), false);
    assert.equal(L.puedeVerPlanilla(perfil, { id: 'p3' }, false), true);
  });
});

describe('Poda', () => {
  const tramos = [
    { lineaId: 1, linea: 'L1', zona: 'SUR', tramo: 2, vanos: { a: { estado: 'Certificado', fecha: '2026-05-01' }, b: { estado: 'Poda Muy Cerca', o: 2 }, c: { estado: 'Poda Cerca', o: 1 }, d: { estado: 'Certificado', activo: false } } },
    { lineaId: 1, linea: 'L1', zona: 'SUR', tramo: 1, vanos: { e: { estado: 'Pendiente Certificacion' }, f: { estado: 'raro' } } },
    { categoria: 'limpieza', linea: 'L1', vanos: { g: { estado: 'Certificado' } } }
  ];
  test('avance de certificación por línea (sin limpieza ni vanos inactivos)', () => {
    const [l] = L.avancePorLinea(tramos);
    assert.equal(l.total, 5, '3 vanos activos del tramo 2 + 2 del tramo 1 (el estado desconocido cuenta como pendiente)');
    assert.equal(l.cert, 1);
    assert.equal(l.pct, 20);
    assert.equal(l.porEstado['Pendiente Certificacion'], 2);
    assert.equal(l.ultima, '2026-05-01');
  });
  test('poda peligrosa ordenada por tramo y vano', () => {
    const p = L.podaPeligrosaDe(tramos);
    assert.equal(p.length, 1);
    assert.deepEqual(p[0].vanos.map(v => v.estado), ['Poda Cerca', 'Poda Muy Cerca']);
  });
});

describe('Termografía', () => {
  test('días y antigüedad', () => {
    assert.equal(L.diasDesde('2026-12-01', new Date(2026, 11, 11)), 10);
    assert.equal(L.diasDesde('basura'), null);
    assert.equal(L.textoAntiguedad(0), 'hoy');
    assert.equal(L.textoAntiguedad(1), 'hace 1 día');
    assert.equal(L.textoAntiguedad(17), 'hace 17 días');
    assert.equal(L.textoAntiguedad(120), 'hace 3 meses');
    assert.equal(L.textoAntiguedad(670), 'hace 1 año y 10 meses');
  });
  test('lista de puntos calientes pendientes', () => {
    const p = L.pendientesTermo({ activos: [{ nombre: 'LAT 1', pend: [{ f: '2026-01-01' }, { f: '2026-02-01' }] }, { nombre: 'E.T.', pend: [] }] });
    assert.equal(p.length, 2);
    assert.equal(p[0].a.nombre, 'LAT 1');
  });
});

describe('Vehículos: ITV', () => {
  const hoy = '2026-12-10';
  test('con la fecha de la hoja del vehículo se calcula con la fecha de hoy', () => {
    assert.equal(L.estadoItv({ itvVto: '2026-10-16' }, hoy).texto, 'Vencida hace 55 días');
    assert.equal(L.estadoItv({ itvVto: '2026-10-16' }, hoy).cat, 'vencida');
    assert.equal(L.estadoItv({ itvVto: '2026-12-09' }, hoy).texto, 'Vencida hace 1 día');
    assert.equal(L.estadoItv({ itvVto: '2026-12-10' }, hoy).texto, 'Vence hoy');
    assert.equal(L.estadoItv({ itvVto: '2026-12-11' }, hoy).texto, 'Vence en 1 día');
    assert.equal(L.estadoItv({ itvVto: '2027-01-09' }, hoy).cat, 'por_vencer');
    assert.equal(L.estadoItv({ itvVto: '2027-02-14' }, hoy).texto, 'Vence en 66 días');
    assert.equal(L.estadoItv({ itvVto: '2027-02-14' }, hoy).cat, 'vigente');
  });
  test('la fecha manda sobre el texto del listado', () => {
    assert.equal(L.estadoItv({ itvVto: '2027-02-14', rto: 'VENCIDO EN 3 DIAS' }, hoy).cat, 'vigente');
  });
  test('sin fecha se usa el texto del listado', () => {
    assert.equal(L.estadoItv({ rto: 'VENCIDO EN 55 DIAS' }, hoy).texto, 'Vencida hace 55 días');
    assert.equal(L.estadoItv({ rto: 'VENCE EN 21 DIAS' }, hoy).cat, 'por_vencer');
    assert.equal(L.estadoItv({ rto: 'VENCE EN 66 DIAS' }, hoy).cat, 'vigente');
    assert.equal(L.estadoItv({ rto: 'NO APTO' }, hoy).cat, 'no_apto');
    assert.equal(L.estadoItv({}, hoy).texto, 'Sin dato');
  });
  test('el cambio de año no rompe la cuenta', () => {
    assert.equal(L.estadoItv({ itvVto: '2027-01-01' }, '2026-12-31').dias, 1);
  });
});

describe('Calendario de recordatorios', () => {
  test('arma semanas completas de lunes a domingo', () => {
    const d = L.diasDelMes('2027-01');
    assert.equal(d[0], '2026-12-28'); assert.equal(d.at(-1), '2027-01-31'); assert.equal(d.length % 7, 0);
    assert.equal(L.diasDelMes('2027-02').length, 28);
  });
  test('los que se repiten aparecen en sus próximas fechas y nunca antes', () => {
    const l = [{ texto: 's', fecha: '2026-12-28', repite: 'semana' }, { texto: 'm', fecha: '2027-01-31', repite: 'mes', diaMes: 31 }, { texto: 'u', fecha: '2027-01-04' }];
    const en = dia => L.recordatoriosDelDia(l, dia).map(r => r.texto);
    assert.deepEqual(en('2027-01-04'), ['s', 'u']); assert.deepEqual(en('2026-12-21'), []); assert.deepEqual(en('2027-01-05'), []);
    assert.deepEqual(en('2027-02-28'), ['m']); assert.deepEqual(en('2027-03-31'), ['m']); assert.deepEqual(en('2027-03-28'), []);
  });
  test('al hacerlo pasa a la próxima fecha, aunque esté atrasado o se haga antes', () => {
    const ahora = new Date('2027-01-13T12:00:00-03:00');
    assert.equal(L.proximaFecha({ fecha: '2026-12-28', repite: 'semana' }, ahora), '2027-01-18');
    assert.equal(L.proximaFecha({ fecha: '2027-01-18', repite: 'semana' }, ahora), '2027-01-25');
    assert.equal(L.proximaFecha({ fecha: '2027-02-28', repite: 'mes', diaMes: 31 }, ahora), '2027-03-31');
    assert.equal(L.proximaFecha({ fecha: '2027-01-04' }, ahora), '');
  });
  test('permiso: oculto salvo para el administrador', () => {
    assert.equal(L.puedeVer({}, 'calendario', false), false);
    assert.equal(L.puedeVer({}, 'calendario', true), true);
  });
});

describe('Recordatorios', () => {
  const ahora = new Date('2026-12-10T15:00:00Z'); // 12:00 en Córdoba
  test('vencido, hoy, próximo y hecho', () => {
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-09' }, ahora), 'vencido');
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-10' }, ahora), 'hoy');
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-10', hora: '09:00' }, ahora), 'vencido');
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-10', hora: '18:00' }, ahora), 'hoy');
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-11' }, ahora), 'proximo');
    assert.equal(L.estadoRecordatorio({ fecha: '2026-12-01', hecho: true }, ahora), 'hecho');
  });
  test('el globito cuenta vencidos y de hoy', () => {
    assert.equal(L.alertasRecordatorios([{ fecha: '2026-12-09' }, { fecha: '2026-12-10' }, { fecha: '2026-12-20' }, { fecha: '2026-12-01', hecho: true }], ahora), 2);
  });
  test('texto de la fecha', () => {
    assert.equal(L.textoFechaRecordatorio({ fecha: '2026-12-10', hora: '18:00' }, ahora), 'Hoy · 18:00 h');
    assert.equal(L.textoFechaRecordatorio({ fecha: '2026-12-11' }, ahora), 'Mañana');
    assert.equal(L.textoFechaRecordatorio({ fecha: '2026-12-09' }, ahora), 'Ayer');
    assert.equal(L.textoFechaRecordatorio({ fecha: '2026-12-18' }, ahora), 'vie 18/12/2026');
    assert.equal(L.textoFechaRecordatorio({}, ahora), 'Sin fecha');
  });
  test('orden: por fecha y hora, los sin hora primero', () => {
    const l = [{ fecha: '2026-12-11', hora: '10:00', texto: 'c' }, { fecha: '2026-12-11', texto: 'b' }, { fecha: '2026-12-10', texto: 'a' }];
    assert.deepEqual(l.sort(L.ordenarRecordatorios).map(r => r.texto), ['a', 'b', 'c']);
  });
});

describe('Herramientas y pértigas', () => {
  test('qué cuenta como "afuera"', () => {
    assert.equal(L.htaAfuera({ e: 'OPERATIVO', u: 'RAT - Córdoba / Cap. Rodas' }), false);
    assert.equal(L.htaAfuera({ e: 'OPERATIVO', u: 'Dpto. Redes / Jefatura' }), false);
    assert.equal(L.htaAfuera({ e: 'OPERATIVO', u: 'TALLER / Automotores' }), true);
    assert.equal(L.htaAfuera({ e: 'A REPARAR', u: 'RAT - Córdoba / Of. Técnica' }), true);
    assert.equal(L.htaAfuera({ e: 'BAJA', u: 'TALLER / X' }), false);
  });
  test('vencimiento del ensayo de una pértiga', () => {
    const hoy = '2026-12-10';
    assert.equal(L.estadoEnsayo('2026-12-01', hoy).cat, 'vencida');
    assert.equal(L.estadoEnsayo('2026-12-01', hoy).texto, 'Vencido hace 9 días');
    assert.equal(L.estadoEnsayo('2026-12-31', hoy).cat, 'por_vencer');
    assert.equal(L.estadoEnsayo('2027-06-01', hoy).texto, 'Vigente hasta 01/06/2027');
    assert.equal(L.estadoEnsayo('', hoy).cat, 'sin_ensayo');
    assert.equal(L.estadoEnsayo('-', hoy).texto, 'Sin ensayo');
  });
  test('ubicación en grupo y lugar', () => {
    assert.deepEqual(L.partesUbicacion('RAT - Córdoba / Cap. Rodas'), { grupo: 'RAT - Córdoba', lugar: 'Cap. Rodas' });
    assert.deepEqual(L.partesUbicacion(''), { grupo: 'Sin ubicación', lugar: '' });
  });
  test('estilo de estado desconocido', () => {
    assert.equal(L.estiloEstadoHta('operativo').color, L.ESTADO_HTA.OPERATIVO.color);
    assert.ok(L.estiloEstadoHta('raro').color);
  });
});

describe('Remitos', () => {
  test('número del próximo remito de una herramienta (código + movimiento)', () => {
    assert.equal(L.proximoRemitoHta({ c: 'IN-23-02', nm: 1 }), 'IN-23-02-02');
    assert.equal(L.proximoRemitoHta({ c: 'MS-21-03', nm: 18 }), 'MS-21-03-19');
    assert.equal(L.proximoRemitoHta({ c: 'TsT - 21', nm: 6 }), 'TsT-21-07');
    assert.equal(L.proximoRemitoHta({ c: 'BI-25-04' }), 'BI-25-04-01');
  });
  test('cada tipo propone estado y ubicación', () => {
    assert.equal(L.tipoRemito('reparacion').estado, 'EN REPARACION');
    assert.equal(L.tipoRemito('laboratorio').ubic, 'LABORATORIO / UNC');
    assert.equal(L.tipoRemito('inventado').id, 'entrega');
  });
  test('el tipo interno sale del destinatario', () => {
    assert.equal(L.tipoPorDestino('persona'), 'entrega');
    assert.equal(L.tipoPorDestino('taller'), 'reparacion');
    assert.equal(L.tipoPorDestino('laboratorio'), 'laboratorio');
    assert.equal(L.tipoPorDestino('deposito', [{ k: 'hta', h: { e: 'OPERATIVO' } }]), 'devolucion');
    assert.equal(L.tipoPorDestino('deposito', [{ k: 'hta', h: { e: 'EN LABORATORIO' } }]), 'recepcion');
    assert.equal(L.tipoPorDestino('inventada'), 'entrega');
    assert.equal(L.textoDestinatario({ senor: 'RAT División Córdoba', nombre: 'Pérez' }), 'rat division cordoba perez');
  });
  test('una herramienta dada de baja no se puede emitir', () => {
    const av = L.avisosItemRemito({ k: 'hta', h: { e: 'BAJA' } }, 'entrega', 'X');
    assert.ok(av.some(a => a.bloquea));
  });
  test('avisa si ya está en el destino o no está operativa, sin bloquear', () => {
    const av = L.avisosItemRemito({ k: 'hta', h: { e: 'A REPARAR', u: 'RAT - Córdoba / Cap. Gazzia' } }, 'entrega', 'RAT - Córdoba / Cap. Gazzia');
    assert.equal(av.length, 2);
    assert.ok(av.every(a => !a.bloquea));
  });
  test('pértiga con ensayo vencido o sin ensayo: aviso al entregar', () => {
    const hoy = '2026-12-10';
    assert.match(L.avisosItemRemito({ k: 'hta', h: { e: 'OPERATIVO', pertiga: true, vto: '2026-01-01' } }, 'entrega', '', hoy)[0].t, /vencido/);
    assert.match(L.avisosItemRemito({ k: 'hta', h: { e: 'OPERATIVO', pertiga: true } }, 'entrega', '', hoy)[0].t, /ensayo/);
    assert.equal(L.avisosItemRemito({ k: 'hta', h: { e: 'OPERATIVO', pertiga: true, vto: '2026-01-01' } }, 'devolucion', '', hoy).length, 0);
  });
  test('pañol: cantidad y stock', () => {
    assert.ok(L.avisosItemRemito({ k: 'panol', q: 0, st: 10 }, 'entrega')[0].bloquea);
    assert.ok(L.avisosItemRemito({ k: 'panol', q: 11, st: 10 }, 'entrega')[0].bloquea);
    assert.equal(L.avisosItemRemito({ k: 'panol', q: 10, st: 10 }, 'entrega').length, 0);
    assert.equal(L.avisosItemRemito({ k: 'panol', q: 50, st: 10 }, 'devolucion').length, 0, 'una devolución no descuenta stock');
  });
  test('artículo sin código necesita descripción', () => {
    assert.ok(L.avisosItemRemito({ k: 'libre', d: '  ' }, 'entrega')[0].bloquea);
    assert.equal(L.avisosItemRemito({ k: 'libre', d: 'Cascos' }, 'entrega').length, 0);
  });
  test('el globito cuenta los remitos sin firmar', () => {
    assert.equal(L.remitosSinFirmar([{ estado: 'emitido' }, { estado: 'firmado' }, { estado: 'emitido' }, { estado: 'anulado' }]), 2);
    assert.equal(L.remitosSinFirmar(null), 0);
  });
});

describe('Fechas', () => {
  test('hoy en Córdoba, aunque el servidor esté en otro huso', () => {
    assert.equal(L.hoyISO(new Date('2026-12-11T02:00:00Z')), '2026-12-10');
    assert.equal(L.hoyISO(new Date('2026-12-11T03:30:00Z')), '2026-12-11');
    assert.equal(L.horaLocal(new Date('2026-12-10T15:05:00Z')), '12:05');
    assert.equal(L.fechaAR('2026-12-10'), '10/12/2026');
    assert.equal(L.fechaAR(''), '');
  });
});

describe('Versiones (panel técnico)', () => {
  test('compara número por número, no como texto', () => {
    assert.ok(L.compararVersion('1.9.0', '1.10.0') < 0);
    assert.ok(L.compararVersion('1.22.0', '1.22.0') === 0);
    assert.ok(L.compararVersion('2.0.0', '1.99.9') > 0);
    assert.ok(L.compararVersion('', '1.0.0') < 0);
  });
});

describe('Pantalla de inicio: clima y saludo', async () => {
  const { resumenClima, saludoDeHora } = await import('../js/logica.js');
  const resp = (dia) => ({ current: { temperature_2m: 24.3, weather_code: 1 },
    daily: { time: ['2026-12-14', '2026-12-15'], weather_code: [dia.codigo ?? 1, 3], temperature_2m_max: [dia.max ?? 30, 28],
      temperature_2m_min: [dia.min ?? 15, 14], precipitation_probability_max: [dia.lluvia ?? 10, 20],
      wind_speed_10m_max: [dia.viento ?? 15, 12], wind_gusts_10m_max: [dia.rafaga ?? 30, 25] } });

  test('pronóstico de hoy y mañana, sin recomendaciones', () => {
    const r = resumenClima(resp({ codigo: 95, rafaga: 75 }));
    assert.equal(r.dias.length, 2);
    assert.equal(r.ahora.texto, 'Mayormente despejado');
    assert.equal(r.dias[0].texto, 'Tormenta eléctrica');
    assert.equal(r.dias[0].rafaga, 75);
    assert.equal('avisos' in r.dias[0], false);
  });
  test('respuesta vacía o rota: null', () => {
    assert.equal(resumenClima(null), null);
    assert.equal(resumenClima({ daily: { time: [] } }), null);
  });
  test('saludo según la hora', () => {
    assert.equal(saludoDeHora(new Date(2026, 0, 1, 8)), 'Buen día');
    assert.equal(saludoDeHora(new Date(2026, 0, 1, 15)), 'Buenas tardes');
    assert.equal(saludoDeHora(new Date(2026, 0, 1, 22)), 'Buenas noches');
    assert.equal(saludoDeHora(new Date(2026, 0, 1, 3)), 'Buenas noches');
  });
});

import { compararVersiones } from '../js/version.js';
test('comparar versiones del aviso de actualización', () => {
  assert.equal(compararVersiones('1.30.0', '1.29.0'), 1);
  assert.equal(compararVersiones('1.29.0', '1.30.0'), -1);
  assert.equal(compararVersiones('1.30.0', '1.30.0'), 0);
  assert.equal(compararVersiones('1.30.1', '1.30.0'), 1);
  assert.equal(compararVersiones('2.0.0', '1.99.9'), 1);
});

describe('Licencias, francos y 63o', () => {
  test('marcar un día o un rango, en cualquier orden', () => {
    assert.equal(L.marcarDias('.......', 2, 2, 'L'), '.L.....');
    assert.equal(L.marcarDias('.......', 5, 3, 'F'), '..FFF..');
    assert.equal(L.marcarDias('..PP...', 2, 5, 'L'), '.LLLL..');
  });
  test('volver a marcar lo mismo lo borra; "." borra', () => {
    assert.equal(L.marcarDias('..FFF..', 3, 5, 'F'), '.......');
    assert.equal(L.marcarDias('..FFF..', 2, 5, 'F'), '.FFFF..');   // no todos tenían F: se completa
    assert.equal(L.marcarDias('.LLPV..', 1, 7, '.'), '.......');
  });
  test('en los feriados no se marca, pero sí se borra', () => {
    assert.equal(L.marcarDias('.......', 1, 5, 'L', '..F....'), 'LL.LL..');
    assert.equal(L.marcarDias('..L....', 1, 5, '.', '..F....'), '.......');
  });
  test('fuera del mes no hace nada', () => {
    assert.equal(L.marcarDias('...', 3, 9, 'P'), '..P');
    assert.equal(L.marcarDias('...', 0, 1, 'P'), 'P..');
  });
  test('totales y textos', () => {
    assert.deepEqual(L.contarFrancos('LLF.PV..L'), { L: 3, F: 1, P: 1, V: 1 });
    assert.equal(L.idMes('2027-03-31'), '2027-03');
    assert.equal(L.textoDias(7, 3), '3 al 7');
    assert.equal(L.textoDias(4, 4), '4');
    assert.equal(L.TIPOS_FRANCOS.map(t => t.id).join(''), 'LFPV');
  });
});

import { controlCalidad } from '../js/logica.js';
test('control de calidad de datos', () => {
  const c = controlCalidad({
    flota: [{ interno: '1', itvVto: '2027-01-01' }, { interno: '2', itvVto: '' }, { interno: '3', cat: 'baja' }],
    htas: [{ c: 'A', u: 'RAT - Córdoba / Depósito', e: 'OPERATIVO' }, { c: 'B', u: '', e: 'OPERATIVO' }, { c: 'C', u: 'Lugar raro', e: 'OPERATIVO' },
      { c: 'D', u: '', e: 'BAJA' }, { c: 'P', u: 'RAT - Córdoba / Depósito', pertiga: true, e: 'OPERATIVO' }],
    ubicaciones: ['RAT - Córdoba / Depósito'],
    reclamos: [{ tipo: 'poda', linea: 'X', lineas: [] }, { tipo: 'poda', linea: 'X', lineas: [] }, { tipo: 'poda', linea: 'Y', lineas: [1] }, { tipo: 'poda', linea: 'Z', lineas: [1], pos: [1, 2] }],
    termo: { activos: [{ nombre: 'ET 1', pend: [{ r: 'Grapa', p: '' }, { r: 'Otro', p: 'inmediato' }] }] }
  });
  const por = Object.fromEntries(c.map(x => [x.id, x.filas]));
  assert.deepEqual(por.itv.map(f => f[0]), ['2']);
  assert.deepEqual(por.ubic.map(f => f[0]), ['B', 'C']);
  assert.deepEqual(por.ensayo.map(f => f[0]), ['P']);
  assert.deepEqual(por.equiv, [['X', 'Poda', '2']]);
  assert.deepEqual(por.punto, [['Y', 'Poda', '1']]);
  assert.deepEqual(por.termoPri, [['ET 1', 'Grapa', '']]);
});

import { tendenciaDT } from '../js/logica.js';
test('tendencia del ΔT por punto', () => {
  const t = tendenciaDT([
    { f: '2023-05-10', sn: true },
    { f: '2023-06-01', a: '41', r: 'Morseto', dt: 10 }, { f: '2024-06-01', a: '41', r: 'Morseto', dt: 19.5, pend: true },
    { f: '2024-06-01', a: '7', r: 'Grapa', dt: 30 }, { f: '2025-01-01', r: 'Seccionador', dt: 5 }, { f: 's/fecha', a: '9', dt: 50 }
  ]);
  assert.equal(t.length, 3);
  assert.equal(t[0].punto, 'Apoyo/vano 41');
  assert.equal(t[0].cambio, 9.5);
  assert.equal(t[0].pend, true);
  assert.deepEqual(t[0].serie.map(s => s.dt), [10, 19.5]);
  assert.equal(t.find(p => p.punto === 'Seccionador').cambio, null);
});

describe('Trabajos con tensión (TcT)', () => {
  test('tipo según el texto', () => {
    assert.equal(L.tipoTct('APOYO 306RT NIDO MUY GRANDE'), 'Nido');
    assert.equal(L.tipoTct('VANO 324-325 PODA CERCA'), 'Poda');
    assert.equal(L.tipoTct('HILO (187)'), 'Hilo');
    assert.equal(L.tipoTct('Ver fotos'), 'Otro');
  });
  test('agrupa por línea, filtra y ordena lo más nuevo primero', () => {
    const lista = [
      { linea: 'B', ubicacion: 'Apoyo 1', tipo: 'Nido', descripcion: 'nido', fecha: '2026-11-01', estado: 'pendiente' },
      { linea: 'A', ubicacion: 'Vano 2-3', tipo: 'Poda', descripcion: 'poda cerca', fecha: '2026-10-01', estado: 'pendiente' },
      { linea: 'B', ubicacion: 'Apoyo 9', tipo: 'Nido', descripcion: 'nido caído', fecha: '2026-12-01', estado: 'pendiente' },
      { linea: 'B', ubicacion: 'Apoyo 4', tipo: 'Nido', descripcion: 'hecho', fecha: '2026-12-05', estado: 'realizado' }
    ];
    const g = L.agruparTct(lista, { estado: 'pendiente' });
    assert.deepEqual(g.map(x => x.linea), ['A', 'B']);
    assert.deepEqual(g[1].items.map(i => i.ubicacion), ['Apoyo 9', 'Apoyo 1']);
    assert.equal(L.agruparTct(lista, { estado: '' })[1].items.length, 3);
    assert.equal(L.agruparTct(lista, { q: 'caido', estado: 'pendiente' })[0].items[0].ubicacion, 'Apoyo 9');
    assert.equal(L.agruparTct(lista, { tipo: 'Poda', estado: 'pendiente' }).length, 1);
  });
  test('link de Maps: link o coordenadas', () => {
    assert.equal(L.linkMapsTct('-31.766562, -62.609390'), 'https://www.google.com/maps?q=-31.766562,-62.609390');
    assert.equal(L.linkMapsTct('https://maps.app.goo.gl/abc'), 'https://maps.app.goo.gl/abc');
    assert.equal(L.linkMapsTct('javascript:alert(1)'), '');
    assert.equal(L.linkMapsTct(''), '');
  });
  test('quien carga TcT también los ve; cargar es uno por uno', () => {
    assert.equal(L.puedeVer({}, 'tct', false), true);
    assert.equal(L.puedeVer({}, 'tctCargar', false), false);
    assert.equal(L.puedeVer({}, 'flujo', false), false);
    assert.equal(L.puedeVer({}, 'ubicacion', false), false);
    assert.equal(L.puedeVer({}, 'clima', false), false);
    const H = 3600000, t0 = 100 * H, con = (n24, fallas24, ms = t0 - H) => ({ ms, script: { tareas: [{ funcion: 'f', n24, fallas24 }] } });
    const sal = (c, e = null) => L.saludScript('f', 48, c, e, t0).nivel;
    assert.equal(sal(con(48, 0)), 'ok');
    assert.equal(sal(con(48, 1)), 'ok');       // puede ser la corrida en marcha
    assert.equal(sal(con(48, 3)), 'aviso');
    assert.equal(sal(con(288, 2)), 'ok');      // menos del 5 %
    assert.equal(sal(con(10, 0)), 'aviso');    // atrasado
    assert.equal(sal(con(48, 30)), 'falla');
    assert.equal(sal(con(0, 0)), 'falla');
    assert.equal(sal(con(48, 0, t0 - 5 * H)), 'sin');
    assert.equal(sal(null), 'sin');
    assert.equal(sal(con(48, 0), { ms: t0 - H, disparadores: ['otra'] }), 'falla');
    assert.equal(sal(con(48, 0), { ms: t0 - H, disparadores: ['f'] }), 'ok');
    const tr = Date.parse('2026-12-22T09:30:00-03:00');
    const rec = (f, r) => L.saludReclamos({ ms: tr - H, hojas: [{ nombre: 'OT Cuadrillas (reclamos)', filas: [{ c: 'Última sincronización', v: f }, { c: 'Resultado de la sincronización', v: r }] }] }, tr);
    assert.equal(rec('22/12/2026 8:50', 'OK 22/12 08:51').nivel, 'ok');
    assert.equal(rec('22/12/2026 8:50', 'ERROR: sin permiso').nivel, 'falla');
    assert.equal(rec('22/12/2026 3:10', 'OK').nivel, 'aviso');
    assert.equal(rec('19/11/2026 11:38', 'OK').corto, 'Parado hace 32 d');
    assert.equal(L.saludReclamos(null, tr).nivel, 'sin');
    assert.equal(L.saludReclamos({ ms: tr, hojas: [] }, tr).nivel, 'sin');
    assert.equal(L.estadoFlujo(1000, 2000), 'activo');
    assert.equal(L.estadoFlujo(0, 2000), 'quieto');
    assert.equal(L.estadoFlujo(1000, 1000 + 25 * 3600000), 'quieto');
    assert.equal(L.puedeVer({ permisos: { habilitados: ['tctCargar'], ocultos: ['tct'] } }, 'tct', false), true);
  });
});

test('en qué línea está hoy cada cuadrilla', () => {
  const l = (num, c, rec, recH, can = '', sus = '') => ({ num, c, rec, recH, can, canH: can && '12:00', sus });
  const r = L.cuadrillasHoy({ hoy: '2026-12-22', lic: [
    l('1', 'B', '2026-12-22', '08:00'), l('2', 'B', '2026-12-21', '09:00', '2026-12-21'), l('3', 'A', '2026-12-22', '08:00', '2026-12-22'),
    l('4', 'C', '2026-12-18', '08:00'), l('5', 'A / Z', '2026-12-22', '10:00', '2026-12-22'), l('6', '', '2026-12-22', '08:00')] });
  assert.deepEqual(r.map(c => [c.n, c.abierta, c.lic.map(x => x.num).join()]), [['B', true, '1'], ['A', false, '5,3'], ['Z', false, '5']]);
});

describe('Perfilado de aisladores', () => {
  test('columnas por lado, en orden y solo las que tienen lecturas', () => {
    const reg = { ladoA: 'LADO A', ladoB: 'Malvinas', lect: { A_F2_EXT: [1, null], A_F1_EXT: [2, 3], B_F3_INT: [null, 4], B_F1_EXT: [null, null] } };
    const l = L.ladosPerfilado(reg);
    assert.deepEqual(l.map(x => [x.lado, x.nombre, x.cols.map(c => c.key).join()]), [['A', '', 'A_F1_EXT,A_F2_EXT'], ['B', 'Malvinas', 'B_F3_INT']]);
    assert.equal(l[1].cols[0].nombre, 'F3 int');
    assert.deepEqual(L.ladosPerfilado({}), []);
  });
  test('resumen: cantidad de lecturas, mínimo y máximo', () => {
    assert.deepEqual(L.resumenPerfilado({ lect: { A: [1, null, 4.5], B: [0.5] } }), { lecturas: 3, minimo: 0.5, maximo: 4.5 });
    assert.deepEqual(L.resumenPerfilado({ lect: {} }), { lecturas: 0, minimo: null, maximo: null });
  });
  test('fecha y hora', () => {
    assert.equal(L.fechaHoraAR(new Date(2026, 8, 29, 9, 7).toISOString()), '29/09/2026 09:07');
    assert.equal(L.fechaHoraAR(''), '');
  });
  test('escala, tipo de cadena y coma', () => {
    assert.deepEqual([0, 3.5, 4, 5, 7, 0.9, 130].map(L.escalaPerfilado), [4, 4, 4, 6, 8, 1, 200]);
    assert.equal(L.tipoCadena('RETENCION DOBLE'), 'Retención doble');
    assert.deepEqual([L.conComa(2.5), L.conComa(0), L.conComa(null)], ['2,5', '0', '—']);
  });
  test('permiso de maquetas 3D: oculto salvo para el administrador o quien lo tenga habilitado', () => {
    assert.equal(L.puedeVer({}, 'maquetas', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['maquetas'] } }, 'maquetas', false), true);
    assert.equal(L.puedeVer({}, 'maquetas', true), true);
  });
  test('archivo .maqueta: se leen el índice y cada contenido, y se rechaza lo cortado o ajeno', async () => {
    const armar = (ix, cont) => { const j = JSON.stringify(ix); return new Blob(['MAQ1\n' + String(Buffer.byteLength(j)).padStart(10, '0') + '\n', j, cont]); };
    const ix = { id: 'et-demo', parte: 1, de: 2, meta: { nombre: 'E.T. Ñandú' }, archivos: [{ k: 'modelo', t: 'json', n: 2 }, { k: 'v000', t: 'jpg', n: 3 }] };
    const p = await L.leerPaqueteMaqueta(armar(ix, '{}abc'));
    assert.deepEqual([p.id, p.parte, p.de, p.meta.nombre], ['et-demo', 1, 2, 'E.T. Ñandú']);
    assert.deepEqual(await Promise.all(p.archivos.map(a => a.blob.text())), ['{}', 'abc']);
    await assert.rejects(L.leerPaqueteMaqueta(armar(ix, '{}ab')), /incompleto/);
    await assert.rejects(L.leerPaqueteMaqueta(new Blob(['cualquier cosa'])), /no es una maqueta/);
    await assert.rejects(L.leerPaqueteMaqueta(armar({ ...ix, id: '../otro' }, '{}abc')), /no es una maqueta/);
  });
  test('permiso de resultados del perfilado: oculto salvo para el administrador o quien lo tenga habilitado', () => {
    assert.equal(L.puedeVer({}, 'perfilado', false), false);
    assert.equal(L.puedeVer({ permisos: { habilitados: ['perfilado'] } }, 'perfilado', false), true);
    assert.equal(L.puedeVer({}, 'perfilado', true), true);
  });
});
