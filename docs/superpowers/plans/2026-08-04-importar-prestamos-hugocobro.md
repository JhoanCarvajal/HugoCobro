# Importar préstamos personales a HugoCobro — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir `scripts/importar-prestamos.mjs` que cargue 14 clientes con sus créditos y ledger de caja coherente al negocio de `admin@hugocobro.app` en producción (`hugocobro-42dce`), como datos de prueba realistas.

**Architecture:** Lógica de transformación PURA (parseo → docs de Firestore + agregados) separada de la capa de I/O (Admin SDK). Las funciones puras se prueban con el runner nativo `node:test` (sin Jest/Expo). El entry point descubre el destino, corre en dos fases (`--dry-run` offline / `--commit`), y escribe idempotentemente con IDs determinísticos `imp-CLI-NNN`.

**Tech Stack:** Node ESM (`.mjs`), `firebase-admin` (Admin SDK, ya en devDependencies), `node:test` + `node:assert`.

**Spec:** `docs/superpowers/specs/2026-08-03-importar-prestamos-hugocobro-design.md`

## Global Constraints

- **Rama de trabajo:** todo el desarrollo va en `feat/importar-prestamos` (no en `main`).
- **Montos:** enteros COP, sin decimales.
- **Modelo de interés:** `interesPct = 20` para "20% mensual", `0` para "sin interés". `totalAPagar = Math.round(montoPrestado * (1 + interesPct/100))`.
- **Frecuencia fija:** `tipoCobro = 'SEMANAL'`, `numCuotas = 4`, `valorCuota = Math.ceil(totalAPagar / 4)`.
- **IDs determinísticos:** cliente `imp-CLI-NNN`, crédito `imp-CLI-NNN-c1`, movimientos `imp-CLI-NNN-desembolso` / `imp-CLI-NNN-abono`. Escritura con `set()` (idempotente).
- **Signos de caja (`DIRECCION`):** `INVERSION/INGRESO/ABONO = +1`; `RETIRO/GASTO/DESEMBOLSO = -1`; `REFINANCIACION/ANULACION = 0`.
- **Fórmula de saldos diarios (de `functions/src/handlers/derivados.ts`):** `neto = cobrado + ingresado + invertido - gastado - retirado - prestado`; `saldoFinDia = saldoActual acumulado`; `saldoInicioDia = saldoFinDia - neto`.
- **Números esperados (verificación):** 14 clientes, 11 créditos activos, 3 pagados, 17 movimientos; total por cobrar (Σ `saldoPendiente` activos) = **$10.703.800**; `rutas.saldoActual` = **−$9.642.000**.
- **Ejecución real:** directo a prod con `--dry-run` como salvaguarda (sin fase de emulador). `--commit` exige confirmación interactiva.

---

## File Structure

- `scripts/importar-prestamos/dataset.mjs` — **Create.** Constante `CLIENTES` con las 14 entradas transcritas de `prestamos.md`. Sin dependencias.
- `scripts/importar-prestamos/transformar.mjs` — **Create.** Funciones puras + constantes de dirección/resumen. Sin `firebase-admin`, sin I/O. Es el núcleo testeable.
- `scripts/importar-prestamos/transformar.test.mjs` — **Create.** Tests `node:test` de dataset + funciones puras.
- `scripts/importar-prestamos.mjs` — **Create.** Entry point CLI: flags, `initializeApp`, descubrimiento del destino, dry-run (guarda JSON) y commit (escribe con Admin SDK).
- `package.json` — **Modify.** Añadir scripts npm `import:prestamos` y `test:import`.

---

## Task 1: Dataset de los 14 clientes

**Files:**
- Create: `scripts/importar-prestamos/dataset.mjs`
- Test: `scripts/importar-prestamos/transformar.test.mjs`

**Interfaces:**
- Produces: `CLIENTES` — array de 14 objetos `{ cli, nombreCanonico, alias, tasaOriginal, interesPct, montoPrestado, estado, fechaInicio, fechaCancelacion? }`. `estado` ∈ `'ACTIVO' | 'PAGADO'`. `fechaCancelacion` presente solo si `estado === 'PAGADO'`.

- [ ] **Step 1: Crear el dataset**

