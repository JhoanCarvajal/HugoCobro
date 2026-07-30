import * as admin from 'firebase-admin';
import { anularMovimientoImpl } from '../handlers/movimientos';
import { refinanciarCreditoImpl } from '../handlers/creditos';
import { cerrarCuadreImpl } from '../handlers/cuadres';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const ADMIN = { uid: 'adm1', rol: 'admin' as const, negocioId: 'nop' };
const NEG = 'negocios/nop';

async function sembrar() {
  await db.doc(NEG).set({ nombre: 'Op', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000),
    zonaHoraria: 'America/Bogota',
    permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  await db.doc(`${NEG}/rutas/r1`).set({ nombre: 'R1', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/clientes/cl1`).set({ rutaId: 'r1', nombre: 'Ana', apellido: 'D',
    documento: '1', direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null,
    observacion: '', activo: true, creditosActivos: 1, creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'ACTIVO', totalAbonado: 80000, saldoPendiente: 40000,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
    creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/movimientos/ab1`).set({ tipo: 'ABONO', rutaId: 'r1', monto: 5000,
    afectaCaja: true, fecha: 1, fechaDia: '2026-07-20', descripcion: '', creditoId: 'c1',
    clienteId: 'cl1', creditoNuevoId: null, registradoPor: 't1', estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: 1 });
  await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-20`).set({ rutaId: 'r1', fechaDia: '2026-07-20',
    cobrado: 5000, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
    numAbonos: 1, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0,
    numDesembolsos: 0, saldoInicioDia: 95000, saldoFinDia: 100000 });
}

beforeEach(async () => {
  await fetch('http://127.0.0.1:8085/emulator/v1/projects/demo-hugocobro/databases/(default)/documents',
    { method: 'DELETE' });
  await sembrar();
});

it('anularMovimiento: contra-asiento, original ANULADO y agregados revertidos', async () => {
  const { anulacionId } = await anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'error de digitación' }, ADMIN);
  const anulacion = (await db.doc(`${NEG}/movimientos/${anulacionId}`).get()).data()!;
  expect(anulacion).toMatchObject({ tipo: 'ANULACION', afectaCaja: false, monto: 5000,
    anulaMovimientoId: 'ab1', motivoAnulacion: 'error de digitación', estado: 'VIGENTE' });
  expect((await db.doc(`${NEG}/movimientos/ab1`).get()).data()!.estado).toBe('ANULADO');
  expect((await db.doc(`${NEG}/rutas/r1`).get()).data()!.saldoActual).toBe(95000);
  const res = (await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-20`).get()).data()!;
  expect(res.cobrado).toBe(0); expect(res.numAbonos).toBe(0);
  const cred = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(cred.totalAbonado).toBe(75000); expect(cred.saldoPendiente).toBe(45000);
  // doble anulación rechazada
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, ADMIN)).rejects.toThrow();
});

it('refinanciarCredito: viejo REFINANCIADO, nuevo con saldo+adicional, caja solo baja el adicional', async () => {
  const { creditoNuevoId } = await refinanciarCreditoImpl({ db }, {
    negocioId: 'nop', creditoId: 'c1', interesPct: 20, numCuotas: 12,
    tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 60000,
  }, ADMIN);
  const viejo = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(viejo.estado).toBe('REFINANCIADO');
  expect(viejo.refinanciadoPorId).toBe(creditoNuevoId);
  const nuevo = (await db.doc(`${NEG}/creditos/${creditoNuevoId}`).get()).data()!;
  expect(nuevo).toMatchObject({ montoPrestado: 100000, totalAPagar: 120000, valorCuota: 10000,
    saldoTransferido: 40000, dineroAdicional: 60000, refinanciaDeId: 'c1', estado: 'ACTIVO',
    totalAbonado: 0, saldoPendiente: 120000 });
  expect((await db.doc(`${NEG}/rutas/r1`).get()).data()!.saldoActual).toBe(40000); // 100000 - 60000
  const movs = await db.collection(`${NEG}/movimientos`)
    .where('creditoNuevoId', '==', creditoNuevoId).get();
  expect(movs.docs.map((d) => d.data().tipo).sort()).toEqual(['REFINANCIACION']);
});

