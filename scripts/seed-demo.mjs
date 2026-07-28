// Siembra un escenario de prueba completo contra los EMULADORES (Admin SDK, ignora reglas).
// Uso:
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
//   GCLOUD_PROJECT=demo-hugocobro node scripts/seed-demo.mjs
//
// Crea: negocio activo, admin, supervisor, trabajador, ruta con caja (inversión 500.000),
// un cliente y un crédito activo (100.000 al 20%, 24 cuotas diarias → cuota 5.000) listo para cobrar.
import admin from 'firebase-admin';

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-hugocobro' });
const db = admin.firestore();
const auth = admin.auth();
const DIA = 86400000;
const CLAVE = 'demo12345';

const PERMISOS_DEFECTO = {
  supervisor: { crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: true,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: true, registrarRetiros: true,
    verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: true },
  trabajador: { crearClientes: true, editarClientes: false, crearCreditos: false, refinanciarCreditos: false,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: false, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false },
};

const hoyISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());

async function crearUsuario(email, rol, negocioId, nombre, apellido) {
  let u;
  try { u = await auth.getUserByEmail(email); }
  catch { u = await auth.createUser({ email, password: CLAVE }); }
  await auth.setCustomUserClaims(u.uid, { rol, negocioId });
  await db.doc(`usuarios/${u.uid}`).set({
    nombre, apellido, telefono: '3000000000', documento: '100', rol, negocioId,
    activo: true, creadoEn: Date.now(), creadoPor: 'seed',
  });
  return u.uid;
}

async function main() {
  // Negocio
  const negocioRef = db.collection('negocios').doc('demo');
  await negocioRef.set({
    nombre: 'Cobros Demo', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * DIA),
    zonaHoraria: 'America/Bogota', permisos: PERMISOS_DEFECTO,
    creadoEn: Date.now(), creadoPor: 'seed',
  });
  const negocioId = 'demo';

  // Usuarios
  const adminUid = await crearUsuario('admin@demo.com', 'admin', negocioId, 'Admin', 'Demo');
  const supUid = await crearUsuario('super@demo.com', 'supervisor', negocioId, 'Sofía', 'Supervisora');
  const trabUid = await crearUsuario('cobra@demo.com', 'trabajador', negocioId, 'Carlos', 'Cobrador');

  // Ruta
  const rutaRef = negocioRef.collection('rutas').doc('centro');
  await rutaRef.set({
    nombre: 'Centro', trabajadorId: trabUid, supervisorId: supUid,
    activa: true, saldoActual: 400000, creadoEn: Date.now(), creadoPor: adminUid,
  });

  // Cliente
  const clienteRef = negocioRef.collection('clientes').doc('cliente1');
  await clienteRef.set({
    rutaId: 'centro', nombre: 'Ana', apellido: 'Díaz', documento: '1122334455',
    direccionCasa: 'Calle 1 #2-3', direccionNegocio: 'Local Plaza', telefono: '3101234567',
    telefono2: null, observacion: 'Cliente puntual', activo: true, creditosActivos: 1,
    creadoEn: Date.now(), creadoPor: adminUid,
  });

  const fechaDia = hoyISO();

  // Crédito activo (100.000 @ 20% / 24 cuotas → total 120.000, cuota 5.000)
  const creditoRef = negocioRef.collection('creditos').doc('credito1');
  await creditoRef.set({
    rutaId: 'centro', clienteId: 'cliente1', nombreCliente: 'Ana Díaz',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: fechaDia, fechaFinEstimada: fechaDia,
    observacion: '', estado: 'ACTIVO', totalAbonado: 0, saldoPendiente: 120000,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
    creadoEn: Date.now(), creadoPor: adminUid,
  });

  // Movimientos del día: INVERSIÓN 500.000 (entra) + DESEMBOLSO 100.000 (sale) → saldo 400.000
  const movs = negocioRef.collection('movimientos');
  const base = (extra) => ({
    afectaCaja: true, fecha: admin.firestore.Timestamp.now(), fechaDia, creditoNuevoId: null,
    registradoPor: adminUid, estado: 'VIGENTE', anulaMovimientoId: null, motivoAnulacion: null,
    creadoEn: admin.firestore.Timestamp.now(), capturadoEn: Date.now(), ...extra,
  });
  await movs.doc('mov-inv').set(base({ tipo: 'INVERSION', rutaId: 'centro', monto: 500000,
    descripcion: 'Capital inicial', creditoId: null, clienteId: null }));
  await movs.doc('mov-des').set(base({ tipo: 'DESEMBOLSO', rutaId: 'centro', monto: 100000,
    descripcion: 'Desembolso de crédito', creditoId: 'credito1', clienteId: 'cliente1' }));

  // Resumen del día
  await negocioRef.collection('resumenesDiarios').doc(`centro_${fechaDia}`).set({
    rutaId: 'centro', fechaDia, cobrado: 0, gastado: 0, ingresado: 0, invertido: 500000,
    retirado: 0, prestado: 100000, numAbonos: 0, numGastos: 0, numIngresos: 0,
    numInversiones: 1, numRetiros: 0, numDesembolsos: 1, saldoInicioDia: 0, saldoFinDia: 400000,
  });

  console.log('=== Escenario sembrado ===');
  console.log('Negocio: Cobros Demo (activo 30 días)');
  console.log('Login trabajador : cobra@demo.com /', CLAVE, '(ruta Centro, cliente Ana con crédito activo)');
  console.log('Login supervisor : super@demo.com /', CLAVE, '(puede cuadrar, ver saldo)');
  console.log('Login admin      : admin@demo.com /', CLAVE, '(todo)');
  console.log('Ruta Centro: saldo 400.000 | Ana Díaz: crédito saldo 120.000, cuota 5.000');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
