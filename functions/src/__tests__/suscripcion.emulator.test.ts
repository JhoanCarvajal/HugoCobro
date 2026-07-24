import * as admin from 'firebase-admin';
import { activarNegocioImpl } from '../handlers/suscripcion';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const SA = { uid: 'sa1', rol: 'superadmin' as const, negocioId: null };
const DIA = 86400000;

it('negocio vencido: los 30 días cuentan desde hoy', async () => {
  await db.doc('negocios/nv').set({ nombre: 'V', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() - 10 * DIA) });
  const { activoHastaNuevo } = await activarNegocioImpl({ db }, { negocioId: 'nv', monto: 50000 }, SA);
  expect(activoHastaNuevo).toBeGreaterThan(Date.now() + 29 * DIA);
  expect(activoHastaNuevo).toBeLessThan(Date.now() + 31 * DIA);
  const pagos = await db.collection('negocios/nv/pagosSuscripcion').get();
  expect(pagos.size).toBe(1);
  expect(pagos.docs[0].data()).toMatchObject({ monto: 50000, diasActivados: 30, medio: 'TRANSFERENCIA' });
});

it('negocio vigente: los días se SUMAN al vencimiento actual', async () => {
  const hasta = Date.now() + 5 * DIA;
  await db.doc('negocios/ng').set({ nombre: 'G', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(hasta) });
  const { activoHastaNuevo } = await activarNegocioImpl({ db }, { negocioId: 'ng', monto: 50000 }, SA);
  expect(activoHastaNuevo).toBe(hasta + 30 * DIA);
});

it('solo superadmin', async () => {
  await expect(activarNegocioImpl({ db }, { negocioId: 'ng', monto: 1 },
    { uid: 'a', rol: 'admin', negocioId: 'ng' })).rejects.toThrow();
});
