import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { calcularRefinanciacion } from '../logic/calculos';
import type { Caller, TipoCobro } from '../tipos';
import { exigirPertenencia, puedeOperar } from './movimientos';

export async function refinanciarCreditoImpl(
  deps: { db: Firestore },
  data: {
    negocioId: string; creditoId: string; interesPct: number; numCuotas: number;
    tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number; observacion?: string;
  },
  caller: Caller,
): Promise<{ creditoNuevoId: string }> {
  const { db } = deps;
  exigirPertenencia(caller, data.negocioId);
  const viejoRef = db.doc(`negocios/${data.negocioId}/creditos/${data.creditoId}`);
  const previo = await viejoRef.get();
  if (!previo.exists) throw new Error('El crédito no existe');
  await puedeOperar(db, caller, data.negocioId, previo.data()!.rutaId, 'refinanciarCreditos');
  const negocio = await db.doc(`negocios/${data.negocioId}`).get();
  const zona: string = negocio.data()?.zonaHoraria ?? 'America/Bogota';
  const fechaDia = new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(new Date());
  const nuevoRef = db.collection(`negocios/${data.negocioId}/creditos`).doc();
  const movRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(viejoRef);
    const c = snap.data()!;
    if (c.estado !== 'ACTIVO' || c.saldoPendiente <= 0) throw new Error('Solo se refinancian créditos activos con saldo');
    const calc = calcularRefinanciacion(c.saldoPendiente, data);
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${c.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${c.rutaId}_${fechaDia}`);
    // TODAS las lecturas antes de cualquier escritura (regla de transacciones de Firestore)
    const [ruta, resumen] = await Promise.all([tx.get(rutaRef), tx.get(resumenRef)]);
    if (data.dineroAdicional > 0 && ruta.data()!.saldoActual < data.dineroAdicional) {
      throw new Error('La caja no tiene saldo para el dinero adicional');
    }

    tx.set(nuevoRef, {
      rutaId: c.rutaId, clienteId: c.clienteId, nombreCliente: c.nombreCliente,
      montoPrestado: calc.montoPrestado, interesPct: data.interesPct,
      totalAPagar: calc.totalAPagar, numCuotas: data.numCuotas, valorCuota: calc.valorCuota,
      tipoCobro: data.tipoCobro, fechaInicio: data.fechaInicio, fechaFinEstimada: calc.fechaFinEstimada,
      observacion: data.observacion ?? '', estado: 'ACTIVO', totalAbonado: 0,
      saldoPendiente: calc.totalAPagar, refinanciaDeId: data.creditoId,
      saldoTransferido: c.saldoPendiente, dineroAdicional: data.dineroAdicional,
      refinanciadoPorId: null, creadoEn: Date.now(), creadoPor: caller.uid,
    });
    tx.update(viejoRef, { estado: 'REFINANCIADO', refinanciadoPorId: nuevoRef.id });
    tx.set(movRef, {
      tipo: 'REFINANCIACION', rutaId: c.rutaId, monto: c.saldoPendiente, afectaCaja: false,
      fecha: Timestamp.now(), fechaDia, descripcion: 'Refinanciación',
      creditoId: data.creditoId, clienteId: c.clienteId, creditoNuevoId: nuevoRef.id,
      registradoPor: caller.uid, estado: 'VIGENTE',
      anulaMovimientoId: null, motivoAnulacion: null, creadoEn: Timestamp.now(),
    });
    if (data.dineroAdicional > 0) {
      const saldoAntes: number = ruta.data()!.saldoActual;
      const saldoDespues = saldoAntes - data.dineroAdicional;
      const desembolsoRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();
      tx.set(desembolsoRef, {
        tipo: 'DESEMBOLSO', rutaId: c.rutaId, monto: data.dineroAdicional, afectaCaja: true,
        fecha: Timestamp.now(), fechaDia, descripcion: 'Adicional refinanciación',
        creditoId: nuevoRef.id, clienteId: c.clienteId, creditoNuevoId: null,
        registradoPor: caller.uid, estado: 'VIGENTE',
        anulaMovimientoId: null, motivoAnulacion: null, creadoEn: Timestamp.now(),
      });
      tx.update(rutaRef, { saldoActual: saldoDespues });
      if (resumen.exists) {
        tx.update(resumenRef, {
          prestado: FieldValue.increment(data.dineroAdicional),
          numDesembolsos: FieldValue.increment(1),
          saldoFinDia: saldoDespues,
        });
      } else {
        tx.set(resumenRef, {
          rutaId: c.rutaId, fechaDia,
          cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0,
          prestado: data.dineroAdicional,
          numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0,
          numDesembolsos: 1, saldoInicioDia: saldoAntes, saldoFinDia: saldoDespues,
        });
      }
    }
  });
  return { creditoNuevoId: nuevoRef.id };
}
