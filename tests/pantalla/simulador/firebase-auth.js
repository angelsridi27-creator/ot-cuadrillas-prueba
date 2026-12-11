// Simulador del ingreso. La contraseña de todos los usuarios de prueba es 123456.
let usuario = JSON.parse(localStorage.getItem('simUsuario') || 'null');
const cbs = [];
const conToken = u => u && { ...u, getIdToken: async () => 'token-de-prueba' };
export function getAuth() { return { get currentUser() { return conToken(usuario); } }; }
export function onAuthStateChanged(a, cb) { cbs.push(cb); setTimeout(() => cb(conToken(usuario)), 30); return () => {}; }
export async function signInWithEmailAndPassword(a, email, clave) {
  if (clave !== '123456') { const e = new Error('Credenciales inválidas'); e.code = 'auth/invalid-credential'; throw e; }
  usuario = { uid: 'u-' + email.toLowerCase(), email: email.toLowerCase() };
  localStorage.setItem('simUsuario', JSON.stringify(usuario));
  cbs.forEach(cb => cb(conToken(usuario)));
  return { user: conToken(usuario) };
}
export async function signOut() { usuario = null; localStorage.removeItem('simUsuario'); cbs.forEach(cb => cb(null)); }
export async function updatePassword() {}
export async function createUserWithEmailAndPassword() { return { user: { uid: 'nuevo' } }; }
