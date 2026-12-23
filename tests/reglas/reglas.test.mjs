// Pruebas de las reglas de seguridad de Firebase (firestore.rules) con el emulador oficial.
// Corren solas en GitHub (pestaña Actions) contra una base de mentira: no tocan nada real.
// Para correrlas en una compu con Java instalado:
//   npm i --no-save firebase-tools@15.39.0 @firebase/rules-unit-testing@5.0.2 firebase@12.19.0
//   cd tests/reglas && npx firebase emulators:exec --only firestore --project demo-portal "node --test reglas.test.mjs"
import { describe, test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

const DUENO = 'angelsridi27@gmail.com';
let env;
// Base de datos de cada usuario de prueba (con su sesión)
const como = (uid, email) => env.authenticatedContext(uid, { email: email || uid + '@cuadrillas.app' }).firestore();
let dueno, supTodo, supSinUsuarios, supRemitos, op1, op2, inactivo, insp, sinPerfil, anonimo;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-portal',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') }
  });
  // Datos de partida, cargados sin reglas
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const datos = {
      'usuarios/supTodo': { nombre: 'Sup Todo', rol: 'supervisor', activo: true },
      'usuarios/supSinUsuarios': { nombre: 'Sup', rol: 'supervisor', activo: true, permisos: { ocultos: ['usuarios', 'colores'] } },
      'usuarios/supRemitos': { nombre: 'Sup Rem', rol: 'supervisor', activo: true, permisos: { habilitados: ['remitos'] } },
      'usuarios/supFrVer': { nombre: 'Sup Ver', rol: 'supervisor', activo: true, permisos: { habilitados: ['francos'] } },
      'usuarios/supFrCargar': { nombre: 'Sup Carga', rol: 'supervisor', activo: true, permisos: { habilitados: ['francosCargar'] } },
      'usuarios/supTctCargar': { nombre: 'Sup TcT', rol: 'supervisor', activo: true, permisos: { habilitados: ['tctCargar'] } },
      'usuarios/supSinTct': { nombre: 'Sup Sin TcT', rol: 'supervisor', activo: true, permisos: { ocultos: ['tct'] } },
      'usuarios/supRegistro': { nombre: 'Sup Reg', rol: 'supervisor', activo: true, permisos: { habilitados: ['registro'] } },
      'usuarios/op1': { nombre: 'Op 1', rol: 'operario', activo: true, cuadrilla: 'C1' },
      'usuarios/op2': { nombre: 'Op 2', rol: 'operario', activo: true, cuadrilla: 'C2' },
      'usuarios/inactivo': { nombre: 'Inactivo', rol: 'operario', activo: false, cuadrilla: 'C1' },
      'usuarios/insp': { nombre: 'Insp', rol: 'inspector', activo: true, cuadrilla: 'C1' },
      'usuarios/emp1': { nombre: 'SP2', rol: 'empresa', activo: true, empresa: 'SP2 GROUP', empresaId: 'E-SP2-GROUP' },
      'usuarios/empBaja': { nombre: 'EFUS', rol: 'empresa', activo: false, empresa: 'EFUS', empresaId: 'E-EFUS' },
      'poda_empresas/E-SP2-GROUP': { empresa: 'SP2 GROUP', tramos: '[]', vanos: 0 },
      'poda_empresas/E-EFUS': { empresa: 'EFUS', tramos: '[]', vanos: 0 },
      'poda_empresas/indice': { empresas: [] },
      'lineas/L1': { nombre: 'L1', accesos: [] },
      'ots/ot1': { cuadrilla: 'C1', estado: 'abierta', marcas: {} },
      'ots/ot2': { cuadrilla: 'C2', estado: 'abierta', marcas: {} },
      'ots/otCerrada': { cuadrilla: 'C1', estado: 'cerrada', marcas: {} },
      'reclamos/r1': { estado: 'Pendiente', linea: 'L1' },
      'remitos/rem1': { estado: 'emitido', destino: { nombre: 'Persona', tel: '000' } },
      'remitos_hist/2025': { lista: [] },
      'destinatarios/d1': { clase: 'persona', senor: 'Sector', nombre: 'Persona', tel: '000', activo: true },
      'francos/2027-03': { t: 'Marzo 27', dias: 3, sem: 'LMM', ag: [{ id: 'a', n: 'A', g: 1 }, { id: 'b', n: 'B', g: 1 }], m: { a: 'L..', b: '...' }, fer: '...' },
      'francos/indice': { meses: [{ id: '2027-03', t: 'Marzo 27' }] },
      'avisos/mensaje': { texto: 'Hola a todos' },
      'tct/t1': { linea: 'L1', ubicacion: 'Apoyo 1', tipo: 'Nido', descripcion: 'Nido', fecha: '2027-03-01', maps: '', fotos: ['f1'], estado: 'pendiente', realizado: null, por: { uid: 'supTctCargar', nombre: 'Sup TcT' } },
      'maquetas/m1': { nombre: 'E.T. Demo' },
      'maquetas_archivos/m1__v000__0': { maqueta: 'm1', tipo: 'jpg', partes: 1, data: 'AAAA' },
      'usuarios/supMaquetas': { nombre: 'Sup Maq', rol: 'supervisor', activo: true, permisos: { habilitados: ['maquetas'] } },
      'tct_fotos/f1': { tct: 't1', data: 'AAAA', por: 'Sup TcT' },
      'config/general': { colores: ['#000'] },
      'inv/panol': { stock: [] },
      'portal/termografia': { activos: [] },
      'portal/perfilado': { lineas: [] },
      'portal/perfilado_LAT_1': { linea: 'LAT 1', registros: [] },
      'usuarios/supPerfilado': { nombre: 'Sup Perf', rol: 'supervisor', activo: true, permisos: { habilitados: ['perfilado'] } },
      'usuarios/supPerfBaja': { nombre: 'Sup Baja', rol: 'supervisor', activo: false, permisos: { habilitados: ['perfilado'] } },
      'usuarios/opPerfilado': { nombre: 'Op Perf', rol: 'operario', cuadrilla: 'X', activo: true, perfilado: true, permisos: { habilitados: ['perfilado'] } },
      'tecnico/estado': { disparadores: [] },
      'errores/e1': { uid: 'op1', mensaje: 'x' },
      'conexiones/op1': { version: '1.0.0' },
      'registro/viejo': { uid: 'supTodo', nombre: 'Sup Todo', accion: 'OT emitida', detalle: 'OT 1', fecha: new Date() },
      'poda_tramos/t1': { vanos: { a: { estado: 'Pendiente' } } }
    };
    for (const [ruta, d] of Object.entries(datos)) await setDoc(doc(db, ruta), d);
  });
  dueno = como('dueno', DUENO);
  supTodo = como('supTodo'); supSinUsuarios = como('supSinUsuarios'); supRemitos = como('supRemitos');
  op1 = como('op1'); op2 = como('op2'); inactivo = como('inactivo'); insp = como('insp');
  sinPerfil = como('sinPerfil');
  anonimo = env.unauthenticatedContext().firestore();
});