```js
// scripts/importar-prestamos/dataset.mjs
// Transcrito de ~/Documents/negocios_inversiones/prestamos.md (2026-08).
// interesPct: 20 = "20% mensual", 0 = "sin interés" (datos de prueba, no migración fiel).
// montoPrestado (activos) = saldo capital actual; (pagados) = monto histórico prestado.
export const CLIENTES = [
  { cli: '001', nombreCanonico: 'Pablo Maya',       alias: 'pablo',              tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 100000,  estado: 'PAGADO', fechaInicio: '2026-07-20', fechaCancelacion: '2026-07-21' },
  { cli: '002', nombreCanonico: 'Impacta',          alias: 'chibata',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 50000,   estado: 'ACTIVO', fechaInicio: '2026-07-20' },
  { cli: '003', nombreCanonico: 'Carlos',           alias: 'don carlos',         tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 350000,  estado: 'PAGADO', fechaInicio: '2026-07-08', fechaCancelacion: '2026-08-01' },
  { cli: '004', nombreCanonico: 'Nelson',           alias: 'compadre',           tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 3700000, estado: 'ACTIVO', fechaInicio: '2026-06-21' },
  { cli: '005', nombreCanonico: 'Tío de Nelson',    alias: 'tio de nelson',      tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 500000,  estado: 'ACTIVO', fechaInicio: '2026-07-02' },
  { cli: '006', nombreCanonico: 'Alejandro Rodas',  alias: 'alejo, alejandro',   tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 4159500, estado: 'ACTIVO', fechaInicio: '2026-01-01' },
  { cli: '007', nombreCanonico: 'Daniel',           alias: 'daniel, pri daniel', tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 477000,  estado: 'ACTIVO', fechaInicio: '2026-07-02' },
  { cli: '008', nombreCanonico: 'Jhon Gomez',       alias: 'pollo',              tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 20000,   estado: 'PAGADO', fechaInicio: '2026-07-19', fechaCancelacion: '2026-07-25' },
  { cli: '009', nombreCanonico: 'Gabriela Pulgarin',alias: 'gaby',               tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 260500,  estado: 'ACTIVO', fechaInicio: '2026-07-22' },
  { cli: '010', nombreCanonico: 'Arrocin',          alias: 'arrocin',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 110000,  estado: 'ACTIVO', fechaInicio: '2026-08-02' },
  { cli: '011', nombreCanonico: 'Sebastián Guatica',alias: '',                   tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 50000,   estado: 'ACTIVO', fechaInicio: '2026-07-17' },
  { cli: '012', nombreCanonico: 'Checho',           alias: 'checho',             tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 300000,  estado: 'ACTIVO', fechaInicio: '2026-07-28' },
  { cli: '013', nombreCanonico: 'Vallejo',          alias: 'vallejo',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 100000,  estado: 'ACTIVO', fechaInicio: '2026-07-27' },
  { cli: '014', nombreCanonico: 'Davinson Betancur',alias: 'davinson',           tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 29000,   estado: 'ACTIVO', fechaInicio: '2026-08-02' },
];
```

- [ ] **Step 2: Escribir el test de sanidad del dataset**

```js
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
```

