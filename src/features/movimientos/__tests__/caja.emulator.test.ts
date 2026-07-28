import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { encolarAbono, encolarMovimientoCaja } from '../movimientosService';
import { crearCredito, listarCreditosPorRuta } from '../../creditos/creditosService';
import { hoyISO } from '../../../utils/fecha';

let env: RulesTestEnvironment;
const HOY = hoyISO('America/Bogota');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: { registrarGastos: true } }, creadoEn: 1, creadoPor: 'sa' });
    await setDoc(doc(fs, 'negocios/n1/rutas/r1'), { nombre: 'R1', trabajadorId: 't1',
      supervisorId: 's1', activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1' });
    await setDoc(doc(fs, 'negocios/n1/clientes/cl1'), { rutaId: 'r1', nombre: 'Ana', apellido: 'D',
      documento: '1', direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null,
      observacion: '', activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1' });
  });
});

const db = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
const base = { negocioId: 'n1', rutaId: 'r1', uid: 'adm1', zonaHoraria: 'America/Bogota' };

it('INVARIANTE (encolable): inversión → crédito → abonos → gasto cuadran caja, resumen y crédito', async () => {
  await encolarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 500000, descripcion: 'capital' }).confirmado;
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  const [credito] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  await encolarAbono(db(), { ...base, credito, monto: 5000 }).confirmado;
  const [credito2] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  await encolarAbono(db(), { ...base, credito: credito2, monto: 7000 }).confirmado;
  await encolarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 10000, descripcion: 'gasolina' }).confirmado;

  expect((await getDoc(doc(db(), 'negocios/n1/rutas/r1'))).data()!.saldoActual).toBe(402000);
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen).toMatchObject({ invertido: 500000, prestado: 100000, cobrado: 12000,
    gastado: 10000, numAbonos: 2, numDesembolsos: 1 }); // saldoInicio/FinDia los pone el trigger (Task 5)
  const [final] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(final).toMatchObject({ totalAbonado: 12000, saldoPendiente: 108000 });
});

it('validaciones al capturar: sobrepago, crédito no activo y montos inválidos', async () => {
  await encolarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 50000, descripcion: 'capital' }).confirmado;
  await expect(crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } })).rejects.toThrow(/caja/i);
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 10000, interesPct: 10, numCuotas: 11, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  const [c] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(() => encolarAbono(db(), { ...base, credito: c, monto: 20000 })).toThrow(/saldo/i);
  expect(() => encolarAbono(db(), { ...base, credito: { ...c, estado: 'PAGADO' }, monto: 100 })).toThrow(/activo/i);
  expect(() => encolarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 0, descripcion: 'x' })).toThrow(/entero positivo/i);
  // pago exacto: el cliente deja saldo 0; PAGADO lo marca el trigger (Task 5)
  await encolarAbono(db(), { ...base, credito: c, monto: 11000 }).confirmado;
  const [pagado] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(pagado).toMatchObject({ totalAbonado: 11000, saldoPendiente: 0, estado: 'ACTIVO' });
});

it('CRÍTICO: un trabajador registra el primer movimiento del día y abona (no-admin end-to-end)', async () => {
  // (mismo arreglo interno que en Fase 1, cambiando las llamadas a encolar*)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'negocios/n1/rutas/r1'), { nombre: 'R1', trabajadorId: 't1',
      supervisorId: 's1', activa: true, saldoActual: 50000, creadoEn: 1, creadoPor: 'adm1' });
    await setDoc(doc(fs, 'negocios/n1/creditos/c1'), { rutaId: 'r1', clienteId: 'cl1',
      nombreCliente: 'Ana D', montoPrestado: 100000, interesPct: 20, totalAPagar: 120000,
      numCuotas: 24, valorCuota: 5000, tipoCobro: 'DIARIO', fechaInicio: '2026-07-01',
      fechaFinEstimada: '2026-07-24', observacion: '', estado: 'ACTIVO', totalAbonado: 80000,
      saldoPendiente: 40000, refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null,
      refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1' });
  });
  const trabDb = env.authenticatedContext('t1', { rol: 'trabajador', negocioId: 'n1' }).firestore() as never;
  await encolarMovimientoCaja(trabDb, { negocioId: 'n1', rutaId: 'r1', tipo: 'GASTO', monto: 1000,
    descripcion: 'gasolina', uid: 't1', zonaHoraria: 'America/Bogota' }).confirmado;
  await encolarAbono(trabDb, { negocioId: 'n1',
    credito: { id: 'c1', rutaId: 'r1', clienteId: 'cl1', saldoPendiente: 40000, estado: 'ACTIVO' },
    monto: 5000, uid: 't1', zonaHoraria: 'America/Bogota' }).confirmado;
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen.gastado).toBe(1000);
  expect(resumen.cobrado).toBe(5000);
});