after(async () => { if (env) await env.cleanup(); });

describe('OT y reclamos', () => {
  test('un operario ve solo las OT de su cuadrilla', async () => {
    await assertSucceeds(getDoc(doc(op1, 'ots/ot1')));
    await assertFails(getDoc(doc(op1, 'ots/ot2')));
    await assertSucceeds(getDoc(doc(op2, 'ots/ot2')));
  });
  test('un operario dado de baja no ve nada, y sin sesión tampoco', async () => {
    await assertFails(getDoc(doc(inactivo, 'ots/ot1')));
    await assertFails(getDoc(doc(anonimo, 'ots/ot1')));
    await assertFails(getDoc(doc(anonimo, 'config/general')));
  });
  test('un inspector de poda no cuenta como operario de la cuadrilla', async () => {
    await assertFails(getDoc(doc(insp, 'ots/ot1')));
  });
  test('el operario solo marca trabajos en su OT abierta', async () => {
    await assertSucceeds(updateDoc(doc(op1, 'ots/ot1'), { marcas: { a: 1 }, actualizado: serverTimestamp() }));
    await assertFails(updateDoc(doc(op1, 'ots/ot1'), { estado: 'cerrada' }));
    await assertFails(updateDoc(doc(op1, 'ots/otCerrada'), { marcas: { a: 1 } }));
    await assertFails(updateDoc(doc(op1, 'ots/ot2'), { marcas: { a: 1 } }));
    await assertFails(deleteDoc(doc(op1, 'ots/ot1')));
    await assertFails(setDoc(doc(op1, 'ots/nueva'), { cuadrilla: 'C1', estado: 'abierta' }));
  });
  test('reclamos: el operario solo cambia el estado a uno válido y no los lee', async () => {
    await assertFails(getDoc(doc(op1, 'reclamos/r1')));
    await assertSucceeds(updateDoc(doc(op1, 'reclamos/r1'), { estado: 'Realizado' }));
    await assertFails(updateDoc(doc(op1, 'reclamos/r1'), { estado: 'Borrado' }));
    await assertFails(updateDoc(doc(op1, 'reclamos/r1'), { linea: 'otra' }));
    await assertSucceeds(getDoc(doc(supTodo, 'reclamos/r1')));
  });
});

