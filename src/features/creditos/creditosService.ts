import {
  collection, doc, getDocs, increment, orderBy, query, runTransaction, where, type Firestore,
} from 'firebase/firestore';
import { calcularCredito, fechaFinEstimada } from '../../utils/credito';
import { hoyISO } from '../../utils/fecha';
import type { Credito, EstadoCredito } from '../../types/models';
import { escribirMovimientoEnTx } from '../movimientos/movimientosService';
import type { NuevoCredito } from './creditosSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'creditos');

export async function crearCredito(db: Firestore, p: {
  negocioId: string; rutaId: string; clienteId: string; nombreCliente: string;
  datos: NuevoCredito; uid: string; zonaHoraria: string;
}): Promise<string> {
  const { totalAPagar, valorCuota } = calcularCredito(
    p.datos.montoPrestado, p.datos.interesPct, p.datos.numCuotas);
  const fechaDia = hoyISO(p.zonaHoraria);
  const creditoRef = doc(col(db, p.negocioId));
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${fechaDia}`);
  const clienteRef = doc(db, 'negocios', p.negocioId, 'clientes', p.clienteId);

  await runTransaction(db, async (tx) => {
    const [rutaSnap, resumenSnap] = [await tx.get(rutaRef), await tx.get(resumenRef)];
    if (!rutaSnap.exists()) throw new Error('La ruta no existe');
    const saldoAntes: number = rutaSnap.data().saldoActual;
    if (saldoAntes < p.datos.montoPrestado) throw new Error('La caja no tiene saldo para este préstamo');
    tx.set(creditoRef, {
      rutaId: p.rutaId, clienteId: p.clienteId, nombreCliente: p.nombreCliente,
      montoPrestado: p.datos.montoPrestado, interesPct: p.datos.interesPct,
      totalAPagar, numCuotas: p.datos.numCuotas, valorCuota,
      tipoCobro: p.datos.tipoCobro, fechaInicio: p.datos.fechaInicio,
      fechaFinEstimada: fechaFinEstimada(p.datos.fechaInicio, p.datos.tipoCobro, p.datos.numCuotas),
      observacion: p.datos.observacion, estado: 'ACTIVO', totalAbonado: 0,
      saldoPendiente: totalAPagar, refinanciaDeId: null, saldoTransferido: null,
      dineroAdicional: null, refinanciadoPorId: null, creadoEn: Date.now(), creadoPor: p.uid,
    });
    escribirMovimientoEnTx(tx, {
      movRef, rutaRef, resumenRef, resumenSnap, rutaId: p.rutaId, fechaDia,
      tipo: 'DESEMBOLSO', monto: p.datos.montoPrestado, descripcion: 'Desembolso de crédito',
      saldoAntes, uid: p.uid, creditoId: creditoRef.id, clienteId: p.clienteId,
    });
    tx.update(clienteRef, { creditosActivos: increment(1) });
  });
  return creditoRef.id;
}

export async function listarCreditosPorRuta(
  db: Firestore, negocioId: string, rutaId: string, estado?: EstadoCredito,
): Promise<Credito[]> {
  const filtros = estado
    ? query(col(db, negocioId), where('rutaId', '==', rutaId), where('estado', '==', estado), orderBy('creadoEn', 'desc'))
    : query(col(db, negocioId), where('rutaId', '==', rutaId), orderBy('creadoEn', 'desc'));
  return (await getDocs(filtros)).docs.map((d) => ({ id: d.id, ...d.data() }) as Credito);
}

export async function listarCreditosDeCliente(
  db: Firestore, negocioId: string, clienteId: string,
): Promise<Credito[]> {
  const q = query(col(db, negocioId), where('clienteId', '==', clienteId));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }) as Credito);
}
