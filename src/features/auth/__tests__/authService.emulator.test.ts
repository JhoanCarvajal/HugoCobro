import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { cargarPerfil } from '../authService';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'usuarios/u1'), { nombre: 'Pepe', apellido: 'P', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n1', activo: true, creadoEn: 1, creadoPor: 'a' });
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  });
});

const dbDe = (uid: string, claims: Record<string, unknown>) =>
  env.authenticatedContext(uid, claims).firestore() as never;

it('carga usuario + negocio vigente → no suspendido', async () => {
  const p = await cargarPerfil(dbDe('u1', { rol: 'trabajador', negocioId: 'n1' }), 'u1');
  expect(p.usuario.nombre).toBe('Pepe');
  expect(p.negocio?.nombre).toBe('N1');
  expect(typeof p.negocio?.activoHasta).toBe('number');
  expect(p.suspendido).toBe(false);
});

it('suscripción vencida → suspendido', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), 'negocios/n1'), { activoHasta: new Date(Date.now() - 1000) }, { merge: true }));
  const p = await cargarPerfil(dbDe('u1', { rol: 'trabajador', negocioId: 'n1' }), 'u1');
  expect(p.suspendido).toBe(true);
});
