// Pruebas de las reglas de seguridad de Firebase (firestore.rules) con el emulador oficial.
// Corren solas en GitHub (pestaña Actions) contra una base de mentira: no tocan nada real.
// Para correrlas en una compu con Java instalado:
//   npm i --no-save firebase-tools@15.39.0 @firebase/rules-unit-testing@5.0.2 firebase@12.19.0
//   cd tests/reglas && npx firebase emulators:exec --only firestore --project demo-portal "node --test reglas.test.mjs"
import { describe, test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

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
      'usuarios/op1': { nombre: 'Op 1', rol: 'operario', activo: true, cuadrilla: 'C1' },
      'usuarios/op2': { nombre: 'Op 2', rol: 'operario', activo: true, cuadrilla: 'C2' },
      'usuarios/inactivo': { nombre: 'Inactivo', rol: 'operario', activo: false, cuadrilla: 'C1' },
      'usuarios/insp': { nombre: 'Insp', rol: 'inspector', activo: true, cuadrilla: 'C1' },
      'ots/ot1': { cuadrilla: 'C1', estado: 'abierta', marcas: {} },
      'ots/ot2': { cuadrilla: 'C2', estado: 'abierta', marcas: {} },
      'ots/otCerrada': { cuadrilla: 'C1', estado: 'cerrada', marcas: {} },
      'reclamos/r1': { estado: 'Pendiente', linea: 'L1' },
      'remitos/rem1': { estado: 'emitido', destino: { nombre: 'Persona', tel: '000' } },
      'remitos_hist/2025': { lista: [] },
      'config/general': { colores: ['#000'] },
      'inv/panol': { stock: [] },
      'portal/termografia': { activos: [] },
      'tecnico/estado': { disparadores: [] },
      'errores/e1': { uid: 'op1', mensaje: 'x' },
      'conexiones/op1': { version: '1.0.0' },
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

describe('Recordatorios y poda', () => {
  test('los recordatorios son de cada uno', async () => {
    const r = { texto: 'Llamar', fecha: '2026-12-14' };
    await assertSucceeds(setDoc(doc(op1, 'usuarios/op1/recordatorios/a'), r));
    await assertFails(setDoc(doc(op1, 'usuarios/op2/recordatorios/a'), r));
    await assertFails(getDoc(doc(supTodo, 'usuarios/op1/recordatorios/a')));
    await assertFails(setDoc(doc(sinPerfil, 'usuarios/sinPerfil/recordatorios/a'), r));
    await assertFails(setDoc(doc(op1, 'usuarios/op1/recordatorios/b'), { texto: 'x'.repeat(201), fecha: '2026-12-14' }));
  });
  test('el inspector cambia el estado de un vano pero no agrega vanos ni crea tramos', async () => {
    await assertSucceeds(updateDoc(doc(insp, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' } } }));
    await assertFails(updateDoc(doc(insp, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' }, b: { estado: 'Pendiente' } } }));
    await assertFails(setDoc(doc(insp, 'poda_tramos/t2'), { vanos: {} }));
    await assertFails(updateDoc(doc(op1, 'poda_tramos/t1'), { vanos: { a: { estado: 'Certificado' } } }));
  });
});
