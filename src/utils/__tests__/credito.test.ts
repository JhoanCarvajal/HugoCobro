import {
  calcularCredito, cuotasEsperadas, calcularAtraso, esVencido, fechaFinEstimada,
} from '../credito';

describe('Utils - Credito', () => {
  // Caso canónico del spec: $100.000 al 20% a 24 cuotas diarias
  const CASO = { montoPrestado: 100000, interesPct: 20, numCuotas: 24 };

  it('calcularCredito: interés simple fijo', () => {
    expect(calcularCredito(CASO.montoPrestado, CASO.interesPct, CASO.numCuotas))
      .toEqual({ totalAPagar: 120000, valorCuota: 5000 });
    // redondeo: cuota se redondea hacia arriba
    expect(calcularCredito(100000, 20, 23).valorCuota).toBe(Math.ceil(120000 / 23));
  });

  it('fechaFinEstimada: inicio + (numCuotas-1) × intervalo', () => {
    expect(fechaFinEstimada('2026-07-01', 'DIARIO', 24)).toBe('2026-07-24');
    expect(fechaFinEstimada('2026-07-01', 'SEMANAL', 4)).toBe('2026-07-22');
    expect(fechaFinEstimada('2026-07-01', 'CADA_DOS_DIAS', 10)).toBe('2026-07-19');
  });

  it('cuotasEsperadas cuenta días de cobro transcurridos, tope numCuotas', () => {
    expect(cuotasEsperadas('2026-07-01', 'DIARIO', 24, '2026-06-30')).toBe(0);
    expect(cuotasEsperadas('2026-07-01', 'DIARIO', 24, '2026-07-01')).toBe(1);
    expect(cuotasEsperadas('2026-07-01', 'DIARIO', 24, '2026-07-05')).toBe(5);
    expect(cuotasEsperadas('2026-07-01', 'DIARIO', 24, '2026-09-01')).toBe(24);
    expect(cuotasEsperadas('2026-07-01', 'SEMANAL', 4, '2026-07-08')).toBe(2);
    expect(cuotasEsperadas('2026-07-01', 'CADA_DOS_DIAS', 10, '2026-07-05')).toBe(3);
  });

  it('calcularAtraso compara lo esperado con lo abonado', () => {
    const c = { fechaInicio: '2026-07-01', tipoCobro: 'DIARIO' as const, numCuotas: 24,
      valorCuota: 5000, totalAPagar: 120000, totalAbonado: 15000 };
    // al día 5 debería llevar 25.000; abonó 15.000
    expect(calcularAtraso(c, '2026-07-05')).toEqual({ montoAtrasado: 10000, cuotasAtrasadas: 2 });
    expect(calcularAtraso({ ...c, totalAbonado: 25000 }, '2026-07-05'))
      .toEqual({ montoAtrasado: 0, cuotasAtrasadas: 0 });
  });

  it('esVencido: pasó la fecha fin y queda saldo', () => {
    const c = { fechaFinEstimada: '2026-07-24', saldoPendiente: 1000, estado: 'ACTIVO' as const };
    expect(esVencido(c, '2026-07-25')).toBe(true);
    expect(esVencido(c, '2026-07-24')).toBe(false);
    expect(esVencido({ ...c, saldoPendiente: 0 }, '2026-07-25')).toBe(false);
    expect(esVencido({ ...c, estado: 'PAGADO' as const }, '2026-07-25')).toBe(false);
  });
});