describe('Usuarios y permisos', () => {
  test('nadie se da permisos a sí mismo; solo el administrador los cambia', async () => {
    await assertFails(updateDoc(doc(supTodo, 'usuarios/supTodo'), { permisos: { habilitados: ['remitos'] } }));
    await assertFails(updateDoc(doc(op1, 'usuarios/op1'), { rol: 'supervisor' }));
    await assertSucceeds(updateDoc(doc(dueno, 'usuarios/supTodo'), { permisos: { ocultos: [] } }));
  });
  test('un supervisor da de alta usuarios sin permisos; sin la sección Usuarios, no', async () => {
    await assertSucceeds(setDoc(doc(supTodo, 'usuarios/nuevo1'), { nombre: 'N', rol: 'operario', activo: true, cuadrilla: 'C1' }));
    await assertFails(setDoc(doc(supTodo, 'usuarios/nuevo2'), { nombre: 'N', rol: 'supervisor', activo: true, permisos: { habilitados: ['remitos'] } }));
    await assertFails(setDoc(doc(supSinUsuarios, 'usuarios/nuevo3'), { nombre: 'N', rol: 'operario', activo: true }));
  });
  test('cada uno lee su perfil; los operarios no leen el de otros', async () => {
    await assertSucceeds(getDoc(doc(op1, 'usuarios/op1')));
    await assertFails(getDoc(doc(op1, 'usuarios/op2')));
    await assertSucceeds(getDoc(doc(supTodo, 'usuarios/op2')));
  });
});

describe('Datos personales (remitos)', () => {
  test('los remitos con nombres y teléfonos solo los lee quien tiene "Emitir remitos"', async () => {
    await assertFails(getDoc(doc(supTodo, 'remitos/rem1')));
    await assertSucceeds(getDoc(doc(supRemitos, 'remitos/rem1')));
    await assertSucceeds(getDoc(doc(dueno, 'remitos/rem1')));
    await assertFails(getDoc(doc(op1, 'remitos/rem1')));
  });
  test('los remitos solo los crea el Apps Script; desde el portal solo se firman', async () => {
    await assertFails(setDoc(doc(supRemitos, 'remitos/trucho'), { estado: 'emitido' }));
    await assertFails(updateDoc(doc(supRemitos, 'remitos/rem1'), { estado: 'firmado', destino: { nombre: 'Otro' } }));
    await assertSucceeds(updateDoc(doc(supRemitos, 'remitos/rem1'), { estado: 'firmado', firmadoPor: 'Sup Rem', firmadoEn: '2026-12-14' }));
    await assertFails(deleteDoc(doc(dueno, 'remitos/rem1')));
  });
  test('los remitos históricos se habilitan uno por uno', async () => {
    await assertFails(getDoc(doc(supTodo, 'remitos_hist/2025')));
    await assertSucceeds(getDoc(doc(dueno, 'remitos_hist/2025')));
  });
});

