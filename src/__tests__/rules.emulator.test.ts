import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';

let env: RulesTestEnvironment;
const NEG = 'negocios/n1';
const EN_UN_ANO = Date.now() + 365 * 86400000;

const PERMISOS_BASE = {
  crearClientes: true, editarClientes: true, crearCreditos: false, refinanciarCreditos: false,
  registrarGastos: false, registrarIngresos: true, registrarInversiones: false,
  registrarRetiros: false, verSaldoCaja: false, verResumenDiario: true,
  anularMovimientos: false, hacerCuadre: false,
};

function mov(extra: Record<string, unknown> = {}) {
  return {
    tipo: 'ABONO', rutaId: 'r1', monto: 5000, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: '2026-07-23', descripcion: '',
    creditoId: 'c1', clienteId: 'cl1', creditoNuevoId: null,
    registradoPor: 'trab1', estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: serverTimestamp(), ...extra,
  };
}

function resumen(rutaId: string, fechaDia: string) {
  return {
    rutaId, fechaDia,
    cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
    numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0,
    saldoInicioDia: 0, saldoFinDia: 0,
  };
}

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
    await setDoc(doc(fs, NEG), {
      nombre: 'Negocio 1', activo: true, activoHasta: new Date(EN_UN_ANO),
      zonaHoraria: 'America/Bogota',
      permisos: { supervisor: { ...PERMISOS_BASE, registrarGastos: true, hacerCuadre: true }, trabajador: PERMISOS_BASE },
      creadoEn: 1, creadoPor: 'sa',
    });
    await setDoc(doc(fs, `${NEG}/rutas/r1`), {
      nombre: 'Ruta 1', trabajadorId: 'trab1', supervisorId: 'sup1',
      activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/clientes/cl1`), {
      rutaId: 'r1', nombre: 'Ana', apellido: 'Diaz', documento: '1', direccionCasa: '',
      direccionNegocio: '', telefono: '', telefono2: null, observacion: '',
      activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/creditos/c1`), {
      rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D', montoPrestado: 100000,
      interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
      tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
      observacion: '', estado: 'ACTIVO', totalAbonado: 80000, saldoPendiente: 40000,
      refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null,
      refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/rutas/r3`), {
      nombre: 'Ruta 1', trabajadorId: 'trab1', supervisorId: 'sup1',
      activa: false, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/movimientos/m1`), mov());
  });
});

const trab = () => env.authenticatedContext('trab1', { rol: 'trabajador', negocioId: 'n1' }).firestore();
const ajeno = () => env.authenticatedContext('x9', { rol: 'trabajador', negocioId: 'n2' }).firestore();
const admin1 = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore();

it('trabajador de la ruta crea un ABONO', async () => {
  await assertSucceeds(setDoc(doc(trab(), `${NEG}/movimientos/m2`), mov({ registradoPor: 'trab1' })));
});

