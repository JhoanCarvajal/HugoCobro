// scripts/importar-prestamos/transformar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTES } from './dataset.mjs';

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
