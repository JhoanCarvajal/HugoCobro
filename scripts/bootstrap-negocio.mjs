// Arranque de un negocio real: crea negocio + admin + supervisor + trabajador + una ruta.
// Requiere la llave de servicio (Admin SDK). Sin secretos en el código: todo por variables de entorno.
//
// Uso:
//   GOOGLE_APPLICATION_CREDENTIALS=/ruta/llave.json GCLOUD_PROJECT=hugocobro-42dce \
//   NEGOCIO="Cobros Sebastian" CLAVE=12345678 \
//   EMAIL_ADMIN=admin@hugocobro.app EMAIL_SUP=supervisor@hugocobro.app EMAIL_TRAB=cobrador@hugocobro.app \
//   RUTA="Centro" \
//   node scripts/bootstrap-negocio.mjs
import admin from 'firebase-admin';

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const db = admin.firestore();
const auth = admin.auth();
const DIA = 86400000;

const CLAVE = process.env.CLAVE;
const NEGOCIO = process.env.NEGOCIO;
const EMAIL_ADMIN = process.env.EMAIL_ADMIN;
const EMAIL_SUP = process.env.EMAIL_SUP;
const EMAIL_TRAB = process.env.EMAIL_TRAB;
const RUTA = process.env.RUTA ?? 'Centro';
if (!CLAVE || !NEGOCIO || !EMAIL_ADMIN || !EMAIL_SUP || !EMAIL_TRAB) {
  console.error('Faltan variables: NEGOCIO, CLAVE, EMAIL_ADMIN, EMAIL_SUP, EMAIL_TRAB');
  process.exit(1);
}

const PERMISOS_DEFECTO = {
  supervisor: { crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: true,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: true, registrarRetiros: true,
    verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: true },
  trabajador: { crearClientes: true, editarClientes: false, crearCreditos: false, refinanciarCreditos: false,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: false, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false },
};

async function crearUsuario(email, rol, negocioId, nombre, apellido) {
  let u;
  try { u = await auth.getUserByEmail(email); }
  catch { u = await auth.createUser({ email, password: CLAVE }); }
  await auth.setCustomUserClaims(u.uid, { rol, negocioId });
  await db.doc(`usuarios/${u.uid}`).set({
    nombre, apellido, telefono: '', documento: '', rol, negocioId,
    activo: true, creadoEn: Date.now(), creadoPor: 'bootstrap',
  }, { merge: true });
  return u.uid;
}

async function main() {
  const negocioRef = db.collection('negocios').doc();
  await negocioRef.set({
    nombre: NEGOCIO, activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 365 * DIA),
    zonaHoraria: 'America/Bogota', permisos: PERMISOS_DEFECTO,
    creadoEn: Date.now(), creadoPor: 'bootstrap',
  });
  const negocioId = negocioRef.id;

  const adminUid = await crearUsuario(EMAIL_ADMIN, 'admin', negocioId, 'Administrador', NEGOCIO);
  const supUid = await crearUsuario(EMAIL_SUP, 'supervisor', negocioId, 'Supervisor', NEGOCIO);
  const trabUid = await crearUsuario(EMAIL_TRAB, 'trabajador', negocioId, 'Cobrador', NEGOCIO);

  await negocioRef.collection('rutas').doc().set({
    nombre: RUTA, trabajadorId: trabUid, supervisorId: supUid,
    activa: true, saldoActual: 0, creadoEn: Date.now(), creadoPor: adminUid,
  });

  console.log('=== Negocio creado ===');
  console.log('Negocio:', NEGOCIO, '(id ' + negocioId + ', activo 365 días)');
  console.log('Ruta:', RUTA, '(trabajador + supervisor asignados)');
  console.log('Admin      :', EMAIL_ADMIN);
  console.log('Supervisor :', EMAIL_SUP);
  console.log('Trabajador :', EMAIL_TRAB);
  console.log('Contraseña (las 3): la que pasaste en CLAVE');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
