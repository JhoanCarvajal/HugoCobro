import type { ResumenDiario, TipoMovimiento } from '../../types/models';

export const DIRECCION: Record<TipoMovimiento, 1 | -1 | 0> = {
  INVERSION: 1, INGRESO: 1, ABONO: 1,
  RETIRO: -1, GASTO: -1, DESEMBOLSO: -1,
  REFINANCIACION: 0, ANULACION: 0,
};

export const CAMPO_RESUMEN: Partial<Record<TipoMovimiento, keyof ResumenDiario>> = {
  ABONO: 'cobrado', GASTO: 'gastado', INGRESO: 'ingresado',
  INVERSION: 'invertido', RETIRO: 'retirado', DESEMBOLSO: 'prestado',
};

export const CONTADOR_RESUMEN: Partial<Record<TipoMovimiento, keyof ResumenDiario>> = {
  ABONO: 'numAbonos', GASTO: 'numGastos', INGRESO: 'numIngresos',
  INVERSION: 'numInversiones', RETIRO: 'numRetiros', DESEMBOLSO: 'numDesembolsos',
};

export const RESUMEN_CERO = {
  cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
  numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0,
};