describe('Destinatarios y mensaje (v15)', () => {
  test('los destinatarios los ven y editan solo quienes tienen "Emitir remitos"', async () => {
    await assertFails(getDoc(doc(supTodo, 'destinatarios/d1')));
    await assertFails(getDoc(doc(op1, 'destinatarios/d1')));
    await assertSucceeds(getDoc(doc(supRemitos, 'destinatarios/d1')));
    await assertSucceeds(setDoc(doc(supRemitos, 'destinatarios/d2'), { clase: 'taller', senor: 'Taller', activo: true }));
    await assertFails(setDoc(doc(supRemitos, 'destinatarios/d3'), { clase: 'inventada', senor: 'X' }));
    await assertFails(setDoc(doc(supRemitos, 'destinatarios/d4'), { clase: 'persona', senor: 'X', otraCosa: 1 }));
    await assertFails(setDoc(doc(supTodo, 'destinatarios/d5'), { clase: 'persona', senor: 'X' }));
    await assertFails(deleteDoc(doc(supRemitos, 'destinatarios/d1')));
  });
  test('el mensaje lo leen todos con perfil y lo escribe solo el dueño', async () => {
    await assertSucceeds(getDoc(doc(op1, 'avisos/mensaje')));
    await assertSucceeds(getDoc(doc(supTodo, 'avisos/mensaje')));
    await assertFails(getDoc(doc(sinPerfil, 'avisos/mensaje')));
    await assertFails(setDoc(doc(supTodo, 'avisos/mensaje'), { texto: 'Trucho' }));
    await assertSucceeds(setDoc(doc(dueno, 'avisos/mensaje'), { texto: 'Nuevo' }));
  });
});

describe('Configuración', () => {
  test('una cuenta sin perfil no lee la configuración', async () => {
    await assertFails(getDoc(doc(sinPerfil, 'config/general')));
    await assertSucceeds(getDoc(doc(op1, 'config/general')));
  });
  test('los colores los cambia un supervisor con la sección Colores; un operario no', async () => {
    await assertSucceeds(updateDoc(doc(supTodo, 'config/general'), { colores: ['#111'] }));
    await assertFails(updateDoc(doc(supSinUsuarios, 'config/general'), { colores: ['#222'] }));
    await assertFails(updateDoc(doc(op1, 'config/general'), { colores: ['#333'] }));
  });
});

describe('Lo que escribe solo el Apps Script', () => {
  test('inventario, pañol y termografía no se modifican desde el portal (ni el administrador)', async () => {
    await assertFails(setDoc(doc(dueno, 'inv/panol'), { stock: [1] }));
    await assertFails(setDoc(doc(dueno, 'portal/termografia'), { activos: [1] }));
    await assertSucceeds(getDoc(doc(supTodo, 'portal/termografia')));
    await assertFails(getDoc(doc(op1, 'portal/termografia')));
  });
  test('el estado técnico solo lo lee el administrador', async () => {
    await assertSucceeds(getDoc(doc(dueno, 'tecnico/estado')));
    await assertFails(getDoc(doc(supTodo, 'tecnico/estado')));
    await assertFails(setDoc(doc(dueno, 'tecnico/estado'), { x: 1 }));
  });
  test('una colección que no está en las reglas queda cerrada', async () => {
    await assertFails(setDoc(doc(dueno, 'cualquiera/x'), { a: 1 }));
    await assertFails(getDoc(doc(dueno, 'cualquiera/x')));
  });
});

describe('Registro de errores y versiones', () => {
  const error = (uid, extra = {}) => ({ uid, nombre: 'Op 1', rol: 'operario', version: '1.23.0', pantalla: '#/', origen: 'página',
    mensaje: 'falló algo', pila: '', navegador: 'Android · Chrome 130', enLinea: true, fecha: serverTimestamp(), ...extra });
  test('cada uno anota sus errores, no los de otro, y no los puede leer', async () => {
    await assertSucceeds(setDoc(doc(op1, 'errores/n1'), error('op1')));
    await assertFails(setDoc(doc(op1, 'errores/n2'), error('op2')));
    await assertFails(setDoc(doc(op1, 'errores/n3'), error('op1', { mensaje: 'x'.repeat(501) })));
    await assertFails(setDoc(doc(op1, 'errores/n4'), error('op1', { otroCampo: 1 })));
    await assertFails(getDoc(doc(op1, 'errores/e1')));
    await assertSucceeds(getDoc(doc(dueno, 'errores/e1')));
    await assertFails(updateDoc(doc(op1, 'errores/n1'), { mensaje: 'cambiado' }));
  });
  test('cada uno anota su versión; solo el administrador las ve', async () => {
    const con = { version: '1.23.0', nombre: 'Op 1', rol: 'operario', navegador: 'Android', fecha: serverTimestamp() };
    await assertSucceeds(setDoc(doc(op1, 'conexiones/op1'), con));
    await assertFails(setDoc(doc(op1, 'conexiones/op2'), con));
    await assertFails(getDoc(doc(op1, 'conexiones/op1')));
    await assertSucceeds(getDoc(doc(dueno, 'conexiones/op1')));
  });
});