it('trabajador sin permiso no crea GASTO; supervisor con permiso sí', async () => {
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m3`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null })));
  const sup = env.authenticatedContext('sup1', { rol: 'supervisor', negocioId: 'n1' }).firestore();
  await assertSucceeds(setDoc(doc(sup, `${NEG}/movimientos/m4`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null, registradoPor: 'sup1' })));
});

it('NADIE borra ni edita movimientos (ni el admin)', async () => {
  await assertFails(deleteDoc(doc(admin1(), `${NEG}/movimientos/m1`)));
  await assertFails(updateDoc(doc(admin1(), `${NEG}/movimientos/m1`), { monto: 1 }));
  await assertFails(deleteDoc(doc(trab(), `${NEG}/movimientos/m1`)));
});

it('movimiento inexistente resuelve como no-existente (no permission-denied); ruta ajena existente sigue denegada', async () => {
  await assertSucceeds(getDoc(doc(trab(), `${NEG}/movimientos/no-existe`)));
  const otro = env.authenticatedContext('otro', { rol: 'trabajador', negocioId: 'n1' }).firestore();
  await assertFails(getDoc(doc(otro, `${NEG}/movimientos/m1`)));
});

it('usuario de otro negocio no lee nada de n1', async () => {
  await assertFails(getDoc(doc(ajeno(), `${NEG}/clientes/cl1`)));
  await assertFails(getDoc(doc(ajeno(), NEG)));
});

it('trabajador que no pertenece a la ruta no crea ABONO en ella', async () => {
  const otro = env.authenticatedContext('otro', { rol: 'trabajador', negocioId: 'n1' }).firestore();
  await assertFails(setDoc(doc(otro, `${NEG}/movimientos/m5`), mov({ registradoPor: 'otro' })));
});

it('negocio con suscripción vencida bloquea lectura (pero permite leer el negocio para mostrar aviso)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    updateDoc(doc(ctx.firestore(), NEG), { activoHasta: new Date(Date.now() - 1000) }));
  await assertFails(getDoc(doc(trab(), `${NEG}/clientes/cl1`)));
  await assertSucceeds(getDoc(doc(trab(), NEG)));
});

it('superadmin lee todo', async () => {
  const sa = env.authenticatedContext('sa', { rol: 'superadmin', negocioId: null }).firestore();
  await assertSucceeds(getDoc(doc(sa, `${NEG}/clientes/cl1`)));
});

it('resumen cross-ruta bloqueado', async () => {
  await assertFails(setDoc(
    doc(trab(), `${NEG}/resumenesDiarios/r2_2026-07-23`), resumen('r1', '2026-07-23'),
  ));
  await assertSucceeds(setDoc(
    doc(trab(), `${NEG}/resumenesDiarios/r1_2026-07-23`), resumen('r1', '2026-07-23'),
  ));
});

it('operador lee el resumen de su ruta aunque no exista aún; el de otra ruta no', async () => {
  await assertSucceeds(getDoc(doc(trab(), `${NEG}/resumenesDiarios/r1_2099-01-01`)));
  await assertFails(getDoc(doc(trab(), `${NEG}/resumenesDiarios/r2_2099-01-01`)));
});

it('abono no supera saldo', async () => {
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m6`), mov({ monto: 50000 })));
});

it('DESEMBOLSO legítimo: crédito nuevo + desembolso en el mismo batch es permitido', async () => {
  // admin1() es un actor con crearCreditos; el camino de regla es idéntico para un trabajador con ese permiso.
  const db = admin1();
  const batch = writeBatch(db);
  batch.set(doc(db, `${NEG}/creditos/c2`), {
    rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D', montoPrestado: 100000,
    interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'ACTIVO', totalAbonado: 0, saldoPendiente: 120000,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null,
    refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
  });
  batch.set(doc(db, `${NEG}/movimientos/d1`),
    mov({ tipo: 'DESEMBOLSO', creditoId: 'c2', clienteId: 'cl1', monto: 100000, registradoPor: 'adm1' }));
  await assertSucceeds(batch.commit());
});

it('DESEMBOLSO fantasma: contra un crédito preexistente es rechazado (LOG-03)', async () => {
  const db = admin1();
  // c1 ya existe (sembrado), ACTIVO, rutaId r1, montoPrestado 100000. Sin crearlo en el batch.
  await assertFails(setDoc(doc(db, `${NEG}/movimientos/d2`),
    mov({ tipo: 'DESEMBOLSO', creditoId: 'c1', clienteId: 'cl1', monto: 100000, registradoPor: 'adm1' })));
});

it('no se falsifica PAGADO', async () => {
  await assertFails(updateDoc(doc(trab(), `${NEG}/creditos/c1`),
    { estado: 'PAGADO', saldoPendiente: 0, totalAbonado: 80000 }));
  await assertSucceeds(updateDoc(doc(trab(), `${NEG}/creditos/c1`),
    { totalAbonado: 85000, saldoPendiente: 35000 }));
  await assertFails(updateDoc(doc(trab(), `${NEG}/creditos/c1`),
    { totalAbonado: 120000, saldoPendiente: 0, estado: 'PAGADO' }));
});

it('ruta inactiva bloquea escrituras', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `${NEG}/creditos/c3`), {
      rutaId: 'r3', clienteId: 'cl1', nombreCliente: 'Ana D', montoPrestado: 100000,
      interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
      tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
      observacion: '', estado: 'ACTIVO', totalAbonado: 0, saldoPendiente: 120000,
      refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null,
      refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
    });
  });
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m7`),
    mov({ rutaId: 'r3', creditoId: 'c3', monto: 5000 })));
});

it('trabajador puede actualizar solo saldoActual de su ruta', async () => {
  await assertSucceeds(updateDoc(doc(trab(), `${NEG}/rutas/r1`), { saldoActual: 999 }));
  await assertFails(updateDoc(doc(trab(), `${NEG}/rutas/r1`), { nombre: 'Hack' }));
});

it('fecha debe ser serverTimestamp', async () => {
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m8`), mov({ fecha: new Date() })));
});

