import * as admin from 'firebase-admin';
import { crearUsuarioImpl } from '../handlers/usuarios';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const deps = { db: app.firestore(), auth: app.auth() };
const SA = { uid: 'sa1', rol: 'superadmin' as const, negocioId: null };
const ADMIN = { uid: 'adm1', rol: 'admin' as const, negocioId: 'n1' };

function datos(rol: 'admin' | 'supervisor' | 'trabajador', negocioId: string) {
  return {
    email: `${rol}-${Date.now()}@test.com`, contrasena: 'clave12345',
    nombre: 'Test', apellido: 'User', telefono: '300', documento: '123',
    rol, negocioId,
  };
}

it('superadmin crea un admin con claims y doc', async () => {
  const { uid } = await crearUsuarioImpl(deps, datos('admin', 'n1'), SA);
  const user = await deps.auth.getUser(uid);
  expect(user.customClaims).toEqual({ rol: 'admin', negocioId: 'n1' });
  const doc = await deps.db.doc(`usuarios/${uid}`).get();
  expect(doc.data()).toMatchObject({ rol: 'admin', negocioId: 'n1', activo: true });
});

it('admin crea trabajador SOLO en su negocio', async () => {
  const { uid } = await crearUsuarioImpl(deps, datos('trabajador', 'n1'), ADMIN);
  expect((await deps.auth.getUser(uid)).customClaims).toEqual({ rol: 'trabajador', negocioId: 'n1' });
  await expect(crearUsuarioImpl(deps, datos('trabajador', 'n2'), ADMIN)).rejects.toThrow();
  await expect(crearUsuarioImpl(deps, datos('admin', 'n1'), ADMIN)).rejects.toThrow();
});

it('trabajador no puede crear usuarios', async () => {
  await expect(crearUsuarioImpl(deps, datos('trabajador', 'n1'),
    { uid: 't1', rol: 'trabajador', negocioId: 'n1' })).rejects.toThrow();
});
