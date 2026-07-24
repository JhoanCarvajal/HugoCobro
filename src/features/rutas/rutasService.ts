import {
  addDoc, collection, doc, getDocs, or, orderBy, query, updateDoc, where, type Firestore,
} from 'firebase/firestore';
import type { Rol, Ruta } from '../../types/models';
import type { NuevaRuta } from './rutasSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'rutas');

export async function crearRuta(
  db: Firestore, negocioId: string, datos: NuevaRuta, uid: string,
): Promise<string> {
  const ref = await addDoc(col(db, negocioId), {
    ...datos, activa: true, saldoActual: 0, creadoEn: Date.now(), creadoPor: uid,
  });
  return ref.id;
}

export async function listarRutas(
  db: Firestore, negocioId: string, usuario: { uid: string; rol: Rol },
): Promise<Ruta[]> {
  const base = col(db, negocioId);
  const q = usuario.rol === 'admin' || usuario.rol === 'superadmin'
    ? query(base, orderBy('nombre'))
    : query(base, or(
        where('trabajadorId', '==', usuario.uid),
        where('supervisorId', '==', usuario.uid),
      ));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ruta);
}

export async function actualizarRuta(
  db: Firestore, negocioId: string, rutaId: string,
  cambios: Partial<Pick<Ruta, 'nombre' | 'trabajadorId' | 'supervisorId' | 'activa'>>,
): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'rutas', rutaId), cambios);
}
