// scripts/importar-prestamos/transformar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIENTES } from './dataset.mjs';
import {
  calcularCredito, intervaloDias, agregarDias, fechaFinEstimada, fechaISOaMs,
  TIPO_COBRO, NUM_CUOTAS,
  partirNombre, documentoFicticio, telefonoFicticio,
  mapearCliente, mapearCredito, construirMovimientos,
  calcularAgregados,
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

const CTX = { rutaId: 'ruta1', uid: 'uid1' };
const buscar = (cli) => CLIENTES.find((c) => c.cli === cli);

test('partirNombre: dos palabras → nombre/apellido', () => {
  assert.deepEqual(partirNombre('Alejandro Rodas'), { nombre: 'Alejandro', apellido: 'Rodas' });
});
test('partirNombre: una palabra → apellido vacío', () => {
  assert.deepEqual(partirNombre('Impacta'), { nombre: 'Impacta', apellido: '' });
});
test('partirNombre: tres palabras → todo va a nombre', () => {
  assert.deepEqual(partirNombre('Tío de Nelson'), { nombre: 'Tío de Nelson', apellido: '' });
});

test('documento y teléfono ficticios son determinísticos', () => {
  assert.equal(documentoFicticio('02'), '990000002');
  assert.equal(telefonoFicticio('02'), '3000000002');
});

test('mapearCliente: activo → creditosActivos 1, id determinístico', () => {
  const c = mapearCliente(buscar('004'), CTX);
  assert.equal(c.id, 'imp-CLI-004');
  assert.equal(c.nombre, 'Nelson');
  assert.equal(c.apellido, '');
  assert.equal(c.rutaId, 'ruta1');
  assert.equal(c.creditosActivos, 1);
  assert.equal(c.activo, true);
  assert.equal(c.telefono2, null);
  assert.equal(c.creadoPor, 'uid1');
  assert.match(c.observacion, /CLI-004/);
});

test('mapearCliente: pagado → creditosActivos 0', () => {
  assert.equal(mapearCliente(buscar('001'), CTX).creditosActivos, 0);
});

test('mapearCredito: activo → saldoPendiente = totalAPagar, estado ACTIVO', () => {
  const cr = mapearCredito(buscar('004'), CTX);
  assert.equal(cr.id, 'imp-CLI-004-c1');
  assert.equal(cr.clienteId, 'imp-CLI-004');
  assert.equal(cr.nombreCliente, 'Nelson');
  assert.equal(cr.montoPrestado, 3700000);
  assert.equal(cr.totalAPagar, 4440000);
  assert.equal(cr.valorCuota, 1110000);
  assert.equal(cr.tipoCobro, 'SEMANAL');
  assert.equal(cr.numCuotas, 4);
  assert.equal(cr.estado, 'ACTIVO');
  assert.equal(cr.totalAbonado, 0);
  assert.equal(cr.saldoPendiente, 4440000);
  assert.equal(cr.refinanciaDeId, null);
});

test('mapearCredito: pagado → totalAbonado = totalAPagar, saldo 0, estado PAGADO', () => {
  const cr = mapearCredito(buscar('001'), CTX);
  assert.equal(cr.estado, 'PAGADO');
  assert.equal(cr.totalAPagar, 120000);
  assert.equal(cr.totalAbonado, 120000);
  assert.equal(cr.saldoPendiente, 0);
});

test('construirMovimientos: activo → solo DESEMBOLSO', () => {
  const ms = construirMovimientos(buscar('004'), CTX);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].id, 'imp-CLI-004-desembolso');
  assert.equal(ms[0].tipo, 'DESEMBOLSO');
  assert.equal(ms[0].monto, 3700000);
  assert.equal(ms[0].afectaCaja, true);
  assert.equal(ms[0].estado, 'VIGENTE');
  assert.equal(ms[0].fechaDia, '2026-06-21');
  assert.equal(ms[0].creditoId, 'imp-CLI-004-c1');
  assert.equal(typeof ms[0].fechaMs, 'number');
});

