import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { efectosAnulacion } from '../logic/anulacion';
import { esNegocioVigente } from '../logic/vigencia';
import type { Caller } from '../tipos';

export function exigirPertenencia(caller: Caller, negocioId: string): void {
  if (caller.rol === 'superadmin') return;
  if (caller.negocioId !== negocioId) throw new Error('No perteneces a este negocio');
}

export async function puedeOperar(
  db: Firestore, caller: Caller, negocioId: string, rutaId: string, permisoMatriz: string,
): Promise<void> {
  exigirPertenencia(caller, negocioId);
  if (caller.rol === 'superadmin') return;
  const negocio = await db.doc(`negocios/${negocioId}`).get();
  if (!esNegocioVigente(negocio.data(), Date.now())) throw new Error('La suscripción del negocio está vencida');
  if (caller.rol === 'admin') return;
  const ruta = await db.doc(`negocios/${negocioId}/rutas/${rutaId}`).get();
  const permisos = negocio.data()?.permisos?.[caller.rol] ?? {};
  const r = ruta.data();
  const enRuta = r && (r.trabajadorId === caller.uid || r.supervisorId === caller.uid);
  if (!enRuta || permisos[permisoMatriz] !== true) throw new Error('No autorizado');
}

export async function anularMovimientoImpl(
  deps: { db: Firestore },
  data: { negocioId: string; movimientoId: string; motivo: string },
  caller: Caller,
): Promise<{ anulacionId: string }> {
  const { db } = deps;
  if (!data.motivo?.trim()) throw new Error('El motivo es obligatorio');
  exigirPertenencia(caller, data.negocioId);
  const movRef = db.doc(`negocios/${data.negocioId}/movimientos/${data.movimientoId}`);
  const previo = await movRef.get();
  if (!previo.exists) throw new Error('El movimiento no existe');
  await puedeOperar(db, caller, data.negocioId, previo.data()!.rutaId, 'anularMovimientos');
  const anulacionRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(movRef);
    const m = snap.data()!;
    if (m.estado !== 'VIGENTE') throw new Error('El movimiento ya está anulado');
    const efectos = efectosAnulacion({ tipo: m.tipo, monto: m.monto });
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${m.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${m.rutaId}_${m.fechaDia}`);
    const ruta = await tx.get(rutaRef);
    let credito: FirebaseFirestore.DocumentSnapshot | null = null;
    if (efectos.credito && m.creditoId) {
      credito = await tx.get(db.doc(`negocios/${data.negocioId}/creditos/${m.creditoId}`));
    }

    tx.set(anulacionRef, {
      tipo: 'ANULACION', rutaId: m.rutaId, monto: m.monto, afectaCaja: false,
      fecha: Timestamp.now(), fechaDia: m.fechaDia, descripcion: `Anula ${m.tipo}`,
      creditoId: m.creditoId ?? null, clienteId: m.clienteId ?? null, creditoNuevoId: null,
      registradoPor: caller.uid, estado: 'VIGENTE',
      anulaMovimientoId: data.movimientoId, motivoAnulacion: data.motivo, creadoEn: Timestamp.now(),
    });
    tx.update(movRef, { estado: 'ANULADO' });
    tx.update(rutaRef, { saldoActual: ruta.data()!.saldoActual + efectos.deltaSaldo });
    tx.update(resumenRef, {
      [efectos.campoResumen]: FieldValue.increment(-m.monto),
      [efectos.contadorResumen]: FieldValue.increment(-1),
      saldoFinDia: FieldValue.increment(efectos.deltaSaldo),
    });
    if (efectos.credito && credito?.exists) {
      const c = credito.data()!;
      if (credito.data()!.estado === 'REFINANCIADO') {
        throw new Error('No se puede anular un abono de un crédito refinanciado');
      }
      const totalAbonado = c.totalAbonado + efectos.credito.deltaAbonado;
      const saldoPendiente = c.totalAPagar - totalAbonado;
      const revive = c.estado === 'PAGADO' && saldoPendiente > 0;
      tx.update(credito.ref, {
        totalAbonado, saldoPendiente,
        estado: revive ? 'ACTIVO' : c.estado,
      });
      if (revive && m.clienteId) {
        tx.update(db.doc(`negocios/${data.negocioId}/clientes/${m.clienteId}`),
          { creditosActivos: FieldValue.increment(1) });
      }
    }
  });
  return { anulacionId: anulacionRef.id };
}