it('cerrarCuadre: foto de totales, diferencia y versionado', async () => {
  const r1 = await cerrarCuadreImpl({ db },
    { negocioId: 'nop', rutaId: 'r1', fechaDia: '2026-07-20', efectivoContado: 98000 }, ADMIN);
  expect(r1.diferencia).toBe(-2000); // contado 98000 - esperado 100000
  const r2 = await cerrarCuadreImpl({ db },
    { negocioId: 'nop', rutaId: 'r1', fechaDia: '2026-07-20', efectivoContado: 100000 }, ADMIN);
  const c1 = (await db.doc(`${NEG}/cuadres/${r1.cuadreId}`).get()).data()!;
  const c2 = (await db.doc(`${NEG}/cuadres/${r2.cuadreId}`).get()).data()!;
  expect(c1.version).toBe(1); expect(c1.esVigente).toBe(false);
  expect(c2.version).toBe(2); expect(c2.esVigente).toBe(true);
  expect(c2).toMatchObject({ cobrado: 5000, saldoEsperado: 100000, diferencia: 0 });
});

it('no se puede anular un ABONO de un crédito REFINANCIADO', async () => {
  await refinanciarCreditoImpl({ db }, { negocioId: 'nop', creditoId: 'c1', interesPct: 20,
    numCuotas: 12, tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 0 }, ADMIN);
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, ADMIN)).rejects.toThrow(/refinanciado/i);
});

it('anular el abono final revive el crédito y restaura creditosActivos del cliente', async () => {
  // Estado de partida: el crédito quedó PAGADO por el abono ab1 y el trigger
  // ya descontó el contador del cliente (creditosActivos: 0).
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'PAGADO', totalAbonado: 120000, saldoPendiente: 0,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
    creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/clientes/cl1`).update({ creditosActivos: 0 });

  await anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'abono duplicado' }, ADMIN);

  const cred = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(cred.estado).toBe('ACTIVO');
  expect(cred.totalAbonado).toBe(115000);
  expect(cred.saldoPendiente).toBe(5000);

  const cli = (await db.doc(`${NEG}/clientes/cl1`).get()).data()!;
  expect(cli.creditosActivos).toBe(1);
});

it('anular con negocioId ajeno no revela existencia del movimiento (LOG-05)', async () => {
  const AJENO = { uid: 'z1', rol: 'admin' as const, negocioId: 'otro' };
  // Exista (ab1) o no (no-existe) el movimiento, el error debe ser el MISMO (pertenencia).
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, AJENO)).rejects.toThrow(/no perteneces/i);
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'no-existe', motivo: 'x' }, AJENO)).rejects.toThrow(/no perteneces/i);
});

it('refinanciar con negocioId ajeno no revela existencia del crédito (LOG-05)', async () => {
  const AJENO = { uid: 'z1', rol: 'admin' as const, negocioId: 'otro' };
  const base = { interesPct: 20, numCuotas: 12, tipoCobro: 'DIARIO' as const,
    fechaInicio: '2026-08-01', dineroAdicional: 0 };
  await expect(refinanciarCreditoImpl({ db },
    { negocioId: 'nop', creditoId: 'c1', ...base }, AJENO)).rejects.toThrow(/no perteneces/i);
  await expect(refinanciarCreditoImpl({ db },
    { negocioId: 'nop', creditoId: 'no-existe', ...base }, AJENO)).rejects.toThrow(/no perteneces/i);
});

// ÚLTIMO test del bloque: vence el negocio DESPUÉS de sembrar, para no afectar los tests previos
// (que dependen de que 'nop' esté vigente).
it('operar en negocio VENCIDO es rechazado por vigencia (admin, supervisor, trabajador)', async () => {
  await db.doc(NEG).update({ activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() - 86400000) });
  const SUPERVISOR = { uid: 's1', rol: 'supervisor' as const, negocioId: 'nop' };
  const TRABAJADOR = { uid: 't1', rol: 'trabajador' as const, negocioId: 'nop' };
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, ADMIN)).rejects.toThrow(/vencida/i);
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, SUPERVISOR)).rejects.toThrow(/vencida/i);
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, TRABAJADOR)).rejects.toThrow(/vencida/i);
  await expect(refinanciarCreditoImpl({ db }, { negocioId: 'nop', creditoId: 'c1', interesPct: 20,
    numCuotas: 12, tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 0 }, ADMIN))
    .rejects.toThrow(/vencida/i);
  await expect(cerrarCuadreImpl({ db },
    { negocioId: 'nop', rutaId: 'r1', fechaDia: '2026-07-20', efectivoContado: 100000 }, ADMIN))
    .rejects.toThrow(/vencida/i);
});
