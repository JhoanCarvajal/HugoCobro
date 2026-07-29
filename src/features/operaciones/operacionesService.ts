import { httpsCallable, type Functions } from 'firebase/functions';
import type { TipoCobro } from '../../types/models';

export async function refinanciarCredito(fns: Functions, datos: {
  negocioId: string; creditoId: string; interesPct: number; numCuotas: number;
  tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number; observacion?: string;
}): Promise<{ creditoNuevoId: string }> {
  const fn = httpsCallable(fns, 'refinanciarCredito');
  const r = await fn(datos);
  return r.data as { creditoNuevoId: string };
}

export async function anularMovimiento(fns: Functions, datos: {
  negocioId: string; movimientoId: string; motivo: string;
}): Promise<{ anulacionId: string }> {
  const fn = httpsCallable(fns, 'anularMovimiento');
  const r = await fn(datos);
  return r.data as { anulacionId: string };
}
