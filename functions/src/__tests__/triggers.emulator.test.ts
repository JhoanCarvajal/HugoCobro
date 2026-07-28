import * as admin from 'firebase-admin';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const NEG = 'negocios/ntr';

async function esperar(cond: () => Promise<boolean>, ms = 8000): Promise<void> {
  const inicio = Date.now();
  while (Date.now() - inicio < ms) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('timeout esperando al trigger');
}

function movimiento(extra: Record<string, unknown>) {
  return {
    tipo: 'ABONO', rutaId: 'r1', monto: 5000, afectaCaja: true,
    fecha: admin.firestore.Timestamp.now(), fechaDia: '2026-07-27', descripcion: '',
    creditoId: 'c1', clienteId: 'cl1', creditoNuevoId: null, registradoPor: 't1',
    estado: 'VIGENTE', anulaMovimientoId: null, motivoAnulacion: null,
    creadoEn: admin.firestore.Timestamp.now(), capturadoEn: Date.now(), ...extra,
  };
}

beforeEach(async () => {
  await fetch('http://127.0.0.1:8085/emulator/v1/projects/demo-hugocobro/databases/(default)/documents',
    { method: 'DELETE' });
  await db.doc(NEG).set({ nombre: 'T', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000),
    zonaHoraria: 'America/Bogota', permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  await db.doc(`${NEG}/rutas/r1`).set({ nombre: 'R1', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 105000, creadoEn: 1, creadoPor: 'a' });
  await db.doc(`${NEG}/clientes/cl1`).set({ rutaId: 'r1', nombre: 'Ana', apellido: 'D', documento: '1',
    direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null, observacion: '',
    activo: true, creditosActivos: 1, creadoEn: 1, creadoPor: 'a' });
  await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-27`).set({ rutaId: 'r1', fechaDia: '2026-07-27',
    cobrado: 5000, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
    numAbonos: 1, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0 });
});

it('ABONO final: marca PAGADO, descuenta creditosActivos y fija saldos del día', async () => {
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '',
    estado: 'ACTIVO', totalAbonado: 120000, saldoPendiente: 0, refinanciaDeId: null,
    saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'a' });
  await db.collection(`${NEG}/movimientos`).add(movimiento({}));
  await esperar(async () => (await db.doc(`${NEG}/creditos/c1`).get()).data()!.estado === 'PAGADO');
  expect((await db.doc(`${NEG}/clientes/cl1`).get()).data()!.creditosActivos).toBe(0);
  const resumen = (await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-27`).get()).data()!;
  expect(resumen.saldoFinDia).toBe(105000);      // saldoActual de la ruta
  expect(resumen.saldoInicioDia).toBe(100000);   // 105000 − neto del día (cobrado 5000)
});

it('sobrepago detectado: crea alerta y no revienta', async () => {
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '',
    estado: 'ACTIVO', totalAbonado: 121000, saldoPendiente: -1000, refinanciaDeId: null,
    saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'a' });
  await db.collection(`${NEG}/movimientos`).add(movimiento({}));
  await esperar(async () => !(await db.collection(`${NEG}/alertas`).where('tipo', '==', 'SOBREPAGO').get()).empty);
  const alerta = (await db.collection(`${NEG}/alertas`).get()).docs[0].data();
  expect(alerta).toMatchObject({ tipo: 'SOBREPAGO', creditoId: 'c1', resuelta: false });
});

it('ignora movimientos con afectaCaja false', async () => {
  await db.collection(`${NEG}/movimientos`).add(movimiento({ tipo: 'REFINANCIACION', afectaCaja: false }));
  await new Promise((r) => setTimeout(r, 1500));
  expect((await db.collection(`${NEG}/alertas`).get()).empty).toBe(true);
});
