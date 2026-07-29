import type { Firestore } from 'firebase-admin/firestore';

export function esNegocioVigente(negocio: { activo?: boolean; activoHasta?: { toMillis?: () => number } } | undefined, ahora: number): boolean {
  return negocio?.activo === true && ahora < (negocio.activoHasta?.toMillis?.() ?? 0);
}

export async function exigirNegocioVigente(db: Firestore, negocioId: string): Promise<void> {
  const snap = await db.doc(`negocios/${negocioId}`).get();
  if (!esNegocioVigente(snap.data(), Date.now())) {
    throw new Error('La suscripción del negocio está vencida');
  }
}
