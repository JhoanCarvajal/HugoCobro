import * as admin from 'firebase-admin';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import type { Caller } from './tipos';
import { crearUsuarioImpl } from './handlers/usuarios';
import { activarNegocioImpl } from './handlers/suscripcion';

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();

function caller(req: CallableRequest): Caller {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Inicia sesión');
  return {
    uid: req.auth.uid,
    rol: (req.auth.token.rol as Caller['rol']) ?? 'trabajador',
    negocioId: (req.auth.token.negocioId as string | undefined) ?? null,
  };
}

async function ejecutar<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof HttpsError) throw e;
    throw new HttpsError('failed-precondition', (e as Error).message);
  }
}

export const crearUsuario = onCall((req) =>
  ejecutar(() => crearUsuarioImpl({ db, auth }, req.data, caller(req))));
export const activarNegocio = onCall((req) =>
  ejecutar(() => activarNegocioImpl({ db }, req.data, caller(req))));
