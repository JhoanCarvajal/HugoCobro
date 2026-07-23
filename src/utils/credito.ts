import type { Credito, TipoCobro } from '../types/models';
import { agregarDias, diasEntre } from './fecha';

export function intervaloDias(tipo: TipoCobro): number {
  return tipo === 'DIARIO' ? 1 : tipo === 'CADA_DOS_DIAS' ? 2 : 7;
}

export function calcularCredito(montoPrestado: number, interesPct: number, numCuotas: number) {
  const totalAPagar = Math.round(montoPrestado * (1 + interesPct / 100));
  const valorCuota = Math.ceil(totalAPagar / numCuotas);
  return { totalAPagar, valorCuota };
}

export function fechaFinEstimada(fechaInicio: string, tipo: TipoCobro, numCuotas: number): string {
  return agregarDias(fechaInicio, (numCuotas - 1) * intervaloDias(tipo));
}

export function cuotasEsperadas(
  fechaInicio: string, tipo: TipoCobro, numCuotas: number, hoy: string,
): number {
  const dias = diasEntre(fechaInicio, hoy);
  if (dias < 0) return 0;
  return Math.min(numCuotas, Math.floor(dias / intervaloDias(tipo)) + 1);
}

export function calcularAtraso(
  c: Pick<Credito, 'fechaInicio' | 'tipoCobro' | 'numCuotas' | 'valorCuota' | 'totalAPagar' | 'totalAbonado'>,
  hoy: string,
): { montoAtrasado: number; cuotasAtrasadas: number } {
  const esperadas = cuotasEsperadas(c.fechaInicio, c.tipoCobro, c.numCuotas, hoy);
  const montoEsperado = Math.min(c.totalAPagar, esperadas * c.valorCuota);
  const montoAtrasado = Math.max(0, montoEsperado - c.totalAbonado);
  return { montoAtrasado, cuotasAtrasadas: Math.ceil(montoAtrasado / c.valorCuota) };
}

export function esVencido(
  c: Pick<Credito, 'fechaFinEstimada' | 'saldoPendiente' | 'estado'>,
  hoy: string,
): boolean {
  return c.estado === 'ACTIVO' && c.saldoPendiente > 0 && hoy > c.fechaFinEstimada;
}
