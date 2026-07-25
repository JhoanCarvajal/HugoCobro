import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { auth } from '../../lib/firebase';
import type { Negocio, Usuario } from '../../types/models';

export async function login(email: string, contrasena: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), contrasena);
}

export async function logout(): Promise<void> {
  await signOut(auth);
}

export async function cargarPerfil(
  db: Firestore, uid: string,
): Promise<{ usuario: Usuario; negocio: Negocio | null; suspendido: boolean }> {
  const uSnap = await getDoc(doc(db, 'usuarios', uid));
  if (!uSnap.exists()) throw new Error('Usuario sin perfil — contacta al administrador');
  const usuario = { uid, ...uSnap.data() } as Usuario;
  if (usuario.rol === 'superadmin' || !usuario.negocioId) {
    return { usuario, negocio: null, suspendido: false };
  }
  const nSnap = await getDoc(doc(db, 'negocios', usuario.negocioId));
  if (!nSnap.exists()) throw new Error('El negocio no existe');
  const data = nSnap.data();
  const negocio = {
    id: nSnap.id, ...data, activoHasta: data.activoHasta?.toMillis?.() ?? 0,
  } as Negocio;
  const suspendido = !negocio.activo || Date.now() >= negocio.activoHasta;
  return { usuario, negocio, suspendido };
}
