// scripts/importar-prestamos/transformar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTES } from './dataset.mjs';
import {
  calcularCredito, intervaloDias, agregarDias, fechaFinEstimada, fechaISOaMs,
  TIPO_COBRO, NUM_CUOTAS,
} from './transformar.mjs';

test('dataset tiene 14 entradas con IDs únicos', () => {
  assert.equal(CLIENTES.length, 14);
  const ids = new Set(CLIENTES.map((c) => c.cli));
  assert.equal(ids.size, 14);
});

test('dataset: campos obligatorios y montos positivos', () => {
  for (const c of CLIENTES) {
    assert.match(c.cli, /^\d{3}$/);
    assert.ok(c.nombreCanonico.length > 0);
    assert.ok([0, 20].includes(c.interesPct));
    assert.ok(Number.isInteger(c.montoPrestado) && c.montoPrestado > 0);
    assert.ok(['ACTIVO', 'PAGADO'].includes(c.estado));
    assert.match(c.fechaInicio, /^\d{4}-\d{2}-\d{2}$/);
    if (c.estado === 'PAGADO') assert.match(c.fechaCancelacion, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('dataset: 11 activos y 3 pagados', () => {
  assert.equal(CLIENTES.filter((c) => c.estado === 'ACTIVO').length, 11);
  assert.equal(CLIENTES.filter((c) => c.estado === 'PAGADO').length, 3);
});

test('calcularCredito: 20% sobre 3.700.000 → 4.440.000, cuota 1.110.000', () => {
  assert.deepEqual(calcularCredito(3700000, 20, 4), { totalAPagar: 4440000, valorCuota: 1110000 });
});

test('calcularCredito: sin interés (0%) mantiene el monto', () => {
  assert.deepEqual(calcularCredito(477000, 0, 4), { totalAPagar: 477000, valorCuota: 119250 });
});

test('calcularCredito: valorCuota redondea hacia arriba', () => {
  // 34.800 / 4 = 8.700 exacto; 260.500 / 4 = 65.125 exacto
  assert.equal(calcularCredito(29000, 20, 4).valorCuota, 8700);
  assert.equal(calcularCredito(260500, 0, 4).valorCuota, 65125);
});

test('intervaloDias', () => {
  assert.equal(intervaloDias('SEMANAL'), 7);
  assert.equal(intervaloDias('CADA_DOS_DIAS'), 2);
  assert.equal(intervaloDias('DIARIO'), 1);
});

test('agregarDias cruza fin de mes', () => {
  assert.equal(agregarDias('2026-07-28', 21), '2026-08-18');
  assert.equal(agregarDias('2026-01-01', 0), '2026-01-01');
});

test('fechaFinEstimada SEMANAL x4 = inicio + 21 días', () => {
  assert.equal(fechaFinEstimada('2026-07-20', TIPO_COBRO, NUM_CUOTAS), '2026-08-10');
});

test('fechaISOaMs es determinística y coincide con mediodía Bogotá', () => {
  assert.equal(fechaISOaMs('2026-07-20'), Date.parse('2026-07-20T12:00:00-05:00'));
});
