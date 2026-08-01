import { collection, getDocs, limit, onSnapshot, query, where, type Firestore } from 'firebase/firestore';
import { httpsCallable, type Functions } from 'firebase/functions';
import { toast } from '../../stores/toastStore';
import type { Cuadre } from '../../types/models';

export async function cerrarCuadre(fns: Functions, p: {
  negocioId: string; rutaId: string; fechaDia: string; efectivoContado: number; observacion?: string;
}): Promise<{ cuadreId: string; diferencia: number }> {
  const fn = httpsCallable(fns, 'cerrarCuadre');
  const r = await fn(p);
  return r.data as { cuadreId: string; diferencia: number };
}

function queryVigente(db: Firestore, negocioId: string, rutaId: string, fechaDia: string) {
  return query(collection(db, 'negocios', negocioId, 'cuadres'),
    where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia),
    where('esVigente', '==', true), limit(1));
}

export async function consultarCuadreVigente(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
): Promise<Cuadre | null> {
  const snap = await getDocs(queryVigente(db, negocioId, rutaId, fechaDia));
  return snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as Cuadre);
}

export function observarCuadreVigente(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
  cb: (c: Cuadre | null) => void,
): () => void {
  return onSnapshot(queryVigente(db, negocioId, rutaId, fechaDia), (snap) => {
    cb(snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as Cuadre));
  }, (_e) => {
    toast.error('No se pudieron cargar los datos en tiempo real');
  });
}
