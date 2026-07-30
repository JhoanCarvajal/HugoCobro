import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { exigirNegocioVigente } from '../logic/vigencia';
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
    await exigirNegocioVigente(deps.db, caller.negocioId!);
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

export interface EditarUsuarioInput {
  uid: string;
  rol?: 'supervisor' | 'trabajador';
  activo?: boolean;
}

export async function editarUsuarioImpl(
  deps: { db: Firestore; auth: Auth }, data: EditarUsuarioInput, caller: Caller,
): Promise<void> {
  if (caller.rol !== 'admin' && caller.rol !== 'superadmin') throw new Error('No autorizado');
  if (data.uid === caller.uid) throw new Error('No puedes editarte a ti mismo');
  if (data.rol !== undefined && data.rol !== 'supervisor' && data.rol !== 'trabajador') {
    throw new Error('Rol inválido: solo supervisor o trabajador');
  }
  if (data.rol === undefined && data.activo === undefined) throw new Error('Nada que editar');

  const snap = await deps.db.doc(`usuarios/${data.uid}`).get();
  const objetivo = snap.exists ? snap.data()! : null;
  // Para el admin, "no existe" y "otro negocio" deben ser indistinguibles (evita oráculo cross-tenant, LOG-05).
  if (caller.rol === 'admin' && (!objetivo || objetivo.negocioId !== caller.negocioId)) {
    throw new Error('El usuario no existe o no pertenece a tu negocio');
  }
  if (!objetivo) throw new Error('El usuario no existe');
  if (objetivo.rol !== 'supervisor' && objetivo.rol !== 'trabajador') {
    throw new Error('Solo se pueden editar supervisores y trabajadores');
  }
  if (caller.rol === 'admin') {
    await exigirNegocioVigente(deps.db, caller.negocioId!);
  }

  if (data.rol !== undefined) {
    await deps.auth.setCustomUserClaims(data.uid, { rol: data.rol, negocioId: objetivo.negocioId });
    await deps.db.doc(`usuarios/${data.uid}`).update({ rol: data.rol });
  }
  if (data.activo !== undefined) {
    await deps.auth.updateUser(data.uid, { disabled: !data.activo });
    await deps.db.doc(`usuarios/${data.uid}`).update({ activo: data.activo });
  }
}