describe('Registro de actividad', () => {
  const renglon = (uid, extra = {}) => ({ uid, nombre: 'X', rol: 'supervisor', accion: 'OT emitida', detalle: 'OT 1', ref: 'ot1', fecha: serverTimestamp(), ...extra });
  test('cada uno anota lo suyo, con la hora del servidor', async () => {
    await assertSucceeds(setDoc(doc(supTodo, 'registro/a'), renglon('supTodo')));
    await assertSucceeds(setDoc(doc(op1, 'registro/b'), renglon('op1')));
    await assertFails(setDoc(doc(supTodo, 'registro/c'), renglon('op1')), 'no se puede anotar a nombre de otro');
    await assertFails(setDoc(doc(supTodo, 'registro/d'), renglon('supTodo', { fecha: new Date(2020, 0, 1) })), 'la fecha la pone el servidor');
    await assertFails(setDoc(doc(supTodo, 'registro/e'), renglon('supTodo', { extra: 1 })));
    await assertFails(setDoc(doc(sinPerfil, 'registro/f'), renglon('sinPerfil')));
    await assertFails(setDoc(doc(anonimo, 'registro/g'), renglon('x')));
  });
  test('nadie lo cambia ni lo borra, ni el administrador', async () => {
    await assertFails(updateDoc(doc(dueno, 'registro/viejo'), { detalle: 'otra cosa' }));
    await assertFails(deleteDoc(doc(dueno, 'registro/viejo')));
    await assertFails(updateDoc(doc(supTodo, 'registro/viejo'), { detalle: 'otra cosa' }));
  });
  test('lo leen el administrador y el supervisor habilitado; los demás no', async () => {
    const reg = como('supRegistro');
    await assertSucceeds(getDoc(doc(dueno, 'registro/viejo')));
    await assertSucceeds(getDoc(doc(reg, 'registro/viejo')));
    await assertFails(getDoc(doc(supTodo, 'registro/viejo')));
    await assertFails(getDoc(doc(op1, 'registro/viejo')));
  });
});