test('construirMovimientos: pagado → DESEMBOLSO + ABONO por totalAPagar', () => {
  const ms = construirMovimientos(buscar('001'), CTX);
  assert.equal(ms.length, 2);
  const abono = ms.find((m) => m.tipo === 'ABONO');
  assert.equal(abono.id, 'imp-CLI-001-abono');
  assert.equal(abono.monto, 120000);
  assert.equal(abono.fechaDia, '2026-07-21');
});

test('calcularAgregados: un desembolso deja caja negativa y resumen del día', () => {
  const movs = [{ tipo: 'DESEMBOLSO', monto: 100000, afectaCaja: true, fechaDia: '2026-07-20' }];
  const { saldoActual, resumenes } = calcularAgregados(movs, 'ruta1');
  assert.equal(saldoActual, -100000);
  assert.equal(resumenes.length, 1);
  const r = resumenes[0];
  assert.equal(r.rutaId, 'ruta1');
  assert.equal(r.fechaDia, '2026-07-20');
  assert.equal(r.prestado, 100000);
  assert.equal(r.numDesembolsos, 1);
  assert.equal(r.cobrado, 0);
  assert.equal(r.saldoInicioDia, 0);
  assert.equal(r.saldoFinDia, -100000);
});

test('calcularAgregados: días ordenados, saldoInicioDia encadena con el día previo', () => {
  const movs = [
    { tipo: 'ABONO', monto: 30000, afectaCaja: true, fechaDia: '2026-07-21' },
    { tipo: 'DESEMBOLSO', monto: 100000, afectaCaja: true, fechaDia: '2026-07-20' },
  ];
  const { saldoActual, resumenes } = calcularAgregados(movs, 'ruta1');
  assert.equal(saldoActual, -70000);
  assert.deepEqual(resumenes.map((r) => r.fechaDia), ['2026-07-20', '2026-07-21']);
  assert.equal(resumenes[1].saldoInicioDia, -100000);
  assert.equal(resumenes[1].saldoFinDia, -70000);
  assert.equal(resumenes[1].cobrado, 30000);
  assert.equal(resumenes[1].numAbonos, 1);
});

test('calcularAgregados: saldoInicioDia = saldoFinDia - neto (fórmula derivados.ts)', () => {
  const movs = [
    { tipo: 'DESEMBOLSO', monto: 100000, afectaCaja: true, fechaDia: '2026-07-20' },
    { tipo: 'ABONO', monto: 20000, afectaCaja: true, fechaDia: '2026-07-20' },
  ];
  const { resumenes } = calcularAgregados(movs, 'ruta1');
  const r = resumenes[0];
  const neto = r.cobrado + r.ingresado + r.invertido - r.gastado - r.retirado - r.prestado;
  assert.equal(r.saldoInicioDia, r.saldoFinDia - neto);
});

import { construirPlan, resumenNumeros } from './transformar.mjs';

test('construirPlan sobre el dataset real produce los totales esperados', () => {
  const plan = construirPlan(CLIENTES, { rutaId: 'ruta1', uid: 'uid1' });
  const n = resumenNumeros(plan);
  assert.equal(n.clientes, 14);
  assert.equal(n.creditosActivos, 11);
  assert.equal(n.creditosPagados, 3);
  assert.equal(n.movimientos, 17); // 14 desembolsos + 3 abonos
  assert.equal(n.porCobrar, 10703800);
  assert.equal(n.saldoActual, -9642000);
});

test('construirPlan: cada crédito activo referencia un cliente existente', () => {
  const plan = construirPlan(CLIENTES, { rutaId: 'ruta1', uid: 'uid1' });
  const idsClientes = new Set(plan.clientes.map((c) => c.id));
  for (const cr of plan.creditos) assert.ok(idsClientes.has(cr.clienteId));
});
