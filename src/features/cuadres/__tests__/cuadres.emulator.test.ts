import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { consultarCuadreVigente } from '../cuadresService';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  });
});
afterAll(() => env.cleanup());

it('devuelve el cuadre vigente del día (y null si no hay)', async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
    await setDoc(doc(fs, 'negocios/n1/rutas/r1'), { nombre: 'R1', trabajadorId: 't1',
      supervisorId: 's1', activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'a' });
    const base = { rutaId: 'r1', fechaDia: '2026-07-27', cobrado: 5000, gastado: 0, ingresado: 0,
      invertido: 0, retirado: 0, prestado: 0, saldoEsperado: 100000, efectivoContado: 98000,
      diferencia: -2000, observacion: '', cerradoPor: 's1', creadoEn: 1 };
    await setDoc(doc(fs, 'negocios/n1/cuadres/q1'), { ...base, version: 1, esVigente: false });
    await setDoc(doc(fs, 'negocios/n1/cuadres/q2'), { ...base, efectivoContado: 100000, diferencia: 0, version: 2, esVigente: true });
  });
  const adminDb = env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
  const vigente = await consultarCuadreVigente(adminDb, 'n1', 'r1', '2026-07-27');
  expect(vigente).toMatchObject({ version: 2, diferencia: 0, esVigente: true });
  expect(await consultarCuadreVigente(adminDb, 'n1', 'r1', '2026-07-28')).toBeNull();
});
