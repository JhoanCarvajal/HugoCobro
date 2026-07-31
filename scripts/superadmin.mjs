// Uso (producción):  GOOGLE_APPLICATION_CREDENTIALS=clave.json node scripts/superadmin.mjs <cmd> ...
// Uso (emulador):    FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
//                    GCLOUD_PROJECT=demo-hugocobro node scripts/superadmin.mjs <cmd> ...
// Comandos:
//   crear-superadmin <email> <clave>
//   crear-negocio <nombre> [zonaHoraria]
//   crear-admin <negocioId> <email> <clave> <nombre> <apellido>
//   crear-negocio-admin <nombreNegocio> <email> <clave> <nombre> <apellido> [zonaHoraria]
//   activar <negocioId> <monto> [dias] [referencia]
import admin from 'firebase-admin';

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const db = admin.firestore();
const auth = admin.auth();
const DIA = 86400000;

const PERMISOS_DEFECTO = {
  supervisor: { crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: true,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: true },
  trabajador: { crearClientes: true, editarClientes: false, crearCreditos: false, refinanciarCreditos: false,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: false, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false },
};

async function crearNegocio(nombre, zona) {
  const ref = await db.collection('negocios').add({
    nombre, activo: true, activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * DIA),
    zonaHoraria: zona ?? 'America/Bogota', permisos: PERMISOS_DEFECTO,
    creadoEn: Date.now(), creadoPor: 'superadmin-script',
  });
  return ref.id;
}

async function crearAdmin(negocioId, email, clave, nombre, apellido) {
  const u = await auth.createUser({ email, password: clave });
  await auth.setCustomUserClaims(u.uid, { rol: 'admin', negocioId });
  await db.doc(`usuarios/${u.uid}`).set({ nombre, apellido, telefono: '', documento: '',
    rol: 'admin', negocioId, activo: true, creadoEn: Date.now(), creadoPor: 'superadmin-script' });
  return u.uid;
}

const [cmd, ...args] = process.argv.slice(2);

async function main() {
  if (cmd === 'crear-superadmin') {
    const [email, clave] = args;
    const u = await auth.createUser({ email, password: clave });
    await auth.setCustomUserClaims(u.uid, { rol: 'superadmin', negocioId: null });
    await db.doc(`usuarios/${u.uid}`).set({ nombre: 'Super', apellido: 'Admin', telefono: '',
      documento: '', rol: 'superadmin', negocioId: null, activo: true, creadoEn: Date.now(), creadoPor: 'bootstrap' });
    console.log('superadmin creado:', u.uid);
  } else if (cmd === 'crear-negocio') {
    const [nombre, zona] = args;
    const id = await crearNegocio(nombre, zona);
    console.log('negocio creado (30 días de cortesía):', id);
  } else if (cmd === 'crear-admin') {
    const [negocioId, email, clave, nombre, apellido] = args;
    const uid = await crearAdmin(negocioId, email, clave, nombre, apellido);
    console.log('admin creado:', uid);
  } else if (cmd === 'crear-negocio-admin') {
    const [nombreNegocio, email, clave, nombre, apellido, zona] = args;
    if (!nombreNegocio || !email || !clave || !nombre || !apellido) {
      console.log('Uso: crear-negocio-admin <nombreNegocio> <email> <clave> <nombre> <apellido> [zonaHoraria]');
      process.exit(1);
    }
    const negocioId = await crearNegocio(nombreNegocio, zona);
    console.log('negocio creado (30 días de cortesía):', negocioId);
    try {
      const uid = await crearAdmin(negocioId, email, clave, nombre, apellido);
      console.log('admin creado:', uid);
      console.log('');
      console.log(`✅ Listo. negocioId=${negocioId}  admin=${email}`);
      console.log('   Ese admin ya puede crear supervisores, cobradores y rutas desde la app.');
    } catch (e) {
      console.error(`El negocio se creó (negocioId=${negocioId}) pero falló crear el admin: ${e.message}`);
      console.error(`Reintenta solo el admin: node scripts/superadmin.mjs crear-admin ${negocioId} ${email} <clave> ${nombre} ${apellido}`);
      process.exit(1);
    }
  } else if (cmd === 'activar') {
    const [negocioId, monto, dias, referencia] = args;
    const ref = db.doc(`negocios/${negocioId}`);
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) throw new Error('negocio no existe');
      const anterior = s.data().activoHasta?.toMillis?.() ?? 0;
      const nuevo = Math.max(Date.now(), anterior) + (Number(dias) || 30) * DIA;
      tx.update(ref, { activoHasta: admin.firestore.Timestamp.fromMillis(nuevo) });
      tx.set(ref.collection('pagosSuscripcion').doc(), {
        monto: Number(monto), medio: 'TRANSFERENCIA', referencia: referencia ?? '',
        diasActivados: Number(dias) || 30, activoHastaAnterior: anterior, activoHastaNuevo: nuevo,
        observacion: '', registradoPor: 'superadmin-script', creadoEn: Date.now(),
      });
      console.log('activo hasta:', new Date(nuevo).toISOString());
    });
  } else {
    console.log('comando desconocido:', cmd);
    process.exit(1);
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e.message); process.exit(1); });
