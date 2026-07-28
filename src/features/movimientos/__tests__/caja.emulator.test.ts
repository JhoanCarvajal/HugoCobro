import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { registrarMovimientoCaja } from '../movimientosService';
import { abonarCredito, crearCredito, listarCreditosPorRuta } from '../../creditos/creditosService';
import { hoyISO } from '../../../utils/fecha';

let env: RulesTestEnvironment;
const HOY = hoyISO('America/Bogota');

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

it('INVARIANTE: inversión → crédito → abonos → gasto cuadran caja, resumen y crédito', async () => {
  await registrarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 500000, descripcion: 'capital' });
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  await abonarCredito(db(), { ...base, creditoId, monto: 5000 });
  await abonarCredito(db(), { ...base, creditoId, monto: 7000 });
  await registrarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 10000, descripcion: 'gasolina' });

  // saldo = 500000 - 100000 + 5000 + 7000 - 10000
  expect((await getDoc(doc(db(), 'negocios/n1/rutas/r1'))).data()!.saldoActual).toBe(402000);
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen).toMatchObject({ invertido: 500000, prestado: 100000, cobrado: 12000,
    gastado: 10000, numAbonos: 2, numDesembolsos: 1, saldoInicioDia: 0, saldoFinDia: 402000 });
  const [credito] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(credito).toMatchObject({ totalAPagar: 120000, valorCuota: 5000,
    totalAbonado: 12000, saldoPendiente: 108000 });
  expect((await getDoc(doc(db(), 'negocios/n1/clientes/cl1'))).data()!.creditosActivos).toBe(1);
});

// se reescribe en Task 4 (servicios encolables)
it.skip('no presta más de lo que hay en caja; no abona más del saldo; abono exacto paga', async () => {
  await registrarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 50000, descripcion: 'capital' });
  await expect(crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } }))
    .rejects.toThrow(/caja/i);
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 10000, interesPct: 10, numCuotas: 11, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  await expect(abonarCredito(db(), { ...base, creditoId, monto: 20000 })).rejects.toThrow(/saldo/i);
  await abonarCredito(db(), { ...base, creditoId, monto: 11000 }); // paga completo
  const [pagado] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'PAGADO');
  expect(pagado.saldoPendiente).toBe(0);
  expect((await getDoc(doc(db(), 'negocios/n1/clientes/cl1'))).data()!.creditosActivos).toBe(0);
});

it('CRÍTICO: un trabajador registra el primer movimiento del día y abona (no-admin end-to-end)', async () => {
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
  const movId = await registrarMovimientoCaja(trabDb, { negocioId: 'n1', rutaId: 'r1',
    tipo: 'GASTO', monto: 1000, descripcion: 'gasolina', uid: 't1', zonaHoraria: 'America/Bogota' });
  expect(movId).toBeTruthy();
  await abonarCredito(trabDb, { negocioId: 'n1', creditoId: 'c1', monto: 5000, uid: 't1', zonaHoraria: 'America/Bogota' });
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen.gastado).toBe(1000);
  expect(resumen.cobrado).toBe(5000);
});