- [ ] **Step 3: Correr el test (debe pasar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: PASS (3 tests). Si falla, corregir el dataset hasta que pase.

- [ ] **Step 4: Añadir scripts npm**

En `package.json`, dentro de `"scripts"`, añadir:
```json
    "import:prestamos": "node scripts/importar-prestamos.mjs",
    "test:import": "node --test scripts/importar-prestamos/*.test.mjs"
```

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos/dataset.mjs scripts/importar-prestamos/transformar.test.mjs package.json
git commit -m "feat(import): dataset de 14 préstamos + scripts npm"
```

---

## Task 2: Utilidades puras de cálculo (crédito + fechas)

**Files:**
- Create: `scripts/importar-prestamos/transformar.mjs`
- Test: `scripts/importar-prestamos/transformar.test.mjs`

**Interfaces:**
- Produces:
  - `TIPO_COBRO = 'SEMANAL'` (const), `NUM_CUOTAS = 4` (const)
  - `calcularCredito(montoPrestado: number, interesPct: number, numCuotas: number) => { totalAPagar: number, valorCuota: number }`
  - `intervaloDias(tipoCobro: string) => number`
  - `agregarDias(fechaISO: string, dias: number) => string` (YYYY-MM-DD)
  - `fechaFinEstimada(fechaInicio: string, tipoCobro: string, numCuotas: number) => string`
  - `fechaISOaMs(fechaISO: string) => number` (epoch ms, mediodía America/Bogotá)

- [ ] **Step 1: Escribir los tests (fallan primero)**

Añadir a `scripts/importar-prestamos/transformar.test.mjs`:
```js
import {
  calcularCredito, intervaloDias, agregarDias, fechaFinEstimada, fechaISOaMs,
  TIPO_COBRO, NUM_CUOTAS,
} from './transformar.mjs';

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
```

- [ ] **Step 2: Correr los tests (deben fallar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: FAIL — `Cannot find module './transformar.mjs'` / exports indefinidos.

- [ ] **Step 3: Implementar las utilidades**

```js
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
```

- [ ] **Step 4: Correr los tests (deben pasar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: PASS (dataset + utilidades).

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos/transformar.mjs scripts/importar-prestamos/transformar.test.mjs
git commit -m "feat(import): utilidades puras de cálculo de crédito y fechas"
```

---

## Task 3: Mapeo de cliente, crédito y movimientos

**Files:**
- Modify: `scripts/importar-prestamos/transformar.mjs`
- Test: `scripts/importar-prestamos/transformar.test.mjs`

**Interfaces:**
- Consumes: `calcularCredito`, `fechaFinEstimada`, `fechaISOaMs`, `TIPO_COBRO`, `NUM_CUOTAS` (Task 2).
- Produces:
  - `partirNombre(canonico: string) => { nombre: string, apellido: string }`
  - `documentoFicticio(nn: string) => string`, `telefonoFicticio(nn: string) => string`
  - `mapearCliente(entrada, ctx) => docCliente` con `ctx = { rutaId, uid }`
  - `mapearCredito(entrada, ctx) => docCredito`
  - `construirMovimientos(entrada, ctx) => Array<movimiento>` (el movimiento lleva `fechaMs: number` y `fechaDia: string`, NO `fecha`; el entry point lo convierte a Timestamp)

- [ ] **Step 1: Escribir los tests (fallan primero)**

Añadir a `transformar.test.mjs`:
```js
import {
  partirNombre, documentoFicticio, telefonoFicticio,
  mapearCliente, mapearCredito, construirMovimientos,
} from './transformar.mjs';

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
```

- [ ] **Step 2: Correr los tests (deben fallar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: FAIL — exports `partirNombre`, `mapearCliente`, etc. indefinidos.

- [ ] **Step 3: Implementar los mapeos**

Añadir a `transformar.mjs`:
```js
export function partirNombre(canonico) {
  const partes = canonico.trim().split(/\s+/);
  if (partes.length === 2) return { nombre: partes[0], apellido: partes[1] };
  return { nombre: canonico.trim(), apellido: '' };
}

export function documentoFicticio(nn) {
  return `9900000${nn}`;
}

export function telefonoFicticio(nn) {
  return `30000000${nn}`;
}

export function mapearCliente(e, ctx) {
  const { nombre, apellido } = partirNombre(e.nombreCanonico);
  return {
    id: `imp-CLI-${e.cli}`,
    rutaId: ctx.rutaId,
    nombre,
    apellido,
    documento: documentoFicticio(e.cli),
    direccionCasa: 'N/D (importado)',
    direccionNegocio: '',
    telefono: telefonoFicticio(e.cli),
    telefono2: null,
    observacion: `Importado de prestamos.md · CLI-${e.cli} · alias: ${e.alias || '—'} · tasa original: ${e.tasaOriginal}`,
    activo: true,
    creditosActivos: e.estado === 'PAGADO' ? 0 : 1,
    creadoEn: fechaISOaMs(e.fechaInicio),
    creadoPor: ctx.uid,
  };
}

export function mapearCredito(e, ctx) {
  const { totalAPagar, valorCuota } = calcularCredito(e.montoPrestado, e.interesPct, NUM_CUOTAS);
  const { nombre, apellido } = partirNombre(e.nombreCanonico);
  const pagado = e.estado === 'PAGADO';
  return {
    id: `imp-CLI-${e.cli}-c1`,
    rutaId: ctx.rutaId,
    clienteId: `imp-CLI-${e.cli}`,
    nombreCliente: `${nombre} ${apellido}`.trim(),
    montoPrestado: e.montoPrestado,
    interesPct: e.interesPct,
    totalAPagar,
    numCuotas: NUM_CUOTAS,
    valorCuota,
    tipoCobro: TIPO_COBRO,
    fechaInicio: e.fechaInicio,
    fechaFinEstimada: fechaFinEstimada(e.fechaInicio, TIPO_COBRO, NUM_CUOTAS),
    observacion: `Importado de prestamos.md · CLI-${e.cli}`,
    estado: pagado ? 'PAGADO' : 'ACTIVO',
    totalAbonado: pagado ? totalAPagar : 0,
    saldoPendiente: pagado ? 0 : totalAPagar,
    refinanciaDeId: null,
    saldoTransferido: null,
    dineroAdicional: null,
    refinanciadoPorId: null,
    creadoEn: fechaISOaMs(e.fechaInicio),
    creadoPor: ctx.uid,
  };
}

function movimientoBase(e, ctx, tipo, monto, fechaDia, descripcion, sufijo) {
  const fechaMs = fechaISOaMs(fechaDia);
  return {
    id: `imp-CLI-${e.cli}-${sufijo}`,
    tipo,
    rutaId: ctx.rutaId,
    monto,
    afectaCaja: true,
    fechaMs,
    fechaDia,
    descripcion,
    creditoId: `imp-CLI-${e.cli}-c1`,
    clienteId: `imp-CLI-${e.cli}`,
    creditoNuevoId: null,
    registradoPor: ctx.uid,
    estado: 'VIGENTE',
    anulaMovimientoId: null,
    motivoAnulacion: null,
    capturadoEn: fechaMs,
  };
}

export function construirMovimientos(e, ctx) {
  const movs = [
    movimientoBase(e, ctx, 'DESEMBOLSO', e.montoPrestado, e.fechaInicio, 'Desembolso (importado)', 'desembolso'),
  ];
  if (e.estado === 'PAGADO') {
    const { totalAPagar } = calcularCredito(e.montoPrestado, e.interesPct, NUM_CUOTAS);
    movs.push(
      movimientoBase(e, ctx, 'ABONO', totalAPagar, e.fechaCancelacion, 'Cancelación (importado)', 'abono'),
    );
  }
  return movs;
}
```

- [ ] **Step 4: Correr los tests (deben pasar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos/transformar.mjs scripts/importar-prestamos/transformar.test.mjs
git commit -m "feat(import): mapeo de cliente, crédito y movimientos"
```

---

## Task 4: Reconstrucción de agregados de caja

**Files:**
- Modify: `scripts/importar-prestamos/transformar.mjs`
- Test: `scripts/importar-prestamos/transformar.test.mjs`

**Interfaces:**
- Produces:
  - `DIRECCION`, `CAMPO_RESUMEN`, `CONTADOR_RESUMEN`, `RESUMEN_CERO` (consts, copiadas de `src/features/movimientos/direccion.ts`)
  - `calcularAgregados(movimientos: Array<{tipo,monto,afectaCaja,fechaDia}>, rutaId: string) => { saldoActual: number, resumenes: Array<ResumenDiario> }`
  - Cada `ResumenDiario` tiene el id lógico `${rutaId}_${fechaDia}` (se compone en el entry point) y los campos: `rutaId, fechaDia, cobrado, gastado, ingresado, invertido, retirado, prestado, numAbonos, numGastos, numIngresos, numInversiones, numRetiros, numDesembolsos, saldoInicioDia, saldoFinDia`.

- [ ] **Step 1: Escribir los tests (fallan primero)**

Añadir a `transformar.test.mjs`:
```js
import { calcularAgregados } from './transformar.mjs';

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
```

- [ ] **Step 2: Correr los tests (deben fallar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: FAIL — `calcularAgregados` indefinido.

- [ ] **Step 3: Implementar agregados**

Añadir a `transformar.mjs` (constantes copiadas literalmente de `src/features/movimientos/direccion.ts`):
```js
export const DIRECCION = {
  INVERSION: 1, INGRESO: 1, ABONO: 1,
  RETIRO: -1, GASTO: -1, DESEMBOLSO: -1,
  REFINANCIACION: 0, ANULACION: 0,
};

export const CAMPO_RESUMEN = {
  ABONO: 'cobrado', GASTO: 'gastado', INGRESO: 'ingresado',
  INVERSION: 'invertido', RETIRO: 'retirado', DESEMBOLSO: 'prestado',
};

export const CONTADOR_RESUMEN = {
  ABONO: 'numAbonos', GASTO: 'numGastos', INGRESO: 'numIngresos',
  INVERSION: 'numInversiones', RETIRO: 'numRetiros', DESEMBOLSO: 'numDesembolsos',
};

export const RESUMEN_CERO = {
  cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
  numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0,
};

// Recalcula saldoActual y resumenesDiarios desde CERO sobre el conjunto completo de
// movimientos VIGENTES de la ruta. Idempotente (no incrementa). Replica la fórmula de
// functions/src/handlers/derivados.ts: saldoInicioDia = saldoFinDia - neto.
export function calcularAgregados(movimientos, rutaId) {
  const porDia = new Map();
  for (const m of movimientos) {
    if (!porDia.has(m.fechaDia)) porDia.set(m.fechaDia, []);
    porDia.get(m.fechaDia).push(m);
  }
  const dias = [...porDia.keys()].sort(); // 'YYYY-MM-DD' ordena cronológicamente
  let saldo = 0;
  const resumenes = [];
  for (const dia of dias) {
    const r = { rutaId, fechaDia: dia, ...RESUMEN_CERO, saldoInicioDia: saldo, saldoFinDia: 0 };
    for (const m of porDia.get(dia)) {
      if (!m.afectaCaja) continue;
      const campo = CAMPO_RESUMEN[m.tipo];
      const contador = CONTADOR_RESUMEN[m.tipo];
      if (campo) r[campo] += m.monto;
      if (contador) r[contador] += 1;
      saldo += DIRECCION[m.tipo] * m.monto;
    }
    r.saldoFinDia = saldo;
    resumenes.push(r);
  }
  return { saldoActual: saldo, resumenes };
}
```

- [ ] **Step 4: Correr los tests (deben pasar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos/transformar.mjs scripts/importar-prestamos/transformar.test.mjs
git commit -m "feat(import): reconstrucción idempotente de agregados de caja"
```

---

## Task 5: Ensamblar el plan completo + verificación de números clave

**Files:**
- Modify: `scripts/importar-prestamos/transformar.mjs`
- Test: `scripts/importar-prestamos/transformar.test.mjs`

**Interfaces:**
- Consumes: `mapearCliente`, `mapearCredito`, `construirMovimientos`, `calcularAgregados` (Tasks 3-4).
- Produces:
  - `construirPlan(clientes, ctx) => { clientes, creditos, movimientos, resumenes, saldoActual }`
  - `resumenNumeros(plan) => { clientes, creditosActivos, creditosPagados, movimientos, resumenesDiarios, porCobrar, saldoActual }`

- [ ] **Step 1: Escribir los tests (fallan primero)** — estos fijan los números del Global Constraints

Añadir a `transformar.test.mjs`:
```js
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
```

- [ ] **Step 2: Correr los tests (deben fallar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: FAIL — `construirPlan` / `resumenNumeros` indefinidos.

- [ ] **Step 3: Implementar el ensamblado**

Añadir a `transformar.mjs`:
```js
export function construirPlan(clientes, ctx) {
  const docsClientes = clientes.map((e) => mapearCliente(e, ctx));
  const docsCreditos = clientes.map((e) => mapearCredito(e, ctx));
  const movimientos = clientes.flatMap((e) => construirMovimientos(e, ctx));
  const { saldoActual, resumenes } = calcularAgregados(movimientos, ctx.rutaId);
  return { clientes: docsClientes, creditos: docsCreditos, movimientos, resumenes, saldoActual };
}

export function resumenNumeros(plan) {
  const activos = plan.creditos.filter((c) => c.estado === 'ACTIVO');
  const pagados = plan.creditos.filter((c) => c.estado === 'PAGADO');
  return {
    clientes: plan.clientes.length,
    creditosActivos: activos.length,
    creditosPagados: pagados.length,
    movimientos: plan.movimientos.length,
    resumenesDiarios: plan.resumenes.length,
    porCobrar: activos.reduce((s, c) => s + c.saldoPendiente, 0),
    saldoActual: plan.saldoActual,
  };
}
```

- [ ] **Step 4: Correr los tests (deben pasar)**

Run: `node --test scripts/importar-prestamos/*.test.mjs`
Expected: PASS. Si `porCobrar` o `saldoActual` no coinciden, revisar el dataset (Task 1) — son la fuente de verdad de los números.

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos/transformar.mjs scripts/importar-prestamos/transformar.test.mjs
git commit -m "feat(import): ensamblado del plan y verificación de totales"
```

---

## Task 6: Entry point CLI — dry-run offline

**Files:**
- Create: `scripts/importar-prestamos.mjs`

**Interfaces:**
- Consumes: `CLIENTES` (dataset), `construirPlan`, `resumenNumeros` (transformar).
- Produces (comportamiento): `node scripts/importar-prestamos.mjs --dry-run` escribe `import-preview.json` en el directorio actual y muestra una tabla de números. No requiere credenciales ni red.

- [ ] **Step 1: Implementar el entry point (dry-run + esqueleto de flags)**

```js
// scripts/importar-prestamos.mjs
// Importa préstamos de prueba a HugoCobro.
//
// Dry-run (no escribe, no requiere credenciales):
//   node scripts/importar-prestamos.mjs --dry-run
// Commit a producción:
//   GOOGLE_APPLICATION_CREDENTIALS=<llave.json> GCLOUD_PROJECT=hugocobro-42dce \
//     node scripts/importar-prestamos.mjs --commit
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLIENTES } from './importar-prestamos/dataset.mjs';
import { construirPlan, resumenNumeros } from './importar-prestamos/transformar.mjs';

const args = process.argv.slice(2);
const esCommit = args.includes('--commit');
const CTX_PLACEHOLDER = { negocioId: '<negocioId>', rutaId: '<rutaId>', uid: '<uid>' };

function mostrarResumen(plan) {
  console.table(resumenNumeros(plan));
}

async function dryRun() {
  const plan = construirPlan(CLIENTES, CTX_PLACEHOLDER);
  const out = resolve(process.cwd(), 'import-preview.json');
  writeFileSync(out, JSON.stringify(plan, null, 2));
  console.log('DRY-RUN — no se escribió nada. IDs de referencia (negocioId/rutaId/uid) = placeholders.');
  mostrarResumen(plan);
  console.log(`Preview completo guardado en: ${out}`);
}

async function main() {
  if (!esCommit) {
    await dryRun();
    return;
  }
  // El modo --commit se implementa en la Task 7.
  const { commit } = await import('./importar-prestamos/commit.mjs');
  await commit(CLIENTES);
}

main().catch((err) => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
```

- [ ] **Step 2: Ejecutar el dry-run y verificar salida**

Run: `node scripts/importar-prestamos.mjs --dry-run`
Expected: imprime una tabla con `clientes: 14, creditosActivos: 11, creditosPagados: 3, movimientos: 17, porCobrar: 10703800, saldoActual: -9642000`, y crea `import-preview.json`.

- [ ] **Step 3: Inspeccionar el JSON generado**

Run: `node --test scripts/importar-prestamos/*.test.mjs` (confirma que las funciones siguen verdes) y abrir `import-preview.json` para revisar visualmente 2-3 clientes/créditos/movimientos.
Expected: estructura coherente; los movimientos traen `fechaMs` y `fechaDia` (aún sin `fecha` Timestamp — se añade en commit).

- [ ] **Step 4: Ignorar el preview en git**

Añadir a `.gitignore`:
```
import-preview.json
```

- [ ] **Step 5: Commit**

```bash
git add scripts/importar-prestamos.mjs .gitignore
git commit -m "feat(import): entry point CLI con dry-run offline"
```

---

## Task 7: Modo commit — descubrimiento del destino y escritura a prod

**Files:**
- Create: `scripts/importar-prestamos/commit.mjs`

**Interfaces:**
- Consumes: `construirPlan`, `resumenNumeros`, `calcularAgregados` (transformar); `firebase-admin`.
- Produces: `commit(clientes) => Promise<void>` — descubre destino, pide confirmación, escribe y verifica.
- Funciones internas testeables por lectura de código (I/O, sin test unitario automatizado):
  - `descubrirDestino(auth, db) => { uid, negocioId, rutaId }`
  - `movParaFirestore(mov, Timestamp) => docMovimiento` (reemplaza `fechaMs` por `fecha`/`creadoEn` Timestamp, quita `id`)
  - `escribirPlan(db, negocioId, plan, Timestamp) => { saldoActual, resumenesEscritos }`

- [ ] **Step 1: Implementar el módulo de commit**

```js
// scripts/importar-prestamos/commit.mjs
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import admin from 'firebase-admin';
import { construirPlan, resumenNumeros, calcularAgregados } from './transformar.mjs';

const EMAIL_ADMIN = 'admin@hugocobro.app';

export async function descubrirDestino(auth, db) {
  const user = await auth.getUserByEmail(EMAIL_ADMIN);
  const uid = user.uid;
  const usuarioSnap = await db.doc(`usuarios/${uid}`).get();
  if (!usuarioSnap.exists) throw new Error(`No existe el documento usuarios/${uid}`);
  const negocioId = usuarioSnap.data().negocioId;
  if (!negocioId) throw new Error(`El admin ${EMAIL_ADMIN} no tiene negocioId asignado`);

  const rutasCol = db.collection(`negocios/${negocioId}/rutas`);
  const activasSnap = await rutasCol.where('activa', '==', true).limit(1).get();
  let rutaId;
  if (!activasSnap.empty) {
    rutaId = activasSnap.docs[0].id;
  } else {
    const rutaRef = rutasCol.doc();
    await rutaRef.set({
      nombre: 'Préstamos personales',
      trabajadorId: uid,
      supervisorId: uid,
      activa: true,
      saldoActual: 0,
      creadoEn: Date.now(),
      creadoPor: uid,
    });
    rutaId = rutaRef.id;
    console.log(`Ruta creada: ${rutaId} ("Préstamos personales")`);
  }
  return { uid, negocioId, rutaId };
}

export function movParaFirestore(mov, Timestamp) {
  const { id, fechaMs, ...resto } = mov;
  return {
    ...resto,
    fecha: Timestamp.fromMillis(fechaMs),
    creadoEn: Timestamp.fromMillis(fechaMs),
  };
}

export async function escribirPlan(db, negocioId, plan, Timestamp) {
  const base = `negocios/${negocioId}`;
  const rutaId = plan.clientes[0].rutaId;

  // Batch 1: clientes, créditos, movimientos (IDs determinísticos → idempotente).
  const b1 = db.batch();
  for (const c of plan.clientes) {
    const { id, ...datos } = c;
    b1.set(db.doc(`${base}/clientes/${id}`), datos);
  }
  for (const cr of plan.creditos) {
    const { id, ...datos } = cr;
    b1.set(db.doc(`${base}/creditos/${id}`), datos);
  }
  for (const m of plan.movimientos) {
    b1.set(db.doc(`${base}/movimientos/${m.id}`), movParaFirestore(m, Timestamp));
  }
  await b1.commit();

  // Recalcular agregados desde TODOS los movimientos VIGENTES de la ruta (incluye preexistentes).
  const movSnap = await db
    .collection(`${base}/movimientos`)
    .where('rutaId', '==', rutaId)
    .where('estado', '==', 'VIGENTE')
    .get();
  const todos = movSnap.docs.map((d) => {
    const x = d.data();
    return { tipo: x.tipo, monto: x.monto, afectaCaja: x.afectaCaja, fechaDia: x.fechaDia };
  });
  const { saldoActual, resumenes } = calcularAgregados(todos, rutaId);

  // Batch 2: resúmenes diarios (set absoluto) + saldoActual de la ruta.
  const b2 = db.batch();
  for (const r of resumenes) {
    b2.set(db.doc(`${base}/resumenesDiarios/${rutaId}_${r.fechaDia}`), r);
  }
  b2.update(db.doc(`${base}/rutas/${rutaId}`), { saldoActual });
  await b2.commit();

  return { saldoActual, resumenesEscritos: resumenes.length };
}

export async function commit(clientes) {
  const projectId = process.env.GCLOUD_PROJECT;
  if (!projectId) throw new Error('Falta GCLOUD_PROJECT (ej. hugocobro-42dce)');
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error('Falta GOOGLE_APPLICATION_CREDENTIALS (ruta a la service-account key)');
  }
  admin.initializeApp({ projectId });
  const db = admin.firestore();
  const auth = admin.auth();
  const { Timestamp } = admin.firestore;

  const ctx = await descubrirDestino(auth, db);
  const plan = construirPlan(clientes, ctx);

  console.log(`\nDestino: proyecto "${projectId}", negocio ${ctx.negocioId}, ruta ${ctx.rutaId}`);
  console.table(resumenNumeros(plan));

  const rl = createInterface({ input, output });
  const resp = await rl.question(`\n¿Escribir estos datos en PRODUCCIÓN (${projectId})? Escribe "si" para confirmar: `);
  rl.close();
  if (resp.trim().toLowerCase() !== 'si') {
    console.log('Cancelado. No se escribió nada.');
    return;
  }

  const res = await escribirPlan(db, ctx.negocioId, plan, Timestamp);
  console.log(`\nListo. saldoActual de la ruta = ${res.saldoActual}; resúmenes diarios = ${res.resumenesEscritos}.`);
  console.log('Verifica en la app como admin@hugocobro.app: clientes, créditos y módulo de caja.');
}
```

- [ ] **Step 2: Verificar que el dry-run sigue intacto**

Run: `node scripts/importar-prestamos.mjs --dry-run`
Expected: mismos números que en Task 6 (el import dinámico de `commit.mjs` no se ejecuta en dry-run).

- [ ] **Step 3: Verificar que sin credenciales el commit falla limpio**

Run: `node scripts/importar-prestamos.mjs --commit`
Expected: termina con `ERROR: Falta GCLOUD_PROJECT ...` o `Falta GOOGLE_APPLICATION_CREDENTIALS ...` (no un stacktrace de firebase-admin). No escribe nada.

- [ ] **Step 4: Commit**

```bash
git add scripts/importar-prestamos/commit.mjs
git commit -m "feat(import): modo commit con descubrimiento del destino y escritura idempotente"
```

- [ ] **Step 5: Ejecución real contra producción (manual, requiere la service-account key del usuario)**

> Este paso lo ejecuta el usuario/operador con la credencial. No es automatizable en CI.

1. Descargar la service-account key de Firebase Console (proyecto `hugocobro-42dce` → Configuración → Cuentas de servicio → Generar nueva clave privada).
2. Exportar variables y correr:
```bash
export GOOGLE_APPLICATION_CREDENTIALS=/ruta/segura/hugocobro-42dce-adminsdk.json
export GCLOUD_PROJECT=hugocobro-42dce
node scripts/importar-prestamos.mjs --commit
```
3. Revisar la tabla de números impresa (debe mostrar `porCobrar: 10703800`, `saldoActual: -9642000`) y escribir `si` para confirmar.
4. **Segunda corrida (obligatoria):** volver a correr `node scripts/importar-prestamos.mjs --commit` con el mismo dataset y confirmar de nuevo con `si`. El trigger `onMovimientoCreado` recalcula `saldoInicioDia/saldoFinDia` tras la primera corrida y los deja planos (todos en el saldo global); la segunda corrida solo hace *updates* (no dispara el trigger otra vez) y deja el recálculo del propio script como palabra final sobre los saldos por-día.
5. **Verificación post-import:** abrir la app como `admin@hugocobro.app` y comprobar: 14 clientes en la ruta, 11 créditos activos + 3 pagados, y el módulo de caja mostrando `saldoActual` ≈ −$9.642.000. Cotejar el total por cobrar contra `prestamos.md`.
6. Si algo quedó mal, re-ejecutar es seguro (idempotente): corrige el dataset y vuelve a correr `--commit`.

---

## Self-Review

**Spec coverage:**
- Objetivo / datos de prueba realistas → Tasks 1-7. ✓
- 14 clientes (11 activos + 3 pagados) → dataset Task 1, verificado en Task 5. ✓
- Interés 20% encima / SEMANAL×4 → Global Constraints + Task 2/3, verificado Task 5. ✓
- Descubrimiento del negocio (uid → negocioId → ruta, crear ruta si falta) → Task 7 `descubrirDestino`. ✓
- Mapeo cliente/crédito/movimientos con campos ficticios y observación de trazabilidad → Task 3. ✓
- Ledger coherente (movimientos + saldoActual + resumenesDiarios + creditosActivos) → Task 3 (creditosActivos), Task 4 (agregados), Task 7 (escritura). ✓
- Idempotencia (IDs `imp-*`, recálculo absoluto) → Task 3/4/7. ✓
- Dos fases dry-run/commit + confirmación → Task 6/7. ✓
- Verificación post-import (números clave) → Task 5 (test) + Task 7 Step 5 (manual). ✓
- Fuera de alcance (sin emulador, sin INVERSION inicial, sin historial multi-préstamo) → respetado; INVERSION inicial queda como opción no incluida. ✓

**Placeholder scan:** sin "TBD/TODO"; todo el código está completo. El único paso manual (Task 7 Step 5) es intrínsecamente manual (requiere la credencial del usuario) y está detallado con comandos exactos.

**Type consistency:** nombres estables en todas las tasks — `calcularCredito`, `calcularAgregados`, `construirPlan`, `resumenNumeros`, `construirMovimientos`, `mapearCliente/Credito`, `fechaMs`/`fechaDia`, `DIRECCION/CAMPO_RESUMEN/CONTADOR_RESUMEN/RESUMEN_CERO`. El movimiento usa `fechaMs` en las funciones puras y se convierte a `fecha`/`creadoEn` Timestamp solo en `movParaFirestore` (Task 7). Los campos de doc coinciden con `src/types/models.ts`.

**Nota de aproximación conocida:** `fechaFinEstimada` usa una fórmula propia (`inicio + (numCuotas-1)×intervalo`) auto-contenida; al ser dato de prueba de un campo de solo-display, no requiere paridad exacta con `src/utils/fecha.ts`. Si se quisiera paridad, comparar con `src/features/creditos/creditosService.ts`.
