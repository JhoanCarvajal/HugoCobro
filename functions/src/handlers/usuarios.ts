import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';

export interface CrearUsuarioInput {
  email: string; contrasena: string; nombre: string; apellido: string;
  telefono: string; documento: string;
  rol: 'admin' | 'supervisor' | 'trabajador'; negocioId: string;
}

export async function crearUsuarioImpl(
  deps: { db: Firestore; auth: Auth }, data: CrearUsuarioInput, caller: Caller,
): Promise<{ uid: string }> {
  if (caller.rol === 'superadmin') {
    if (data.rol !== 'admin') throw new Error('El superadmin solo crea admins de negocio');
  } else if (caller.rol === 'admin') {
    if (data.rol !== 'supervisor' && data.rol !== 'trabajador') {
      throw new Error('El admin solo crea supervisores y trabajadores');
    }
    if (data.negocioId !== caller.negocioId) throw new Error('Solo puedes crear usuarios de tu negocio');
  } else {
    throw new Error('No autorizado');
  }
  if (!data.email || data.contrasena.length < 8) throw new Error('Email o contraseña inválidos (mínimo 8)');

  const user = await deps.auth.createUser({ email: data.email, password: data.contrasena });
  await deps.auth.setCustomUserClaims(user.uid, { rol: data.rol, negocioId: data.negocioId });
  await deps.db.doc(`usuarios/${user.uid}`).set({
    nombre: data.nombre, apellido: data.apellido, telefono: data.telefono,
    documento: data.documento, rol: data.rol, negocioId: data.negocioId,
    activo: true, creadoEn: Date.now(), creadoPor: caller.uid,
  });
  return { uid: user.uid };
}
