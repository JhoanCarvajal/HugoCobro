import type { TipoCobro } from '../tipos';

export interface DatosRefinanciacion {
  interesPct: number; numCuotas: number; tipoCobro: TipoCobro;
  fechaInicio: string; dineroAdicional: number;
}
export interface CalculoRefinanciacion {
  montoPrestado: number; totalAPagar: number; valorCuota: number; fechaFinEstimada: string;
}

// DUPLICADO CONTROLADO de src/utils/{fecha,credito}.ts — mantener en sincronía (ver Global Constraints)
function agregarDias(fechaISO: string, dias: number): string {
  const [a, m, d] = fechaISO.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}
function intervaloDias(tipo: TipoCobro): number {
  return tipo === 'DIARIO' ? 1 : tipo === 'CADA_DOS_DIAS' ? 2 : 7;
}

export function calcularRefinanciacion(
  saldoPendiente: number, d: DatosRefinanciacion,
): CalculoRefinanciacion {
  if (saldoPendiente <= 0) throw new Error('El crédito no tiene saldo pendiente');
  if (!Number.isInteger(d.dineroAdicional) || d.dineroAdicional < 0) throw new Error('Dinero adicional inválido');
  if (!Number.isInteger(d.numCuotas) || d.numCuotas <= 0) throw new Error('Número de cuotas inválido');
  if (d.interesPct < 0) throw new Error('Interés inválido');
  const montoPrestado = saldoPendiente + d.dineroAdicional;
  const totalAPagar = Math.round(montoPrestado * (1 + d.interesPct / 100));
  const valorCuota = Math.ceil(totalAPagar / d.numCuotas);
  return {
    montoPrestado, totalAPagar, valorCuota,
    fechaFinEstimada: agregarDias(d.fechaInicio, (d.numCuotas - 1) * intervaloDias(d.tipoCobro)),
  };
}