describe('Recordatorios y poda', () => {
  test('los recordatorios son de cada uno', async () => {
    const r = { texto: 'Llamar', fecha: '2026-12-14' };
    await assertSucceeds(setDoc(doc(op1, 'usuarios/op1/recordatorios/a'), r));
    await assertFails(setDoc(doc(op1, 'usuarios/op2/recordatorios/a'), r));
    await assertFails(getDoc(doc(supTodo, 'usuarios/op1/recordatorios/a')));
    await assertFails(setDoc(doc(sinPerfil, 'usuarios/sinPerfil/recordatorios/a'), r));
    await assertFails(setDoc(doc(op1, 'usuarios/op1/recordatorios/b'), { texto: 'x'.repeat(201), fecha: '2026-12-14' }));
  });
  test('un supervisor le manda un recordatorio a otro usuario, firmado con su nombre', async () => {
    const r = { texto: 'Revisar pértiga', fecha: '2026-12-15', de: { uid: 'supTodo', nombre: 'Sup Todo' } };
    await assertSucceeds(setDoc(doc(supTodo, 'usuarios/op1/recordatorios/env1'), r));
    await assertSucceeds(getDoc(doc(op1, 'usuarios/op1/recordatorios/env1')), 'el que lo recibe lo ve');
    await assertFails(getDoc(doc(supTodo, 'usuarios/op1/recordatorios/env1')), 'el que lo manda no lee la lista del otro');
    await assertFails(setDoc(doc(supTodo, 'usuarios/op1/recordatorios/env2'), { ...r, de: { uid: 'supRemitos', nombre: 'Otro' } }), 'no se puede firmar como otro');
    await assertFails(setDoc(doc(supTodo, 'usuarios/op1/recordatorios/env3'), { texto: 'x', fecha: '2026-12-15' }), 'sin "de" no se puede escribir en la lista de otro');
    await assertFails(setDoc(doc(op2, 'usuarios/op1/recordatorios/env4'), { ...r, de: { uid: 'op2', nombre: 'Op 2' } }), 'una cuadrilla no manda recordatorios a otros');
    await assertFails(setDoc(doc(supTodo, 'usuarios/noExiste/recordatorios/env5'), r), 'solo a usuarios que existen');
    await assertFails(setDoc(doc(supTodo, 'usuarios/supTodo/recordatorios/env6'), r), 'los propios no llevan "de"');
  });
  test('el que lo recibe lo marca hecho o lo borra, pero no cambia quién lo mandó', async () => {
    await assertSucceeds(setDoc(doc(op1, 'usuarios/op1/recordatorios/env1'), { hecho: true, hechoEn: '2026-12-15' }, { merge: true }));
    await assertFails(setDoc(doc(op1, 'usuarios/op1/recordatorios/env1'), { de: { uid: 'op1', nombre: 'Yo' } }, { merge: true }));
    await assertFails(setDoc(doc(supTodo, 'usuarios/op1/recordatorios/env1'), { texto: 'cambiado' }, { merge: true }), 'el que lo mandó no lo puede editar después');
    await assertSucceeds(deleteDoc(doc(op1, 'usuarios/op1/recordatorios/env1')));
  });
  test('el inspector cambia el estado de un vano pero no agrega vanos ni crea tramos', async () => {
    await assertSucceeds(updateDoc(doc(insp, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' } } }));
    await assertFails(updateDoc(doc(insp, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' }, b: { estado: 'Pendiente' } } }));
    await assertFails(setDoc(doc(insp, 'poda_tramos/t2'), { vanos: {} }));
    await assertFails(updateDoc(doc(op1, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' } } }));
  });
});

describe('Licencias, francos y 63o del personal', () => {
  const ok = extra => ({ 'm.b': 'F..', act: serverTimestamp(), por: 'Sup Carga', ...extra });
  test('las ve solo quien tiene habilitado verlas o cargarlas', async () => {
    const ver = como('supFrVer'), cargar = como('supFrCargar');
    await assertSucceeds(getDoc(doc(ver, 'francos/2027-03')));
    await assertSucceeds(getDoc(doc(cargar, 'francos/2027-03')));
    await assertSucceeds(getDoc(doc(cargar, 'francos/indice')));
    await assertSucceeds(getDoc(doc(dueno, 'francos/2027-03')));
    await assertFails(getDoc(doc(supTodo, 'francos/2027-03')), 'un supervisor sin el permiso no las ve');
    await assertFails(getDoc(doc(op1, 'francos/2027-03')));
    await assertFails(getDoc(doc(anonimo, 'francos/2027-03')));
  });
  test('por ahora solo el administrador carga marcas y feriados', async () => {
    const ver = como('supFrVer'), cargar = como('supFrCargar');
    await assertSucceeds(updateDoc(doc(dueno, 'francos/2027-03'), ok()));
    await assertSucceeds(updateDoc(doc(dueno, 'francos/2027-03'), ok({ fer: '..F' })));
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), ok()), 'aunque tenga habilitado cargar');
    await assertFails(updateDoc(doc(ver, 'francos/2027-03'), ok()));
    await assertFails(updateDoc(doc(supTodo, 'francos/2027-03'), ok()));
  });
  test('no se agregan agentes, ni se cambia la lista, los días o el índice', async () => {
    const cargar = dueno;
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), ok({ 'm.nuevo': 'L..' })), 'agente que no está en la planilla');
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), ok({ ag: [] })));
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), ok({ dias: 31 })));
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), ok({ fer: '....' })), 'feriados de otro largo');
    await assertFails(updateDoc(doc(cargar, 'francos/2027-03'), { 'm.b': 'F..', act: new Date(2020, 0, 1), por: 'x' }), 'la hora la pone el servidor');
    await assertFails(updateDoc(doc(cargar, 'francos/indice'), { meses: [] }));
    await assertFails(setDoc(doc(cargar, 'francos/2030-01'), { t: 'x', dias: 1, m: {}, fer: '.' }), 'los meses los crea la planilla');
    await assertFails(deleteDoc(doc(cargar, 'francos/2027-03')));
  });
});

