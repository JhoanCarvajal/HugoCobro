import { doc, updateDoc, type Firestore } from 'firebase/firestore';

export interface Alerta {
  id: string;
  tipo: 'SOBREPAGO' | 'CREDITO_INEXISTENTE';
  movimientoId: string;
  creditoId: string | null;
  detalle: string;
  creadoEn: number;
  resuelta: boolean;
}

export async function resolverAlerta(db: Firestore, negocioId: string, alertaId: string): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'alertas', alertaId), { resuelta: true });
}
