// scripts/importar-prestamos/transformar.mjs
export const TIPO_COBRO = 'SEMANAL';
export const NUM_CUOTAS = 4;

export function calcularCredito(montoPrestado, interesPct, numCuotas) {
  const totalAPagar = Math.round(montoPrestado * (1 + interesPct / 100));
  const valorCuota = Math.ceil(totalAPagar / numCuotas);
  return { totalAPagar, valorCuota };
}

export function intervaloDias(tipoCobro) {
  if (tipoCobro === 'SEMANAL') return 7;
  if (tipoCobro === 'CADA_DOS_DIAS') return 2;
  return 1; // DIARIO
}

export function agregarDias(fechaISO, dias) {
  const [y, m, d] = fechaISO.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + dias * 86400000);
  const yy = t.getUTCFullYear();
  const mm = String(t.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(t.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function fechaFinEstimada(fechaInicio, tipoCobro, numCuotas) {
  return agregarDias(fechaInicio, (numCuotas - 1) * intervaloDias(tipoCobro));
}

export function fechaISOaMs(fechaISO) {
  // Mediodía en America/Bogotá (UTC-5, sin horario de verano) para evitar bordes de medianoche.
  return Date.parse(`${fechaISO}T12:00:00-05:00`);
}
