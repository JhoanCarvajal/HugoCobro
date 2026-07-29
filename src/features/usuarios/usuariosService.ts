import { httpsCallable, type Functions } from 'firebase/functions';

export async function crearUsuario(fns: Functions, datos: {
  email: string; contrasena: string; nombre: string; apellido: string;
  telefono: string; documento: string; rol: 'supervisor' | 'trabajador'; negocioId: string;
}): Promise<{ uid: string }> {
  const fn = httpsCallable(fns, 'crearUsuario');
  const r = await fn(datos);
  return r.data as { uid: string };
}

export async function editarUsuario(fns: Functions, datos: {
  uid: string; rol?: 'supervisor' | 'trabajador'; activo?: boolean;
}): Promise<void> {
  const fn = httpsCallable(fns, 'editarUsuario');
  await fn(datos);
}