it('gasto sin descripción bloqueado', async () => {
  const sup = env.authenticatedContext('sup1', { rol: 'supervisor', negocioId: 'n1' }).firestore();
  await assertFails(setDoc(doc(sup, `${NEG}/movimientos/m9`),
    mov({ tipo: 'GASTO', descripcion: '', creditoId: null, clienteId: null, registradoPor: 'sup1' })));
});

it('editarClientes no permite falsificar el contador', async () => {
  await assertFails(updateDoc(doc(trab(), `${NEG}/clientes/cl1`),
    { nombre: 'Ana María', creditosActivos: 99 }));
  await assertSucceeds(updateDoc(doc(trab(), `${NEG}/clientes/cl1`),
    { nombre: 'Ana María' }));
  await assertSucceeds(updateDoc(doc(trab(), `${NEG}/clientes/cl1`),
    { creditosActivos: 1 }));
});

it('admin bloqueado al vencer la suscripción', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    updateDoc(doc(ctx.firestore(), NEG), { activoHasta: new Date(Date.now() - 1000) }));
  await assertFails(getDoc(doc(admin1(), `${NEG}/clientes/cl1`)));
  await assertFails(setDoc(doc(admin1(), `${NEG}/rutas/r2`), {
    nombre: 'Ruta 2', trabajadorId: 'trab2', supervisorId: 'sup1',
    activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
  }));
  await assertSucceeds(getDoc(doc(admin1(), NEG)));
});

it('alertas: solo el admin lee; nadie escribe desde el cliente', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), `${NEG}/alertas/a1`), { tipo: 'SOBREPAGO', movimientoId: 'm1',
      creditoId: 'c1', detalle: '', creadoEn: 1, resuelta: false }));
  await assertSucceeds(getDoc(doc(admin1(), `${NEG}/alertas/a1`)));
  await assertFails(getDoc(doc(trab(), `${NEG}/alertas/a1`)));
  await assertFails(setDoc(doc(admin1(), `${NEG}/alertas/a2`), { tipo: 'X' }));
});

it('admin lista usuarios de su negocio; trabajador no; ni de otro negocio', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'usuarios/u-n1'), { nombre: 'Ana', rol: 'trabajador', negocioId: 'n1', activo: true });
    await setDoc(doc(fs, 'usuarios/u-n2'), { nombre: 'Beto', rol: 'trabajador', negocioId: 'n2', activo: true });
  });
  const adminDb = env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore();
  const q = query(collection(adminDb, 'usuarios'), where('negocioId', '==', 'n1'));
  await assertSucceeds(getDocs(q));
  // de otro negocio: denegado
  const q2 = query(collection(adminDb, 'usuarios'), where('negocioId', '==', 'n2'));
  await assertFails(getDocs(q2));
  // trabajador no lista usuarios
  const qt = query(collection(trab(), 'usuarios'), where('negocioId', '==', 'n1'));
  await assertFails(getDocs(qt));
});

it('admin edita permisos del negocio; trabajador no', async () => {
  await assertSucceeds(updateDoc(doc(admin1(), NEG), {
    permisos: { supervisor: { hacerCuadre: false }, trabajador: { crearClientes: true } },
  }));
  await assertFails(updateDoc(doc(trab(), NEG), {
    permisos: { supervisor: {}, trabajador: {} },
  }));
});

it('alertas: admin marca resuelta; no otro campo; no-admin no', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), `${NEG}/alertas/al1`), {
      tipo: 'SOBREPAGO', movimientoId: 'm1', creditoId: 'c1', detalle: '',
      creadoEn: 1, resuelta: false,
    }));
  // admin marca resuelta
  await assertSucceeds(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { resuelta: true }));
  // admin NO puede cambiar otro campo
  await assertFails(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { detalle: 'hackeado' }));
  await assertFails(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { resuelta: false, tipo: 'X' }));
  // admin poniendo resuelta:false ahora se rechaza (solo se puede resolver, no reabrir)
  await assertFails(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { resuelta: false }));
  // trabajador no puede
  await assertFails(updateDoc(doc(trab(), `${NEG}/alertas/al1`), { resuelta: true }));
});
