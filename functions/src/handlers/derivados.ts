import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export interface MovimientoTrigger {
  id: string; tipo: string; rutaId: string; monto: number; afectaCaja: boolean;
  estado: string; fechaDia: string; creditoId: string | null; clienteId: string | null;
}

export async function procesarMovimientoImpl(
  db: Firestore, negocioId: string, mov: MovimientoTrigger,
): Promise<void> {
  if (!mov.afectaCaja || mov.estado !== 'VIGENTE') return;
  const base = `negocios/${negocioId}`;

  if (mov.tipo === 'ABONO' && mov.creditoId) {
    const creditoRef = db.doc(`${base}/creditos/${mov.creditoId}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(creditoRef);
      if (!snap.exists) {
        tx.set(db.collection(`${base}/alertas`).doc(), {
          tipo: 'CREDITO_INEXISTENTE', movimientoId: mov.id, creditoId: mov.creditoId,
          detalle: 'Abono a un crédito que no existe', creadoEn: Date.now(), resuelta: false,
        });
        return;
      }
      const c = snap.data()!;
      if (c.saldoPendiente < 0) {
        tx.set(db.collection(`${base}/alertas`).doc(), {
          tipo: 'SOBREPAGO', movimientoId: mov.id, creditoId: mov.creditoId,
          detalle: `saldoPendiente quedó en ${c.saldoPendiente}`, creadoEn: Date.now(), resuelta: false,
        });
        return;
      }
      if (c.estado === 'ACTIVO' && c.saldoPendiente === 0) {
        tx.update(creditoRef, { estado: 'PAGADO' });
        if (mov.clienteId) {
          tx.update(db.doc(`${base}/clientes/${mov.clienteId}`),
            { creditosActivos: FieldValue.increment(-1) });
        }
      }
    });
  }

  // saldos del día (idempotente: recalcula desde el estado actual)
  const rutaRef = db.doc(`${base}/rutas/${mov.rutaId}`);
  const resumenRef = db.doc(`${base}/resumenesDiarios/${mov.rutaId}_${mov.fechaDia}`);
  await db.runTransaction(async (tx) => {
    const [ruta, resumen] = await Promise.all([tx.get(rutaRef), tx.get(resumenRef)]);
    if (!ruta.exists || !resumen.exists) return;
    const r = resumen.data()!;
    const neto = (r.cobrado ?? 0) + (r.ingresado ?? 0) + (r.invertido ?? 0)
      - (r.gastado ?? 0) - (r.retirado ?? 0) - (r.prestado ?? 0);
    const saldoFinDia: number = ruta.data()!.saldoActual;
    tx.update(resumenRef, { saldoFinDia, saldoInicioDia: saldoFinDia - neto });
  });
}
