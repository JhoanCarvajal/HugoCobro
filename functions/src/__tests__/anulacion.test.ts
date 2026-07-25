import { efectosAnulacion, TIPOS_ANULABLES } from '../logic/anulacion';

it('ABONO anulado: caja baja, cobrado baja, crédito revierte', () => {
  expect(efectosAnulacion({ tipo: 'ABONO', monto: 5000 })).toEqual({
    deltaSaldo: -5000, campoResumen: 'cobrado', contadorResumen: 'numAbonos',
    credito: { deltaAbonado: -5000 },
  });
});

it('GASTO anulado: caja sube, gastado baja', () => {
  expect(efectosAnulacion({ tipo: 'GASTO', monto: 3000 })).toEqual({
    deltaSaldo: 3000, campoResumen: 'gastado', contadorResumen: 'numGastos', credito: null,
  });
});

it('solo tipos anulables', () => {
  expect(TIPOS_ANULABLES).toEqual(['ABONO', 'GASTO', 'INGRESO', 'INVERSION', 'RETIRO']);
  expect(() => efectosAnulacion({ tipo: 'DESEMBOLSO', monto: 1 })).toThrow();
  expect(() => efectosAnulacion({ tipo: 'ANULACION', monto: 1 })).toThrow();
});