describe('Trabajos con tensión (v18)', () => {
  const nuevo = (uid, extra = {}) => ({ linea: 'L2', ubicacion: 'Vano 3-4', tipo: 'Poda', descripcion: 'Poda cerca', fecha: '2027-03-02', maps: '',
    fotos: [], estado: 'pendiente', realizado: null, por: { uid, nombre: 'x' }, ...extra });
  test('los ven los supervisores, salvo que se lo saquen; los operarios no', async () => {
    await assertSucceeds(getDoc(doc(supTodo, 'tct/t1')));
    await assertSucceeds(getDoc(doc(supTodo, 'tct_fotos/f1')));
    await assertFails(getDoc(doc(como('supSinTct'), 'tct/t1')));
    await assertFails(getDoc(doc(op1, 'tct/t1')));
    await assertFails(getDoc(doc(anonimo, 'tct_fotos/f1')));
  });
  test('solo quien tiene "Cargar trabajos TcT" carga, edita y marca realizado', async () => {
    const carga = como('supTctCargar');
    await assertSucceeds(setDoc(doc(carga, 'tct/t2'), nuevo('supTctCargar')));
    await assertFails(setDoc(doc(supTodo, 'tct/t3'), nuevo('supTodo')), 'sin el permiso');
    await assertFails(setDoc(doc(carga, 'tct/t4'), nuevo('otro')), 'a nombre de otro');
    await assertFails(setDoc(doc(carga, 'tct/t5'), nuevo('supTctCargar', { tipo: 'Cualquiera' })));
    await assertFails(setDoc(doc(carga, 'tct/t6'), nuevo('supTctCargar', { extra: 1 })));
    await assertSucceeds(updateDoc(doc(carga, 'tct/t1'), { estado: 'realizado', realizado: { fecha: '2027-03-03', por: 'Sup TcT', obs: '' } }));
    await assertFails(updateDoc(doc(supTodo, 'tct/t1'), { estado: 'pendiente' }));
    await assertFails(updateDoc(doc(carga, 'tct/t1'), { por: { uid: 'otro', nombre: 'x' } }), 'no se cambia quién lo cargó');
    await assertSucceeds(updateDoc(doc(dueno, 'tct/t1'), { estado: 'pendiente', realizado: null }));
  });
  test('fotos: las sube quien carga, con tamaño máximo; nadie las modifica; borrar trabajos solo el administrador', async () => {
    const carga = como('supTctCargar');
    await assertSucceeds(setDoc(doc(carga, 'tct_fotos/f2'), { tct: 't2', data: 'BBBB', por: 'Sup TcT' }));
    await assertFails(setDoc(doc(supTodo, 'tct_fotos/f3'), { tct: 't2', data: 'BBBB', por: 'x' }));
    await assertFails(setDoc(doc(carga, 'tct_fotos/f4'), { tct: 't2', data: 'x'.repeat(700001), por: 'x' }));
    await assertFails(updateDoc(doc(carga, 'tct_fotos/f2'), { data: 'CCCC' }));
    await assertSucceeds(deleteDoc(doc(carga, 'tct_fotos/f2')));
    await assertFails(deleteDoc(doc(carga, 'tct/t2')));
    await assertSucceeds(deleteDoc(doc(dueno, 'tct/t2')));
  });
});

