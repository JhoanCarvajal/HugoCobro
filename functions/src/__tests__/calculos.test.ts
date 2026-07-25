import { calcularRefinanciacion } from '../logic/calculos';

it('refinancia: interés nuevo sobre saldo + dinero adicional', () => {
  const r = calcularRefinanciacion(40000, {
    interesPct: 20, numCuotas: 12, tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 60000,
  });
  expect(r).toEqual({ montoPrestado: 100000, totalAPagar: 120000, valorCuota: 10000, fechaFinEstimada: '2026-08-12' });
});

it('refinancia sin dinero adicional', () => {
  const r = calcularRefinanciacion(50000, {
    interesPct: 10, numCuotas: 10, tipoCobro: 'SEMANAL', fechaInicio: '2026-08-01', dineroAdicional: 0,
  });
  expect(r.montoPrestado).toBe(50000);
  expect(r.totalAPagar).toBe(55000);
  expect(r.valorCuota).toBe(5500);
});

it('rechaza saldo <= 0 y adicional negativo', () => {
  const d = { interesPct: 10, numCuotas: 10, tipoCobro: 'DIARIO' as const, fechaInicio: '2026-08-01', dineroAdicional: 0 };
  expect(() => calcularRefinanciacion(0, d)).toThrow();
  expect(() => calcularRefinanciacion(1000, { ...d, dineroAdicional: -1 })).toThrow();
});
