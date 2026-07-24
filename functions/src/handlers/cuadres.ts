import type { Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';
import { puedeOperar } from './movimientos';

const RESUMEN_CERO = {
  cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
};

export async function cerrarCuadreImpl(
  deps: { db: Firestore },
  data: { negocioId: string; rutaId: string; fechaDia: string; efectivoContado: number; observacion?: string },
  caller: Caller,
): Promise<{ cuadreId: string; diferencia: number }> {
  const { db } = deps;
  if (caller.rol === 'trabajador') throw new Error('El cuadre lo hace el supervisor o el admin');
  if (!Number.isInteger(data.efectivoContado) || data.efectivoContado < 0) throw new Error('Efectivo contado inválido');
  await puedeOperar(db, caller, data.negocioId, data.rutaId, 'hacerCuadre');
  const cuadreRef = db.collection(`negocios/${data.negocioId}/cuadres`).doc();

  const diferencia = await db.runTransaction(async (tx) => {
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${data.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${data.rutaId}_${data.fechaDia}`);
    const vigentesQuery = db.collection(`negocios/${data.negocioId}/cuadres`)
      .where('rutaId', '==', data.rutaId).where('fechaDia', '==', data.fechaDia);
    const [ruta, resumen, previos] = await Promise.all([
      tx.get(rutaRef), tx.get(resumenRef), tx.get(vigentesQuery),
    ]);
    if (!ruta.exists) throw new Error('La ruta no existe');
    const r = resumen.exists ? resumen.data()! : RESUMEN_CERO;
    const saldoEsperado: number = ruta.data()!.saldoActual;
    const dif = data.efectivoContado - saldoEsperado;
    previos.docs.forEach((d) => tx.update(d.ref, { esVigente: false }));
    tx.set(cuadreRef, {
      rutaId: data.rutaId, fechaDia: data.fechaDia,
      cobrado: r.cobrado, gastado: r.gastado, ingresado: r.ingresado,
      invertido: r.invertido, retirado: r.retirado, prestado: r.prestado,
      saldoEsperado, efectivoContado: data.efectivoContado, diferencia: dif,
      observacion: data.observacion ?? '', cerradoPor: caller.uid,
      version: previos.size + 1, esVigente: true, creadoEn: Date.now(),
    });
    return dif;
  });
  return { cuadreId: cuadreRef.id, diferencia };
}
