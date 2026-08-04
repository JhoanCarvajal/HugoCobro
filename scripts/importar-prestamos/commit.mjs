// scripts/importar-prestamos/commit.mjs
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import admin from 'firebase-admin';
import { construirPlan, resumenNumeros, calcularAgregados } from './transformar.mjs';

const EMAIL_ADMIN = 'admin@hugocobro.app';

export async function descubrirDestino(auth, db) {
  const user = await auth.getUserByEmail(EMAIL_ADMIN);
  const uid = user.uid;
  const usuarioSnap = await db.doc(`usuarios/${uid}`).get();
  if (!usuarioSnap.exists) throw new Error(`No existe el documento usuarios/${uid}`);
  const negocioId = usuarioSnap.data().negocioId;
  if (!negocioId) throw new Error(`El admin ${EMAIL_ADMIN} no tiene negocioId asignado`);

  const rutasCol = db.collection(`negocios/${negocioId}/rutas`);
  const activasSnap = await rutasCol.where('activa', '==', true).limit(1).get();
  let rutaId;
  let rutaNombre;
  if (!activasSnap.empty) {
    rutaId = activasSnap.docs[0].id;
    rutaNombre = activasSnap.docs[0].data().nombre;
  } else {
    const rutaRef = rutasCol.doc();
    await rutaRef.set({
      nombre: 'Préstamos personales',
      trabajadorId: uid,
      supervisorId: uid,
      activa: true,
      saldoActual: 0,
      creadoEn: Date.now(),
      creadoPor: uid,
    });
    rutaId = rutaRef.id;
    rutaNombre = 'Préstamos personales';
    console.log(`Ruta creada: ${rutaId} ("Préstamos personales")`);
  }
  return { uid, negocioId, rutaId, rutaNombre };
}

export function movParaFirestore(mov, Timestamp) {
  const { id, fechaMs, ...resto } = mov;
  return {
    ...resto,
    fecha: Timestamp.fromMillis(fechaMs),
    creadoEn: Timestamp.fromMillis(fechaMs),
  };
}

export async function escribirPlan(db, negocioId, plan, Timestamp, rutaId) {
  const base = `negocios/${negocioId}`;

  // Batch 1: clientes, créditos, movimientos (IDs determinísticos → idempotente).
  const b1 = db.batch();
  for (const c of plan.clientes) {
    const { id, ...datos } = c;
    b1.set(db.doc(`${base}/clientes/${id}`), datos);
  }
  for (const cr of plan.creditos) {
    const { id, ...datos } = cr;
    b1.set(db.doc(`${base}/creditos/${id}`), datos);
  }
  for (const m of plan.movimientos) {
    b1.set(db.doc(`${base}/movimientos/${m.id}`), movParaFirestore(m, Timestamp));
  }
  await b1.commit();

  // Recalcular agregados desde TODOS los movimientos VIGENTES de la ruta (incluye preexistentes).
  const movSnap = await db
    .collection(`${base}/movimientos`)
    .where('rutaId', '==', rutaId)
    .where('estado', '==', 'VIGENTE')
    .get();
  const todos = movSnap.docs.map((d) => {
    const x = d.data();
    return { tipo: x.tipo, monto: x.monto, afectaCaja: x.afectaCaja, fechaDia: x.fechaDia };
  });
  const { saldoActual, resumenes } = calcularAgregados(todos, rutaId);

  // Batch 2: resúmenes diarios (set absoluto) + saldoActual de la ruta.
  const b2 = db.batch();
  for (const r of resumenes) {
    b2.set(db.doc(`${base}/resumenesDiarios/${rutaId}_${r.fechaDia}`), r);
  }
  b2.update(db.doc(`${base}/rutas/${rutaId}`), { saldoActual });
  await b2.commit();

  return { saldoActual, resumenesEscritos: resumenes.length };
}

export async function commit(clientes) {
  const projectId = process.env.GCLOUD_PROJECT;
  if (!projectId) throw new Error('Falta GCLOUD_PROJECT (ej. hugocobro-42dce)');
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error('Falta GOOGLE_APPLICATION_CREDENTIALS (ruta a la service-account key)');
  }
  admin.initializeApp({ projectId });
  const db = admin.firestore();
  const auth = admin.auth();
  const { Timestamp } = admin.firestore;

  const ctx = await descubrirDestino(auth, db);
  const plan = construirPlan(clientes, ctx);

  console.log(`\nDestino: proyecto "${projectId}", negocio ${ctx.negocioId}, ruta ${ctx.rutaId} ("${ctx.rutaNombre}")`);
  console.table(resumenNumeros(plan));

  const rl = createInterface({ input, output });
  const resp = await rl.question(`\n¿Escribir estos datos en PRODUCCIÓN (${projectId})? Escribe "si" para confirmar: `);
  rl.close();
  if (resp.trim().toLowerCase() !== 'si') {
    console.log('Cancelado. No se escribió nada.');
    return;
  }

  const res = await escribirPlan(db, ctx.negocioId, plan, Timestamp, ctx.rutaId);
  console.log(`\nListo. saldoActual de la ruta = ${res.saldoActual}; resúmenes diarios = ${res.resumenesEscritos}.`);
  console.log('Verifica en la app como admin@hugocobro.app: clientes, créditos y módulo de caja.');

  console.log('\n⚠️  Los saldos por-día de la caja (saldoInicioDia/saldoFinDia) los recalcula el trigger onMovimientoCreado DESPUÉS de esta corrida y pueden quedar planos (todos en el saldo global).');
  console.log('   Corre `--commit` una SEGUNDA vez con el mismo dataset para dejarlos correctos: la 2ª corrida hace updates (no creates) y NO re-dispara el trigger, así el recálculo del script queda como palabra final.');
}
