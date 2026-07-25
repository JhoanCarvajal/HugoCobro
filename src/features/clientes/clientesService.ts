import {
  addDoc, collection, doc, getDocs, orderBy, query, updateDoc, where, type Firestore,
} from 'firebase/firestore';
import type { Cliente } from '../../types/models';
import type { NuevoCliente } from './clientesSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'clientes');

export async function crearCliente(
  db: Firestore, negocioId: string, rutaId: string, datos: NuevoCliente, uid: string,
): Promise<string> {
  const ref = await addDoc(col(db, negocioId), {
    ...datos, rutaId, activo: true, creditosActivos: 0, creadoEn: Date.now(), creadoPor: uid,
  });
  return ref.id;
}

export async function editarCliente(
  db: Firestore, negocioId: string, clienteId: string,
  cambios: Partial<NuevoCliente> & { activo?: boolean },
): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'clientes', clienteId), cambios);
}

export async function listarClientes(
  db: Firestore, negocioId: string, rutaId: string,
  filtro: 'todos' | 'activos' | 'conCredito',
): Promise<Cliente[]> {
  const base = col(db, negocioId);
  const q = filtro === 'activos'
    ? query(base, where('rutaId', '==', rutaId), where('activo', '==', true), orderBy('nombre'))
    : filtro === 'conCredito'
      ? query(base, where('rutaId', '==', rutaId), where('creditosActivos', '>', 0))
      : query(base, where('rutaId', '==', rutaId), orderBy('nombre'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Cliente);
}
