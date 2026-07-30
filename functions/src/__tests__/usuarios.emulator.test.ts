import * as admin from 'firebase-admin';
import { crearUsuarioImpl } from '../handlers/usuarios';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const deps = { db: app.firestore(), auth: app.auth() };
const SA = { uid: 'sa1', rol: 'superadmin' as const, negocioId: null };
const ADMIN = { uid: 'adm1', rol: 'admin' as const, negocioId: 'n1' };

// El resto de tests de este archivo asume que su negocio ('n1') está vigente:
// se siembra aquí para no romperlos al exigir vigencia en crear/editarUsuario.
beforeAll(async () => {
  await deps.db.doc('negocios/n1').set({ nombre: 'N1', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000),
    zonaHoraria: 'America/Bogota', permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
});

async function sembrarNegocioVencido(negocioId: string) {
  await deps.db.doc(`negocios/${negocioId}`).set({ nombre: 'Vencido', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() - 86400000),
    zonaHoraria: 'America/Bogota', permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
}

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

import { editarUsuarioImpl } from '../handlers/usuarios';

describe('editarUsuarioImpl', () => {
  async function sembrarTrabajador(negocioId: string) {
    const { uid } = await crearUsuarioImpl(deps, datos('trabajador', negocioId), ADMIN);
    return uid;
  }

  it('admin cambia rol de trabajador a supervisor (claims + doc)', async () => {
    const uid = await sembrarTrabajador('n1');
    await editarUsuarioImpl(deps, { uid, rol: 'supervisor' }, ADMIN);
    expect((await deps.auth.getUser(uid)).customClaims).toEqual({ rol: 'supervisor', negocioId: 'n1' });
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.rol).toBe('supervisor');
  });

  it('admin desactiva y reactiva (Auth disabled + doc.activo)', async () => {
    const uid = await sembrarTrabajador('n1');
    await editarUsuarioImpl(deps, { uid, activo: false }, ADMIN);
    expect((await deps.auth.getUser(uid)).disabled).toBe(true);
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.activo).toBe(false);
    await editarUsuarioImpl(deps, { uid, activo: true }, ADMIN);
    expect((await deps.auth.getUser(uid)).disabled).toBe(false);
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.activo).toBe(true);
  });

  it('anti-escalada: no promover a admin, no editar admin/otro negocio/uno mismo, no trabajador', async () => {
    const uid = await sembrarTrabajador('n1');
    // promover a admin/superadmin → rechazado por el tipo en runtime
    await expect(editarUsuarioImpl(deps, { uid, rol: 'admin' as never }, ADMIN)).rejects.toThrow();
    // editar usuario de otro negocio: sembrar directo por Admin SDK (crearUsuarioImpl no crea en otro negocio)
    const ajeno = await deps.auth.createUser({ email: `ajeno-${Date.now()}@test.com`, password: 'clave12345' });
    await deps.auth.setCustomUserClaims(ajeno.uid, { rol: 'trabajador', negocioId: 'n2' });
    await deps.db.doc(`usuarios/${ajeno.uid}`).set({ nombre: 'X', apellido: 'Y', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n2', activo: true, creadoEn: 1, creadoPor: 'seed' });
    await expect(editarUsuarioImpl(deps, { uid: ajeno.uid, activo: false }, ADMIN)).rejects.toThrow(/negocio/i);
    // editarse a sí mismo
    await expect(editarUsuarioImpl(deps, { uid: ADMIN.uid, activo: false }, ADMIN)).rejects.toThrow();
    // trabajador no autorizado
    await expect(editarUsuarioImpl(deps, { uid, activo: false },
      { uid: 't1', rol: 'trabajador', negocioId: 'n1' })).rejects.toThrow(/autorizado/i);
  });

  it('editar usuario ajeno no revela existencia: mismo error exista o no el uid (LOG-05)', async () => {
    // usuario real de OTRO negocio (n2)
    const ajeno = await deps.auth.createUser({ email: `oraculo-${Date.now()}@test.com`, password: 'clave12345' });
    await deps.db.doc(`usuarios/${ajeno.uid}`).set({ nombre: 'X', apellido: 'Y', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n2', activo: true, creadoEn: 1, creadoPor: 'seed' });
    const errAjeno = await editarUsuarioImpl(deps, { uid: ajeno.uid, activo: false }, ADMIN)
      .then(() => null, (e) => e.message);
    const errInexistente = await editarUsuarioImpl(deps, { uid: 'uid-inexistente-xyz', activo: false }, ADMIN)
      .then(() => null, (e) => e.message);
    expect(errAjeno).toBe(errInexistente);            // indistinguibles
    expect(errAjeno).toMatch(/no existe o no pertenece/i);
  });
});

describe('vigencia: negocio vencido bloquea crear/editar usuario (admin)', () => {
  it('admin de negocio VENCIDO no crea usuarios', async () => {
    await sembrarNegocioVencido('nv1');
    const ADMIN_NV1 = { uid: 'admnv1', rol: 'admin' as const, negocioId: 'nv1' };
    await expect(crearUsuarioImpl(deps, datos('trabajador', 'nv1'), ADMIN_NV1)).rejects.toThrow(/vencida/i);
  });

  it('admin de negocio VENCIDO no edita usuarios', async () => {
    await sembrarNegocioVencido('nv2');
    const trabajador = await deps.auth.createUser({ email: `trabvenc-${Date.now()}@test.com`, password: 'clave12345' });
    await deps.auth.setCustomUserClaims(trabajador.uid, { rol: 'trabajador', negocioId: 'nv2' });
    await deps.db.doc(`usuarios/${trabajador.uid}`).set({ nombre: 'X', apellido: 'Y', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'nv2', activo: true, creadoEn: 1, creadoPor: 'seed' });
    const ADMIN_NV2 = { uid: 'admnv2', rol: 'admin' as const, negocioId: 'nv2' };
    await expect(editarUsuarioImpl(deps, { uid: trabajador.uid, activo: false }, ADMIN_NV2))
      .rejects.toThrow(/vencida/i);
  });

  it('superadmin queda EXENTO de la vigencia (activarNegocio no aplica aquí, pero crearUsuario sí)', async () => {
    await sembrarNegocioVencido('nv3');
    const { uid } = await crearUsuarioImpl(deps, datos('admin', 'nv3'), SA);
    expect((await deps.auth.getUser(uid)).customClaims).toEqual({ rol: 'admin', negocioId: 'nv3' });
  });
});
