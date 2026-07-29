import * as admin from 'firebase-admin';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import type { Caller } from './tipos';
import { crearUsuarioImpl, editarUsuarioImpl } from './handlers/usuarios';
import { activarNegocioImpl } from './handlers/suscripcion';
import { anularMovimientoImpl } from './handlers/movimientos';
import { refinanciarCreditoImpl } from './handlers/creditos';
import { cerrarCuadreImpl } from './handlers/cuadres';
import { procesarMovimientoImpl, type MovimientoTrigger } from './handlers/derivados';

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
export const editarUsuario = onCall((req) =>
  ejecutar(() => editarUsuarioImpl({ db, auth }, req.data, caller(req))));
export const activarNegocio = onCall((req) =>
  ejecutar(() => activarNegocioImpl({ db }, req.data, caller(req))));
export const anularMovimiento = onCall((req) =>
  ejecutar(() => anularMovimientoImpl({ db }, req.data, caller(req))));
export const refinanciarCredito = onCall((req) =>
  ejecutar(() => refinanciarCreditoImpl({ db }, req.data, caller(req))));
export const cerrarCuadre = onCall((req) =>
  ejecutar(() => cerrarCuadreImpl({ db }, req.data, caller(req))));

export const onMovimientoCreado = onDocumentCreated(
  'negocios/{negocioId}/movimientos/{movId}',
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const mov = { id: snap.id, ...snap.data() } as MovimientoTrigger;
    await procesarMovimientoImpl(db, event.params.negocioId, mov);
  },
);
