import {
  collection, doc, getDocs, increment, orderBy, query, runTransaction, serverTimestamp, where, writeBatch,
  type DocumentReference, type DocumentSnapshot, type Firestore, type Transaction,
} from 'firebase/firestore';
import { hoyISO } from '../../utils/fecha';
import type { Credito, Movimiento, TipoMovimiento } from '../../types/models';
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

export interface MovimientoEncolado { movId: string; confirmado: Promise<void>; }

function baseMovimiento(p: {
  rutaId: string; tipo: TipoMovimiento; monto: number; fechaDia: string; descripcion: string;
  uid: string; creditoId?: string | null; clienteId?: string | null;
}) {
  return {
    tipo: p.tipo, rutaId: p.rutaId, monto: p.monto, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: p.fechaDia, descripcion: p.descripcion,
    creditoId: p.creditoId ?? null, clienteId: p.clienteId ?? null, creditoNuevoId: null,
    registradoPor: p.uid, estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null,
    creadoEn: serverTimestamp(), capturadoEn: Date.now(),
  };
}

function encolar(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: TipoMovimiento; monto: number; fechaDia: string;
  descripcion: string; uid: string; creditoId?: string | null; clienteId?: string | null;
  extras?: (batch: ReturnType<typeof writeBatch>) => void;
}): MovimientoEncolado {
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${p.fechaDia}`);
  const batch = writeBatch(db);
  batch.set(movRef, baseMovimiento(p));
  batch.update(rutaRef, { saldoActual: increment(DIRECCION[p.tipo] * p.monto) });
  batch.set(resumenRef, {
    rutaId: p.rutaId, fechaDia: p.fechaDia,
    [CAMPO_RESUMEN[p.tipo]!]: increment(p.monto),
    [CONTADOR_RESUMEN[p.tipo]!]: increment(1),
  }, { merge: true });
  p.extras?.(batch);
  return { movId: movRef.id, confirmado: batch.commit() };
}

export function encolarMovimientoCaja(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
  monto: number; descripcion: string; uid: string; zonaHoraria: string;
}): MovimientoEncolado {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (!p.descripcion.trim()) throw new Error('La descripción es obligatoria');
  return encolar(db, { ...p, descripcion: p.descripcion.trim(), fechaDia: hoyISO(p.zonaHoraria) });
}

export function encolarAbono(db: Firestore, p: {
  negocioId: string;
  credito: Pick<Credito, 'id' | 'rutaId' | 'clienteId' | 'saldoPendiente' | 'estado'>;
  monto: number; uid: string; zonaHoraria: string;
}): MovimientoEncolado {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (p.credito.estado !== 'ACTIVO') throw new Error('El crédito no está activo');
  if (p.monto > p.credito.saldoPendiente) throw new Error('El abono supera el saldo pendiente');
  const creditoRef = doc(db, 'negocios', p.negocioId, 'creditos', p.credito.id);
  return encolar(db, {
    negocioId: p.negocioId, rutaId: p.credito.rutaId, tipo: 'ABONO', monto: p.monto,
    fechaDia: hoyISO(p.zonaHoraria), descripcion: 'Abono de cuota', uid: p.uid,
    creditoId: p.credito.id, clienteId: p.credito.clienteId,
    extras: (batch) => batch.update(creditoRef, {
      totalAbonado: increment(p.monto), saldoPendiente: increment(-p.monto),
    }),
  });
}

function aMillis(v: unknown): number {
  return typeof v === 'number' ? v : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0);
}

function aMovimiento(id: string, data: Record<string, unknown>): Movimiento {
  return { id, ...data, fecha: aMillis(data.fecha), creadoEn: aMillis(data.creadoEn) } as Movimiento;
}

export async function listarMovimientosDia(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
): Promise<Movimiento[]> {
  const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
    where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia), orderBy('fecha', 'desc'));
  return (await getDocs(q)).docs.map((d) => aMovimiento(d.id, d.data()));
}

export async function listarAbonosDeCredito(
  db: Firestore, negocioId: string, creditoId: string,
): Promise<Movimiento[]> {
  const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
    where('creditoId', '==', creditoId), orderBy('fecha', 'desc'));
  return (await getDocs(q)).docs.map((d) => aMovimiento(d.id, d.data()));
}