describe('Empresas privadas de poda (v19)', () => {
  test('ve solo su documento de poda_empresas', async () => {
    const emp = como('emp1');
    await assertSucceeds(getDoc(doc(emp, 'poda_empresas/E-SP2-GROUP')));
    await assertFails(getDoc(doc(emp, 'poda_empresas/E-EFUS')), 'el de otra empresa');
    await assertFails(getDoc(doc(emp, 'poda_empresas/indice')), 'la lista de empresas');
    await assertFails(getDoc(doc(como('empBaja'), 'poda_empresas/E-EFUS')), 'dada de baja');
  });
  test('no ve nada interno', async () => {
    const emp = como('emp1');
    for (const ruta of ['poda_tramos/t1', 'lineas/L1', 'config/general', 'avisos/mensaje', 'ots/ot1', 'reclamos/r1', 'usuarios/op1'])
      await assertFails(getDoc(doc(emp, ruta)), ruta);
    await assertSucceeds(getDoc(doc(emp, 'usuarios/emp1')), 'su propio perfil sí');
  });
  test('no cambia nada', async () => {
    const emp = como('emp1');
    await assertFails(updateDoc(doc(emp, 'reclamos/r1'), { estado: 'Realizado' }), 'no cuenta como operario');
    await assertFails(updateDoc(doc(emp, 'poda_tramos/t1'), { 'vanos.a.estado': 'Certificado' }));
    await assertFails(setDoc(doc(emp, 'poda_empresas/E-SP2-GROUP'), { tramos: '[]' }));
    await assertFails(setDoc(doc(emp, 'usuarios/emp1/recordatorios/r1'), { texto: 'x', fecha: '2027-01-01' }));
    await assertFails(setDoc(doc(emp, 'registro/x'), { uid: 'emp1', nombre: 'SP2', accion: 'a', detalle: 'b', fecha: serverTimestamp() }));
  });
  test('el supervisor lee la lista de empresas; nadie escribe poda_empresas desde la app', async () => {
    await assertSucceeds(getDoc(doc(supTodo, 'poda_empresas/indice')));
    await assertFails(getDoc(doc(insp, 'poda_empresas/indice')));
    await assertFails(getDoc(doc(op1, 'poda_empresas/E-SP2-GROUP')));
    await assertFails(setDoc(doc(dueno, 'poda_empresas/indice'), { empresas: [] }));
  });
  test('el operario sigue pudiendo marcar sus reclamos', async () => {
    await assertSucceeds(updateDoc(doc(op1, 'reclamos/r1'), { estado: 'Realizado' }));
  });
});

describe('Maquetas 3D (v20)', () => {
  const rutas = ['maquetas/m1', 'maquetas_archivos/m1__v000__0'];
  test('las ve el administrador o quien las tenga habilitadas; nadie más', async () => {
    for (const r of rutas) {
      await assertSucceeds(getDoc(doc(dueno, r)));
      await assertSucceeds(getDoc(doc(como('supMaquetas'), r)));
      for (const u of [supTodo, op1, insp, como('emp1'), sinPerfil, anonimo]) await assertFails(getDoc(doc(u, r)), r);
    }
  });
  test('solo el administrador carga y borra', async () => {
    const pedazo = { maqueta: 'm1', tipo: 'jpg', partes: 1, data: 'BBBB' };
    const ver = como('supMaquetas');
    await assertFails(setDoc(doc(ver, 'maquetas/m2'), { nombre: 'x' }));
    await assertFails(setDoc(doc(ver, 'maquetas_archivos/m1__v001__0'), pedazo));
    await assertFails(deleteDoc(doc(ver, 'maquetas_archivos/m1__v000__0')));
    await assertSucceeds(setDoc(doc(dueno, 'maquetas/m2'), { nombre: 'x' }));
    await assertSucceeds(setDoc(doc(dueno, 'maquetas_archivos/m1__v001__0'), pedazo));
    await assertFails(setDoc(doc(dueno, 'maquetas_archivos/m1__v002__0'), { ...pedazo, data: 'x'.repeat(700001) }));
    await assertSucceeds(deleteDoc(doc(dueno, 'maquetas_archivos/m1__v001__0')));
  });
});

describe('Resultados del perfilado (v21)', () => {
  const rutas = ['portal/perfilado', 'portal/perfilado_LAT_1'];
  test('los lee el administrador o el supervisor que los tenga habilitados; nadie más', async () => {
    for (const r of rutas) {
      await assertSucceeds(getDoc(doc(dueno, r)));
      await assertSucceeds(getDoc(doc(como('supPerfilado'), r)));
      for (const u of [supTodo, como('supPerfBaja'), como('opPerfilado'), op1, insp, como('emp1'), sinPerfil, anonimo]) await assertFails(getDoc(doc(u, r)), r);
    }
  });
  test('el resto de portal/ sigue igual y nadie escribe desde el portal', async () => {
    await assertSucceeds(getDoc(doc(supTodo, 'portal/termografia')));
    await assertSucceeds(getDoc(doc(como('supPerfilado'), 'portal/termografia')));
    await assertFails(getDoc(doc(op1, 'portal/termografia')));
    await assertSucceeds(getDocs(collection(dueno, 'portal')));
    for (const u of [dueno, como('supPerfilado')]) await assertFails(setDoc(doc(u, 'portal/perfilado'), { lineas: [1] }));
  });
});
