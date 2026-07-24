import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';

const DIA = 86400000;

export async function activarNegocioImpl(
  deps: { db: Firestore },
  data: { negocioId: string; monto: number; dias?: number; referencia?: string; observacion?: string },
  caller: Caller,
): Promise<{ activoHastaNuevo: number }> {
  if (caller.rol !== 'superadmin') throw new Error('Solo el superadmin activa negocios');
  if (!Number.isInteger(data.monto) || data.monto <= 0) throw new Error('Monto inválido');
  const dias = data.dias ?? 30;
  const negocioRef = deps.db.doc(`negocios/${data.negocioId}`);
  const pagoRef = negocioRef.collection('pagosSuscripcion').doc();

  return deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(negocioRef);
    if (!snap.exists) throw new Error('El negocio no existe');
    const anterior: number = snap.data()!.activoHasta?.toMillis?.() ?? 0;
    const base = Math.max(Date.now(), anterior);
    const nuevo = base + dias * DIA;
    tx.update(negocioRef, { activoHasta: Timestamp.fromMillis(nuevo) });
    tx.set(pagoRef, {
      monto: data.monto, medio: 'TRANSFERENCIA', referencia: data.referencia ?? '',
      diasActivados: dias, activoHastaAnterior: anterior, activoHastaNuevo: nuevo,
      observacion: data.observacion ?? '', registradoPor: caller.uid, creadoEn: Date.now(),
    });
    return { activoHastaNuevo: nuevo };
  });
}
