import {
  collection, doc, increment, runTransaction, serverTimestamp,
  type DocumentReference, type DocumentSnapshot, type Firestore, type Transaction,
} from 'firebase/firestore';
import { hoyISO } from '../../utils/fecha';
import type { TipoMovimiento } from '../../types/models';
import { CAMPO_RESUMEN, CONTADOR_RESUMEN, DIRECCION, RESUMEN_CERO } from './direccion';

// Escribe el movimiento + actualiza ruta y resumen. REUTILIZADO por creditosService.
export function escribirMovimientoEnTx(tx: Transaction, p: {
  movRef: DocumentReference; rutaRef: DocumentReference; resumenRef: DocumentReference;
  resumenSnap: DocumentSnapshot; rutaId: string; fechaDia: string; tipo: TipoMovimiento;
  monto: number; descripcion: string; saldoAntes: number; uid: string;
  creditoId?: string | null; clienteId?: string | null;
}): void {
  const delta = DIRECCION[p.tipo] * p.monto;
  const saldoDespues = p.saldoAntes + delta;
  tx.set(p.movRef, {
    tipo: p.tipo, rutaId: p.rutaId, monto: p.monto, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: p.fechaDia, descripcion: p.descripcion,
    creditoId: p.creditoId ?? null, clienteId: p.clienteId ?? null, creditoNuevoId: null,
    registradoPor: p.uid, estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: serverTimestamp(),
  });
  tx.update(p.rutaRef, { saldoActual: saldoDespues });
  const campo = CAMPO_RESUMEN[p.tipo]!;
  const contador = CONTADOR_RESUMEN[p.tipo]!;
  if (!p.resumenSnap.exists()) {
    tx.set(p.resumenRef, {
      rutaId: p.rutaId, fechaDia: p.fechaDia, ...RESUMEN_CERO,
      [campo]: p.monto, [contador]: 1,
      saldoInicioDia: p.saldoAntes, saldoFinDia: saldoDespues,
    });
  } else {
    tx.update(p.resumenRef, {
      [campo]: increment(p.monto), [contador]: increment(1), saldoFinDia: saldoDespues,
    });
  }
}

export async function registrarMovimientoCaja(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
  monto: number; descripcion: string; uid: string; zonaHoraria: string;
}): Promise<string> {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (!p.descripcion.trim()) throw new Error('La descripción es obligatoria');
  const fechaDia = hoyISO(p.zonaHoraria);
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${fechaDia}`);
  await runTransaction(db, async (tx) => {
    const [rutaSnap, resumenSnap] = [await tx.get(rutaRef), await tx.get(resumenRef)];
    if (!rutaSnap.exists()) throw new Error('La ruta no existe');
    const saldoAntes: number = rutaSnap.data().saldoActual;
    if ((p.tipo === 'GASTO' || p.tipo === 'RETIRO') && saldoAntes < p.monto) {
      throw new Error('La caja no tiene saldo suficiente');
    }
    escribirMovimientoEnTx(tx, {
      movRef, rutaRef, resumenRef, resumenSnap, rutaId: p.rutaId, fechaDia,
      tipo: p.tipo, monto: p.monto, descripcion: p.descripcion.trim(),
      saldoAntes, uid: p.uid,
    });
  });
  return movRef.id;
}
