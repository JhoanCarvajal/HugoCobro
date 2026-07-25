# HugoCobro — Fase 1: Fundación — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la fundación completa de HugoCobro: dominio tipado, utilidades de crédito/dinero, Firebase (Auth+Firestore+Functions) con emuladores, reglas de seguridad multi-tenant testeadas, Cloud Functions privilegiadas, y los servicios de datos (rutas, clientes, créditos, movimientos) con tests de integración — todo listo para que la Fase 2 construya pantallas encima.

**Architecture:** Features verticales (`src/features/<f>/{Service,Schema,Hook}`): los services reciben la instancia `Firestore` como primer parámetro (inyección — permite testearlos contra el emulador con contextos autenticados con claims) y no importan React. Operaciones privilegiadas o multi-documento complejas viven en Cloud Functions (`functions/`), con la lógica de negocio pura extraída a módulos testeables sin emulador. Los agregados (`saldoActual`, `resumenesDiarios`, totales de crédito) se actualizan en la MISMA transacción que crea cada movimiento.

**Tech Stack:** Expo SDK 57 · React Native 0.86 · React 19 · TypeScript estricto · Firebase Web SDK 12 (Auth email/contraseña + Firestore long-polling) · Cloud Functions v2 (Node 20, firebase-admin 13) · Zod 4 · Zustand 5 · Jest 29 + jest-expo · @firebase/rules-unit-testing 5 · firebase-tools 15.

**Spec:** `docs/superpowers/specs/2026-07-23-esquema-bd-cobros-design.md` — leerlo antes de ejecutar cualquier tarea.

## Global Constraints

- **Montos en pesos colombianos enteros positivos** (sin decimales ni centavos). Todo monto es `number` entero.
- **Los movimientos NUNCA se borran ni editan.** Única mutación permitida: `estado: 'VIGENTE' → 'ANULADO'` hecha por la Cloud Function `anularMovimiento`. Las reglas prohíben `delete` siempre.
- **Agregados en la misma transacción:** todo movimiento actualiza `rutas.saldoActual` y `resumenesDiarios/{rutaId_fechaDia}` en su misma transacción. Invariante: `saldoActual = Σ entradas − Σ salidas` de movimientos VIGENTES con `afectaCaja: true`.
- **Dirección por tipo:** entran INVERSION/INGRESO/ABONO; salen RETIRO/GASTO/DESEMBOLSO; REFINANCIACION y ANULACION llevan `afectaCaja: false`.
- **Los services no importan React** y reciben `db: Firestore` como primer parámetro. Las pantallas (Fase 2) jamás llaman Firestore directo.
- **Multi-tenant:** custom claims `{ rol, negocioId }`; todo acceso exige negocio `activo == true && request.time < activoHasta` (excepto superadmin).
- **IDs derivados:** documento de resumen diario = `${rutaId}_${fechaDia}`; `fechaDia` = 'YYYY-MM-DD' en la zona horaria del negocio (`America/Bogota` por defecto).
- **Proyecto de emulador:** `demo-hugocobro`. Puertos: auth 9099, firestore 8080, functions 5001.
- **`npm test` corre solo tests unitarios**; los archivos `*.emulator.test.ts` corren únicamente bajo `npm run test:emulator` (jest los ignora si no está `FIRESTORE_EMULATOR_HOST`).
- **TDD:** test que falla → implementación → test que pasa. **Mínimo un commit por tarea.** Conventional Commits en español (`feat(scope):`, `fix:`, `docs(spec):`, `test:`, `chore:`).
- **Duplicación controlada:** `functions/src/logic/calculos.ts` duplica las fórmulas de `src/utils/credito.ts` (no hay monorepo compartido). Ambos lados tienen tests con los MISMOS casos numéricos; si cambias una fórmula, cambia ambas.

## File Structure

```
HugoCobro/
├── app.config.js, package.json, tsconfig.json, jest.config.js, jest.setup.ts
├── firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
├── .env.example, .gitignore
├── app/                          (Fase 2 — solo App mínima por ahora)
├── src/
│   ├── lib/firebase.ts           init app/auth/db/functions + conectarEmuladores()
│   ├── types/models.ts           TODAS las entidades del dominio
│   ├── utils/
│   │   ├── dinero.ts             formatearMoneda, parsearMonto
│   │   ├── fecha.ts              hoyISO(zona), agregarDias
│   │   └── credito.ts            calcularCredito, cuotasEsperadas, calcularAtraso, esVencido
│   ├── stores/sessionStore.ts    zustand: usuario, negocio, suspendido, cargando
│   ├── features/
│   │   ├── auth/authService.ts, useAuth.ts
│   │   ├── rutas/rutasService.ts, rutasSchema.ts
│   │   ├── clientes/clientesService.ts, clientesSchema.ts
│   │   ├── creditos/creditosService.ts, creditosSchema.ts
│   │   └── movimientos/movimientosService.ts, direccion.ts
│   └── __tests__/                unit + *.emulator.test.ts
├── functions/
│   ├── package.json, tsconfig.json, jest.config.js
│   └── src/
│       ├── index.ts              exporta las 5 callables
│       ├── logic/calculos.ts     refinanciación (pura)
│       ├── logic/anulacion.ts    efectosAnulacion (pura)
│       ├── handlers/usuarios.ts      crearUsuarioImpl
│       ├── handlers/suscripcion.ts   activarNegocioImpl
│       ├── handlers/movimientos.ts   anularMovimientoImpl
│       ├── handlers/creditos.ts      refinanciarCreditoImpl
│       ├── handlers/cuadres.ts       cerrarCuadreImpl
│       └── __tests__/            logic unit + handlers *.emulator.test.ts
└── scripts/superadmin.mjs        crear-superadmin | crear-negocio | crear-admin | activar
```

---

### Task 1: Scaffolding Expo + Jest + tipos del dominio + utilidad de dinero

**Files:**
- Create: proyecto Expo en la raíz, `jest.config.js`, `jest.setup.ts`, `src/types/models.ts`, `src/utils/dinero.ts`
- Test: `src/utils/__tests__/dinero.test.ts`

**Interfaces:**
- Produces: todos los tipos de `src/types/models.ts` (abajo, completos); `formatearMoneda(monto: number): string`; `parsearMonto(texto: string): number | null`

- [ ] **Step 1: Crear el proyecto Expo (la carpeta ya tiene git, docs/ y CLAUDE.md — no chocan)**

```bash
cd /Users/jhoancarvajal/Documents/HugoCobro
npx create-expo-app@latest . --template blank-typescript --no-install
npm install
```

Si `create-expo-app` se niega por carpeta no vacía: crear en `/tmp/hugocobro-tmp`, mover todo su contenido (incluidos ocultos, SIN el `.git` del tmp) a la raíz del repo y borrar el tmp.

- [ ] **Step 2: Instalar dependencias exactas**

```bash
npx expo install expo-router expo-constants expo-linking expo-status-bar react-native-screens react-native-safe-area-context @react-native-async-storage/async-storage
npm install firebase@^12.15.0 zustand@^5.0.14 zod@^4.4.3 react-hook-form@^7.80.0
npm install -D jest@^29.7.0 jest-expo@^57.0.0 @testing-library/react-native@^14.0.1 @types/jest@^29.5.14 @firebase/rules-unit-testing@^5.0.1 firebase-tools@^15.22.4 jsdom@^20.0.3 undici@^7.28.0
```

En `package.json` fijar `"main": "expo-router/entry"` y agregar scripts:

```json
"scripts": {
  "start": "expo start",
  "android": "expo run:android",
  "test": "jest",
  "test:watch": "jest --watch",
  "test:emulator": "firebase emulators:exec --only firestore,auth --project demo-hugocobro \"jest --runInBand --forceExit\"",
  "test:functions": "npm --prefix functions test",
  "test:functions:emulator": "firebase emulators:exec --only firestore,auth --project demo-hugocobro \"npm --prefix functions test -- --runInBand\"",
  "typecheck": "tsc --noEmit"
}
```

- [ ] **Step 3: Configurar Jest**

`jest.config.js`:

```js
const enEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: enEmulador
    ? ['/node_modules/', '/functions/']
    : ['/node_modules/', '/functions/', '\\.emulator\\.test\\.'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router|firebase|@firebase/.*))',
  ],
  transform: { '^.+\\.mjs$': 'babel-jest' },
};
```

`jest.setup.ts` (versión mínima; la Task 3 lo completa):

```ts
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);
```

`tsconfig.json`:

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": { "strict": true, "types": ["jest"] }
}
```

- [ ] **Step 4: Escribir el test que falla — `src/utils/__tests__/dinero.test.ts`**

```ts
import { formatearMoneda, parsearMonto } from '../dinero';

describe('formatearMoneda', () => {
  it('separa miles con punto y antepone $', () => {
    expect(formatearMoneda(1234567)).toBe('$1.234.567');
    expect(formatearMoneda(5000)).toBe('$5.000');
    expect(formatearMoneda(0)).toBe('$0');
    expect(formatearMoneda(999)).toBe('$999');
  });
});

describe('parsearMonto', () => {
  it('extrae el entero de un texto con formato', () => {
    expect(parsearMonto('$1.234.567')).toBe(1234567);
    expect(parsearMonto('5000')).toBe(5000);
    expect(parsearMonto('')).toBeNull();
    expect(parsearMonto('abc')).toBeNull();
  });
});
```

- [ ] **Step 5: Verificar que falla**

Run: `npm test -- dinero`
Expected: FAIL — `Cannot find module '../dinero'`

- [ ] **Step 6: Implementar `src/utils/dinero.ts`**

```ts
// Montos SIEMPRE en pesos colombianos enteros (sin centavos).
export function formatearMoneda(monto: number): string {
  const s = Math.trunc(Math.abs(monto)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${monto < 0 ? '-' : ''}$${s}`;
}

export function parsearMonto(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '');
  if (!digitos) return null;
  return parseInt(digitos, 10);
}
```

- [ ] **Step 7: Escribir `src/types/models.ts` (fuente única de tipos, calcado del spec §4)**

```ts
export type Rol = 'superadmin' | 'admin' | 'supervisor' | 'trabajador';
export type TipoCobro = 'DIARIO' | 'SEMANAL' | 'CADA_DOS_DIAS';
export type EstadoCredito = 'ACTIVO' | 'PAGADO' | 'REFINANCIADO' | 'ANULADO';
export type TipoMovimiento =
  | 'INVERSION' | 'RETIRO' | 'INGRESO' | 'GASTO'
  | 'DESEMBOLSO' | 'ABONO' | 'REFINANCIACION' | 'ANULACION';
export type EstadoMovimiento = 'VIGENTE' | 'ANULADO';

export interface Usuario {
  uid: string;
  nombre: string;
  apellido: string;
  telefono: string;
  documento: string;
  rol: Rol;
  negocioId: string | null; // null solo para superadmin
  activo: boolean;
  creadoEn: number; // epoch ms
  creadoPor: string;
}

export interface PermisosRol {
  crearClientes: boolean;
  editarClientes: boolean;
  crearCreditos: boolean;
  refinanciarCreditos: boolean;
  registrarGastos: boolean;
  registrarIngresos: boolean;
  registrarInversiones: boolean;
  registrarRetiros: boolean;
  verSaldoCaja: boolean;
  verResumenDiario: boolean;
  anularMovimientos: boolean;
  hacerCuadre: boolean;
}

export interface Negocio {
  id: string;
  nombre: string;
  activo: boolean;
  activoHasta: number; // epoch ms — vencimiento de la suscripción
  zonaHoraria: string; // 'America/Bogota'
  permisos: { supervisor: PermisosRol; trabajador: PermisosRol };
  creadoEn: number;
  creadoPor: string;
}

export interface Ruta {
  id: string;
  nombre: string;
  trabajadorId: string;
  supervisorId: string;
  activa: boolean;
  saldoActual: number;
  creadoEn: number;
  creadoPor: string;
}

export interface Cliente {
  id: string;
  rutaId: string;
  nombre: string;
  apellido: string;
  documento: string;
  direccionCasa: string;
  direccionNegocio: string;
  telefono: string;
  telefono2: string | null;
  observacion: string;
  activo: boolean;
  creditosActivos: number;
  creadoEn: number;
  creadoPor: string;
}

export interface Credito {
  id: string;
  rutaId: string;
  clienteId: string;
  nombreCliente: string;
  montoPrestado: number;
  interesPct: number;
  totalAPagar: number;
  numCuotas: number;
  valorCuota: number;
  tipoCobro: TipoCobro;
  fechaInicio: string; // 'YYYY-MM-DD'
  fechaFinEstimada: string;
  observacion: string;
  estado: EstadoCredito;
  totalAbonado: number;
  saldoPendiente: number;
  refinanciaDeId: string | null;
  saldoTransferido: number | null;
  dineroAdicional: number | null;
  refinanciadoPorId: string | null;
  creadoEn: number;
  creadoPor: string;
}

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  rutaId: string;
  monto: number; // siempre positivo
  afectaCaja: boolean;
  fecha: number; // epoch ms
  fechaDia: string; // 'YYYY-MM-DD'
  descripcion: string;
  creditoId: string | null;
  clienteId: string | null;
  creditoNuevoId: string | null;
  registradoPor: string;
  estado: EstadoMovimiento;
  anulaMovimientoId: string | null;
  motivoAnulacion: string | null;
  creadoEn: number;
}

export interface ResumenDiario {
  rutaId: string;
  fechaDia: string;
  cobrado: number;
  gastado: number;
  ingresado: number;
  invertido: number;
  retirado: number;
  prestado: number;
  numAbonos: number;
  numGastos: number;
  numIngresos: number;
  numInversiones: number;
  numRetiros: number;
  numDesembolsos: number;
  saldoInicioDia: number;
  saldoFinDia: number;
}

export interface Cuadre {
  id: string;
  rutaId: string;
  fechaDia: string;
  cobrado: number;
  gastado: number;
  ingresado: number;
  invertido: number;
  retirado: number;
  prestado: number;
  saldoEsperado: number;
  efectivoContado: number;
  diferencia: number;
  observacion: string;
  cerradoPor: string;
  version: number;
  esVigente: boolean;
  creadoEn: number;
}

export interface PagoSuscripcion {
  id: string;
  monto: number;
  medio: 'TRANSFERENCIA';
  referencia: string;
  diasActivados: number;
  activoHastaAnterior: number;
  activoHastaNuevo: number;
  observacion: string;
  registradoPor: string;
  creadoEn: number;
}
```

- [ ] **Step 8: Verificar test y typecheck**

Run: `npm test -- dinero`
Expected: PASS (2 tests)

Run: `npm run typecheck`
Expected: sin errores

- [ ] **Step 9: Completar `.gitignore` y commit**

Añadir a `.gitignore` (si no están): `.env`, `google-services.json`, `play-service-account.json`, `functions/lib/`, `functions/node_modules/`.

```bash
git add -A
git commit -m "chore: scaffolding Expo + TypeScript + Jest, tipos del dominio y utilidad de dinero"
```

---

### Task 2: Utilidades puras de fechas y créditos

**Files:**
- Create: `src/utils/fecha.ts`, `src/utils/credito.ts`
- Test: `src/utils/__tests__/fecha.test.ts`, `src/utils/__tests__/credito.test.ts`

**Interfaces:**
- Consumes: `TipoCobro`, `Credito` de `src/types/models.ts`
- Produces:
  - `hoyISO(zonaHoraria?: string): string` — 'YYYY-MM-DD' en la zona dada (default 'America/Bogota')
  - `agregarDias(fechaISO: string, dias: number): string`
  - `intervaloDias(tipo: TipoCobro): number` — 1 | 2 | 7
  - `calcularCredito(montoPrestado: number, interesPct: number, numCuotas: number): { totalAPagar: number; valorCuota: number }`
  - `fechaFinEstimada(fechaInicio: string, tipo: TipoCobro, numCuotas: number): string`
  - `cuotasEsperadas(fechaInicio: string, tipo: TipoCobro, numCuotas: number, hoy: string): number`
  - `calcularAtraso(c: Pick<Credito, 'fechaInicio' | 'tipoCobro' | 'numCuotas' | 'valorCuota' | 'totalAPagar' | 'totalAbonado'>, hoy: string): { montoAtrasado: number; cuotasAtrasadas: number }`
  - `esVencido(c: Pick<Credito, 'fechaFinEstimada' | 'saldoPendiente' | 'estado'>, hoy: string): boolean`

- [ ] **Step 1: Test que falla — `src/utils/__tests__/fecha.test.ts`**

```ts
import { agregarDias, hoyISO } from '../fecha';

it('agregarDias suma días calendario sobre ISO', () => {
  expect(agregarDias('2026-07-01', 1)).toBe('2026-07-02');
  expect(agregarDias('2026-07-31', 1)).toBe('2026-08-01');
  expect(agregarDias('2026-12-31', 1)).toBe('2027-01-01');
  expect(agregarDias('2026-07-10', 0)).toBe('2026-07-10');
});

it('hoyISO devuelve YYYY-MM-DD', () => {
  expect(hoyISO('America/Bogota')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
```

- [ ] **Step 2: Test que falla — `src/utils/__tests__/credito.test.ts`**

```ts
import {
  calcularCredito, cuotasEsperadas, calcularAtraso, esVencido, fechaFinEstimada,
} from '../credito';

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
```

- [ ] **Step 3: Verificar que fallan**

Run: `npm test -- utils`
Expected: FAIL — `Cannot find module '../fecha'` y `'../credito'`

- [ ] **Step 4: Implementar `src/utils/fecha.ts`**

```ts
export function hoyISO(zonaHoraria: string = 'America/Bogota'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zonaHoraria }).format(new Date());
}

export function agregarDias(fechaISO: string, dias: number): string {
  const [a, m, d] = fechaISO.split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d + dias));
  return fecha.toISOString().slice(0, 10);
}

export function diasEntre(desdeISO: string, hastaISO: string): number {
  const [a1, m1, d1] = desdeISO.split('-').map(Number);
  const [a2, m2, d2] = hastaISO.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}
```

- [ ] **Step 5: Implementar `src/utils/credito.ts`**

```ts
import type { Credito, TipoCobro } from '../types/models';
import { agregarDias, diasEntre } from './fecha';

export function intervaloDias(tipo: TipoCobro): number {
  return tipo === 'DIARIO' ? 1 : tipo === 'CADA_DOS_DIAS' ? 2 : 7;
}

export function calcularCredito(montoPrestado: number, interesPct: number, numCuotas: number) {
  const totalAPagar = Math.round(montoPrestado * (1 + interesPct / 100));
  const valorCuota = Math.ceil(totalAPagar / numCuotas);
  return { totalAPagar, valorCuota };
}

export function fechaFinEstimada(fechaInicio: string, tipo: TipoCobro, numCuotas: number): string {
  return agregarDias(fechaInicio, (numCuotas - 1) * intervaloDias(tipo));
}

export function cuotasEsperadas(
  fechaInicio: string, tipo: TipoCobro, numCuotas: number, hoy: string,
): number {
  const dias = diasEntre(fechaInicio, hoy);
  if (dias < 0) return 0;
  return Math.min(numCuotas, Math.floor(dias / intervaloDias(tipo)) + 1);
}

export function calcularAtraso(
  c: Pick<Credito, 'fechaInicio' | 'tipoCobro' | 'numCuotas' | 'valorCuota' | 'totalAPagar' | 'totalAbonado'>,
  hoy: string,
): { montoAtrasado: number; cuotasAtrasadas: number } {
  const esperadas = cuotasEsperadas(c.fechaInicio, c.tipoCobro, c.numCuotas, hoy);
  const montoEsperado = Math.min(c.totalAPagar, esperadas * c.valorCuota);
  const montoAtrasado = Math.max(0, montoEsperado - c.totalAbonado);
  return { montoAtrasado, cuotasAtrasadas: Math.ceil(montoAtrasado / c.valorCuota) };
}

export function esVencido(
  c: Pick<Credito, 'fechaFinEstimada' | 'saldoPendiente' | 'estado'>,
  hoy: string,
): boolean {
  return c.estado === 'ACTIVO' && c.saldoPendiente > 0 && hoy > c.fechaFinEstimada;
}
```

- [ ] **Step 6: Verificar que pasan + typecheck**

Run: `npm test -- utils`
Expected: PASS (todos)

Run: `npm run typecheck`
Expected: sin errores

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(dominio): utilidades puras de fechas y cálculo de créditos con TDD"
```

---

### Task 3: Firebase — inicialización, emuladores y jest.setup completo

**Files:**
- Create: `src/lib/firebase.ts`, `firebase.json`, `.firebaserc`, `.env.example`, `firestore.indexes.json`
- Modify: `jest.setup.ts`
- Test: `src/__tests__/firebase.emulator.test.ts`

**Interfaces:**
- Produces: `app: FirebaseApp`, `auth: Auth`, `db: Firestore`, `functions: Functions`, `conectarEmuladores(): void` desde `src/lib/firebase.ts`

- [ ] **Step 1: `firebase.json`, `.firebaserc`, `.env.example`, `firestore.indexes.json`**

`firebase.json`:

```json
{
  "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
  "functions": { "source": "functions", "runtime": "nodejs20" },
  "emulators": {
    "auth": { "port": 9099 },
    "firestore": { "port": 8080 },
    "functions": { "port": 5001 },
    "ui": { "enabled": true }
  }
}
```

`.firebaserc`:

```json
{ "projects": { "default": "demo-hugocobro" } }
```

`.env.example`:

```
EXPO_PUBLIC_FB_API_KEY=
EXPO_PUBLIC_FB_AUTH_DOMAIN=
EXPO_PUBLIC_FB_PROJECT_ID=
EXPO_PUBLIC_FB_STORAGE_BUCKET=
EXPO_PUBLIC_FB_SENDER_ID=
EXPO_PUBLIC_FB_APP_ID=
EXPO_PUBLIC_USAR_EMULADORES=false
```

`firestore.indexes.json` (índices del spec §10):

```json
{
  "indexes": [
    { "collectionGroup": "movimientos", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "fechaDia", "order": "ASCENDING" }, { "fieldPath": "fecha", "order": "DESCENDING" } ] },
    { "collectionGroup": "movimientos", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "creditoId", "order": "ASCENDING" }, { "fieldPath": "fecha", "order": "DESCENDING" } ] },
    { "collectionGroup": "creditos", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "estado", "order": "ASCENDING" }, { "fieldPath": "creadoEn", "order": "DESCENDING" } ] },
    { "collectionGroup": "creditos", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "creadoEn", "order": "DESCENDING" } ] },
    { "collectionGroup": "creditos", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "clienteId", "order": "ASCENDING" }, { "fieldPath": "estado", "order": "ASCENDING" } ] },
    { "collectionGroup": "clientes", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "activo", "order": "ASCENDING" }, { "fieldPath": "nombre", "order": "ASCENDING" } ] },
    { "collectionGroup": "clientes", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "creditosActivos", "order": "ASCENDING" } ] },
    { "collectionGroup": "clientes", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "nombre", "order": "ASCENDING" } ] },
    { "collectionGroup": "cuadres", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "fechaDia", "order": "DESCENDING" }, { "fieldPath": "version", "order": "DESCENDING" } ] }
  ],
  "fieldOverrides": []
}
```

- [ ] **Step 2: Implementar `src/lib/firebase.ts`**

```ts
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator, getReactNativePersistence, initializeAuth, type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';

// firebase@12 no expone getReactNativePersistence en los tipos públicos (existe en runtime)
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: unknown): import('firebase/auth').Persistence;
}

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FB_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FB_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FB_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FB_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FB_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FB_APP_ID,
};

export const app: FirebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);
export const auth: Auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});
export const db: Firestore = initializeFirestore(app, { experimentalForceLongPolling: true });
export const functions: Functions = getFunctions(app);

let emuladoresConectados = false;
export function conectarEmuladores(): void {
  if (emuladoresConectados) return;
  emuladoresConectados = true;
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

if (process.env.EXPO_PUBLIC_USAR_EMULADORES === 'true') conectarEmuladores();
```

- [ ] **Step 3: Completar `jest.setup.ts` (polyfills del patrón HugoBox: fetch real + XHR)**

```ts
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

process.env.EXPO_PUBLIC_FB_API_KEY ??= 'demo-key';
process.env.EXPO_PUBLIC_FB_AUTH_DOMAIN ??= 'demo-hugocobro.firebaseapp.com';
process.env.EXPO_PUBLIC_FB_PROJECT_ID ??= 'demo-hugocobro';
process.env.EXPO_PUBLIC_FB_STORAGE_BUCKET ??= 'demo-hugocobro.appspot.com';
process.env.EXPO_PUBLIC_FB_SENDER_ID ??= '000000000000';
process.env.EXPO_PUBLIC_FB_APP_ID ??= '1:000000000000:web:demo';

// El polyfill "Winter" de Expo rompe fetch bajo Jest → restaurar los de undici
// (necesario para que Auth hable con el emulador) y XHR de jsdom (Firestore long-polling).
const { fetch, Headers, Request, Response, FormData } = require('undici');
Object.assign(globalThis, { fetch, Headers, Request, Response, FormData });
const { JSDOM } = require('jsdom');
const jsdom = new JSDOM('', { url: 'http://localhost' });
(globalThis as any).XMLHttpRequest = jsdom.window.XMLHttpRequest;
```

- [ ] **Step 4: Test de integración — `src/__tests__/firebase.emulator.test.ts`**

```ts
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, conectarEmuladores, db } from '../lib/firebase';

beforeAll(() => conectarEmuladores());

it('auth emulador: crea usuario y hace login', async () => {
  const email = `smoke-${Date.now()}@test.com`;
  await createUserWithEmailAndPassword(auth, email, 'clave12345');
  const cred = await signInWithEmailAndPassword(auth, email, 'clave12345');
  expect(cred.user.email).toBe(email);
});

it('firestore emulador: escribe y lee un doc', async () => {
  // sin reglas desplegadas aún, el emulador permite todo en este test de humo
  const ref = doc(db, 'smoke/uno');
  await setDoc(ref, { ok: true });
  expect((await getDoc(ref)).data()).toEqual({ ok: true });
});
```

Crear también un `firestore.rules` provisional totalmente abierto (la Task 4 lo reemplaza) para que el emulador arranque:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} { allow read, write: if true; }
  }
}
```

- [ ] **Step 5: Verificar**

Run: `npm test`
Expected: PASS — y NO corre el test `.emulator.` (queda ignorado sin emulador)

Run: `npm run test:emulator -- firebase.emulator`
Expected: PASS (2 tests contra emuladores)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(firebase): inicialización, emuladores, índices y setup de jest para integración"
```

---

### Task 4: Reglas de seguridad multi-tenant + tests

**Files:**
- Modify: `firestore.rules` (reemplazo completo del provisional)
- Test: `src/__tests__/rules.emulator.test.ts`

**Interfaces:**
- Consumes: estructura de colecciones del spec §4; claims `{ rol, negocioId }`
- Produces: reglas desplegables; los tests de las Tasks 8-10 dependen de que estas reglas permitan las operaciones legítimas

- [ ] **Step 1: Escribir los tests que fallan — `src/__tests__/rules.emulator.test.ts`**

```ts
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
const NEG = 'negocios/n1';
const EN_UN_ANO = Date.now() + 365 * 86400000;

const PERMISOS_BASE = {
  crearClientes: true, editarClientes: true, crearCreditos: false, refinanciarCreditos: false,
  registrarGastos: false, registrarIngresos: true, registrarInversiones: false,
  registrarRetiros: false, verSaldoCaja: false, verResumenDiario: true,
  anularMovimientos: false, hacerCuadre: false,
};

function mov(extra: Record<string, unknown> = {}) {
  return {
    tipo: 'ABONO', rutaId: 'r1', monto: 5000, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: '2026-07-23', descripcion: '',
    creditoId: 'c1', clienteId: 'cl1', creditoNuevoId: null,
    registradoPor: 'trab1', estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: serverTimestamp(), ...extra,
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, NEG), {
      nombre: 'Negocio 1', activo: true, activoHasta: new Date(EN_UN_ANO),
      zonaHoraria: 'America/Bogota',
      permisos: { supervisor: { ...PERMISOS_BASE, registrarGastos: true, hacerCuadre: true }, trabajador: PERMISOS_BASE },
      creadoEn: 1, creadoPor: 'sa',
    });
    await setDoc(doc(fs, `${NEG}/rutas/r1`), {
      nombre: 'Ruta 1', trabajadorId: 'trab1', supervisorId: 'sup1',
      activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/clientes/cl1`), {
      rutaId: 'r1', nombre: 'Ana', apellido: 'Diaz', documento: '1', direccionCasa: '',
      direccionNegocio: '', telefono: '', telefono2: null, observacion: '',
      activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/movimientos/m1`), mov());
  });
});

const trab = () => env.authenticatedContext('trab1', { rol: 'trabajador', negocioId: 'n1' }).firestore();
const ajeno = () => env.authenticatedContext('x9', { rol: 'trabajador', negocioId: 'n2' }).firestore();
const admin1 = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore();

it('trabajador de la ruta crea un ABONO', async () => {
  await assertSucceeds(setDoc(doc(trab(), `${NEG}/movimientos/m2`), mov({ registradoPor: 'trab1' })));
});

it('trabajador sin permiso no crea GASTO; supervisor con permiso sí', async () => {
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m3`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null })));
  const sup = env.authenticatedContext('sup1', { rol: 'supervisor', negocioId: 'n1' }).firestore();
  await assertSucceeds(setDoc(doc(sup, `${NEG}/movimientos/m4`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null, registradoPor: 'sup1' })));
});

it('NADIE borra ni edita movimientos (ni el admin)', async () => {
  await assertFails(deleteDoc(doc(admin1(), `${NEG}/movimientos/m1`)));
  await assertFails(updateDoc(doc(admin1(), `${NEG}/movimientos/m1`), { monto: 1 }));
  await assertFails(deleteDoc(doc(trab(), `${NEG}/movimientos/m1`)));
});

it('usuario de otro negocio no lee nada de n1', async () => {
  await assertFails(getDoc(doc(ajeno(), `${NEG}/clientes/cl1`)));
  await assertFails(getDoc(doc(ajeno(), NEG)));
});

it('trabajador que no pertenece a la ruta no crea ABONO en ella', async () => {
  const otro = env.authenticatedContext('otro', { rol: 'trabajador', negocioId: 'n1' }).firestore();
  await assertFails(setDoc(doc(otro, `${NEG}/movimientos/m5`), mov({ registradoPor: 'otro' })));
});

it('negocio con suscripción vencida bloquea lectura (pero permite leer el negocio para mostrar aviso)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    updateDoc(doc(ctx.firestore(), NEG), { activoHasta: new Date(Date.now() - 1000) }));
  await assertFails(getDoc(doc(trab(), `${NEG}/clientes/cl1`)));
  await assertSucceeds(getDoc(doc(trab(), NEG)));
});

it('superadmin lee todo', async () => {
  const sa = env.authenticatedContext('sa', { rol: 'superadmin', negocioId: null }).firestore();
  await assertSucceeds(getDoc(doc(sa, `${NEG}/clientes/cl1`)));
});
```

- [ ] **Step 2: Verificar que fallan con las reglas provisionales**

Run: `npm run test:emulator -- rules.emulator`
Expected: FAIL (las reglas abiertas permiten delete/lecturas ajenas → los `assertFails` fallan)

- [ ] **Step 3: Escribir `firestore.rules` definitivo (reemplazo completo)**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function autenticado() { return request.auth != null; }
    function claims() { return request.auth.token; }
    function esSuperadmin() { return autenticado() && claims().rol == 'superadmin'; }
    function esMiembro(negocioId) { return autenticado() && claims().negocioId == negocioId; }
    function negocio(negocioId) {
      return get(/databases/$(database)/documents/negocios/$(negocioId)).data;
    }
    function vigente(negocioId) {
      let n = negocio(negocioId);
      return n.activo == true && request.time < n.activoHasta;
    }
    function acceso(negocioId) {
      return esSuperadmin() || (esMiembro(negocioId) && vigente(negocioId));
    }
    function esAdmin(negocioId) { return esMiembro(negocioId) && claims().rol == 'admin'; }
    function permiso(negocioId, p) {
      return esSuperadmin() || esAdmin(negocioId)
        || (esMiembro(negocioId) && negocio(negocioId).permisos[claims().rol][p] == true);
    }
    function ruta(negocioId, rutaId) {
      return get(/databases/$(database)/documents/negocios/$(negocioId)/rutas/$(rutaId)).data;
    }
    function enRuta(negocioId, rutaId) {
      let r = ruta(negocioId, rutaId);
      return r.trabajadorId == request.auth.uid || r.supervisorId == request.auth.uid;
    }
    function opera(negocioId, rutaId) {
      return esSuperadmin() || esAdmin(negocioId)
        || (acceso(negocioId) && enRuta(negocioId, rutaId));
    }
    function permisoMovimiento(negocioId, tipo) {
      return tipo == 'ABONO'
        || (tipo == 'GASTO' && permiso(negocioId, 'registrarGastos'))
        || (tipo == 'INGRESO' && permiso(negocioId, 'registrarIngresos'))
        || (tipo == 'INVERSION' && permiso(negocioId, 'registrarInversiones'))
        || (tipo == 'RETIRO' && permiso(negocioId, 'registrarRetiros'))
        || (tipo == 'DESEMBOLSO' && permiso(negocioId, 'crearCreditos'));
    }

    match /usuarios/{uid} {
      allow read: if esSuperadmin() || request.auth.uid == uid
        || (autenticado() && claims().rol == 'admin' && resource.data.negocioId == claims().negocioId);
      allow write: if false; // solo Cloud Functions (Admin SDK)
    }

    match /negocios/{negocioId} {
      // lectura del doc del negocio SIN exigir vigencia: la app necesita mostrar "suspendido"
      allow read: if esSuperadmin() || esMiembro(negocioId);
      allow update: if esAdmin(negocioId) && vigente(negocioId)
        && request.resource.data.diff(resource.data).affectedKeys()
           .hasOnly(['nombre', 'zonaHoraria', 'permisos']);
      allow create, delete: if false; // solo superadmin vía script/CF

      match /rutas/{rutaId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId)
              && (resource.data.trabajadorId == request.auth.uid
                  || resource.data.supervisorId == request.auth.uid));
        allow create, update: if esSuperadmin() || (esAdmin(negocioId) && vigente(negocioId));
        allow delete: if false;
      }

      match /clientes/{clienteId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId) && enRuta(negocioId, resource.data.rutaId));
        allow create: if permiso(negocioId, 'crearClientes')
          && opera(negocioId, request.resource.data.rutaId);
        allow update: if opera(negocioId, resource.data.rutaId)
          && (permiso(negocioId, 'editarClientes')
              || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['creditosActivos']));
        allow delete: if false;
      }

      match /creditos/{creditoId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId) && enRuta(negocioId, resource.data.rutaId));
        allow create: if permiso(negocioId, 'crearCreditos')
          && opera(negocioId, request.resource.data.rutaId)
          && request.resource.data.estado == 'ACTIVO'
          && request.resource.data.montoPrestado > 0
          && request.resource.data.totalAbonado == 0
          && request.resource.data.saldoPendiente == request.resource.data.totalAPagar;
        // abonos desde el cliente: solo tocan agregados y estado
        allow update: if opera(negocioId, resource.data.rutaId)
          && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['totalAbonado', 'saldoPendiente', 'estado', 'observacion']);
        allow delete: if false;
      }

      match /movimientos/{movId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId) && enRuta(negocioId, resource.data.rutaId));
        allow create: if opera(negocioId, request.resource.data.rutaId)
          && permisoMovimiento(negocioId, request.resource.data.tipo)
          && request.resource.data.monto is int && request.resource.data.monto > 0
          && request.resource.data.estado == 'VIGENTE'
          && request.resource.data.afectaCaja == true
          && request.resource.data.registradoPor == request.auth.uid
          && request.resource.data.tipo in ['INVERSION', 'RETIRO', 'INGRESO', 'GASTO', 'DESEMBOLSO', 'ABONO'];
        allow update, delete: if false; // inmutables; ANULACION solo vía Cloud Function
      }

      match /resumenesDiarios/{resumenId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId) && enRuta(negocioId, resource.data.rutaId)
              && permiso(negocioId, 'verResumenDiario'));
        allow create, update: if opera(negocioId, request.resource.data.rutaId);
        allow delete: if false;
      }

      match /cuadres/{cuadreId} {
        allow read: if esSuperadmin() || esAdmin(negocioId)
          || (acceso(negocioId) && enRuta(negocioId, resource.data.rutaId));
        allow write: if false; // solo Cloud Function cerrarCuadre
      }

      match /pagosSuscripcion/{pagoId} {
        allow read: if esSuperadmin() || esAdmin(negocioId);
        allow write: if false; // solo Cloud Function activarNegocio
      }
    }
  }
}
```

- [ ] **Step 4: Verificar que pasan**

Run: `npm run test:emulator -- rules.emulator`
Expected: PASS (7 tests)

Run: `npm run test:emulator -- firebase.emulator`
Expected: el test de humo de firestore ahora FALLA en `smoke/uno` (las reglas ya no son abiertas) — actualizar ese test: eliminar el segundo `it` (el smoke de Firestore queda cubierto por rules.emulator) y dejar solo el de auth.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(rules): reglas multi-tenant con suscripción, matriz de permisos e inmutabilidad de movimientos"
```

---

### Task 5: Workspace de Cloud Functions + lógica pura de negocio

**Files:**
- Create: `functions/package.json`, `functions/tsconfig.json`, `functions/jest.config.js`, `functions/src/logic/calculos.ts`, `functions/src/logic/anulacion.ts`, `functions/src/tipos.ts`
- Test: `functions/src/__tests__/calculos.test.ts`, `functions/src/__tests__/anulacion.test.ts`

**Interfaces:**
- Produces:
  - `calcularRefinanciacion(saldoPendiente: number, d: DatosRefinanciacion): CalculoRefinanciacion` con `DatosRefinanciacion = { interesPct: number; numCuotas: number; tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number }` y `CalculoRefinanciacion = { montoPrestado: number; totalAPagar: number; valorCuota: number; fechaFinEstimada: string }`
  - `efectosAnulacion(m: { tipo: string; monto: number }): EfectosAnulacion` con `EfectosAnulacion = { deltaSaldo: number; campoResumen: string; contadorResumen: string; credito: null | { deltaAbonado: number } }`
  - `TIPOS_ANULABLES: string[]` = `['ABONO','GASTO','INGRESO','INVERSION','RETIRO']`

- [ ] **Step 1: Crear el workspace**

`functions/package.json`:

```json
{
  "name": "hugocobro-functions",
  "private": true,
  "engines": { "node": "20" },
  "main": "lib/index.js",
  "scripts": {
    "build": "tsc",
    "test": "jest",
    "deploy": "firebase deploy --only functions"
  },
  "dependencies": {
    "firebase-admin": "^13.0.0",
    "firebase-functions": "^6.1.0"
  },
  "devDependencies": {
    "@types/jest": "^29.5.14",
    "jest": "^29.7.0",
    "ts-jest": "^29.2.0",
    "typescript": "~5.7.0"
  }
}
```

`functions/tsconfig.json`:

```json
{
  "compilerOptions": {
    "module": "commonjs", "target": "es2022", "strict": true,
    "esModuleInterop": true, "outDir": "lib", "sourceMap": true, "skipLibCheck": true
  },
  "include": ["src"]
}
```

`functions/jest.config.js`:

```js
const enEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testPathIgnorePatterns: enEmulador ? ['/node_modules/', '/lib/'] : ['/node_modules/', '/lib/', '\\.emulator\\.test\\.'],
};
```

```bash
cd functions && npm install && cd ..
```

- [ ] **Step 2: `functions/src/tipos.ts` — copia de los tipos que las functions necesitan**

```ts
export type TipoCobro = 'DIARIO' | 'SEMANAL' | 'CADA_DOS_DIAS';
export type Rol = 'superadmin' | 'admin' | 'supervisor' | 'trabajador';

export interface Caller { uid: string; rol: Rol; negocioId: string | null; }
```

- [ ] **Step 3: Tests que fallan — `functions/src/__tests__/calculos.test.ts` (MISMOS casos numéricos que src/utils/credito.test.ts, Global Constraint de sincronía)**

```ts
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
```

`functions/src/__tests__/anulacion.test.ts`:

```ts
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
```

- [ ] **Step 4: Verificar que fallan**

Run: `npm --prefix functions test`
Expected: FAIL — módulos no existen

- [ ] **Step 5: Implementar `functions/src/logic/calculos.ts`**

```ts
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
```

- [ ] **Step 6: Implementar `functions/src/logic/anulacion.ts`**

```ts
export const TIPOS_ANULABLES = ['ABONO', 'GASTO', 'INGRESO', 'INVERSION', 'RETIRO'];

export interface EfectosAnulacion {
  deltaSaldo: number;
  campoResumen: string;
  contadorResumen: string;
  credito: null | { deltaAbonado: number };
}

const MAPA: Record<string, { direccion: 1 | -1; campo: string; contador: string }> = {
  ABONO: { direccion: 1, campo: 'cobrado', contador: 'numAbonos' },
  INGRESO: { direccion: 1, campo: 'ingresado', contador: 'numIngresos' },
  INVERSION: { direccion: 1, campo: 'invertido', contador: 'numInversiones' },
  GASTO: { direccion: -1, campo: 'gastado', contador: 'numGastos' },
  RETIRO: { direccion: -1, campo: 'retirado', contador: 'numRetiros' },
};

export function efectosAnulacion(m: { tipo: string; monto: number }): EfectosAnulacion {
  const def = MAPA[m.tipo];
  if (!def || !TIPOS_ANULABLES.includes(m.tipo)) {
    throw new Error(`El tipo ${m.tipo} no se puede anular con anularMovimiento`);
  }
  return {
    deltaSaldo: -def.direccion * m.monto, // revierte el efecto original en caja
    campoResumen: def.campo,
    contadorResumen: def.contador,
    credito: m.tipo === 'ABONO' ? { deltaAbonado: -m.monto } : null,
  };
}
```

- [ ] **Step 7: Verificar que pasan**

Run: `npm --prefix functions test`
Expected: PASS (6 tests)

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(functions): workspace de Cloud Functions y lógica pura de refinanciación y anulación"
```

---

### Task 6: Cloud Functions `crearUsuario` + `activarNegocio` + script de superadmin

**Files:**
- Create: `functions/src/handlers/usuarios.ts`, `functions/src/handlers/suscripcion.ts`, `functions/src/index.ts`, `scripts/superadmin.mjs`
- Test: `functions/src/__tests__/usuarios.emulator.test.ts`, `functions/src/__tests__/suscripcion.emulator.test.ts`

**Interfaces:**
- Consumes: `Caller` de `functions/src/tipos.ts`
- Produces:
  - `crearUsuarioImpl(deps: { db: Firestore; auth: Auth }, data: CrearUsuarioInput, caller: Caller): Promise<{ uid: string }>` con `CrearUsuarioInput = { email; contrasena; nombre; apellido; telefono; documento; rol: 'admin'|'supervisor'|'trabajador'; negocioId: string }`
  - `activarNegocioImpl(deps: { db: Firestore }, data: { negocioId: string; monto: number; dias?: number; referencia?: string; observacion?: string }, caller: Caller): Promise<{ activoHastaNuevo: number }>`
  - Callables exportadas en `index.ts`: `crearUsuario`, `activarNegocio` (y en Task 7: `anularMovimiento`, `refinanciarCredito`, `cerrarCuadre`)
- **Nota de tipos:** `negocios.activoHasta` se guarda como **Timestamp** de Firestore (las reglas comparan `request.time < activoHasta`). El cliente lo convierte a epoch ms con `.toMillis()` al leer.

- [ ] **Step 1: Tests que fallan — `functions/src/__tests__/usuarios.emulator.test.ts`**

Los tests corren bajo `emulators:exec` (el Admin SDK detecta `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` automáticamente).

```ts
import * as admin from 'firebase-admin';
import { crearUsuarioImpl } from '../handlers/usuarios';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const deps = { db: app.firestore(), auth: app.auth() };
const SA = { uid: 'sa1', rol: 'superadmin' as const, negocioId: null };
const ADMIN = { uid: 'adm1', rol: 'admin' as const, negocioId: 'n1' };

function datos(rol: 'admin' | 'supervisor' | 'trabajador', negocioId: string) {
  return {
    email: `${rol}-${Date.now()}@test.com`, contrasena: 'clave12345',
    nombre: 'Test', apellido: 'User', telefono: '300', documento: '123',
    rol, negocioId,
  };
}

it('superadmin crea un admin con claims y doc', async () => {
  const { uid } = await crearUsuarioImpl(deps, datos('admin', 'n1'), SA);
  const user = await deps.auth.getUser(uid);
  expect(user.customClaims).toEqual({ rol: 'admin', negocioId: 'n1' });
  const doc = await deps.db.doc(`usuarios/${uid}`).get();
  expect(doc.data()).toMatchObject({ rol: 'admin', negocioId: 'n1', activo: true });
});

it('admin crea trabajador SOLO en su negocio', async () => {
  const { uid } = await crearUsuarioImpl(deps, datos('trabajador', 'n1'), ADMIN);
  expect((await deps.auth.getUser(uid)).customClaims).toEqual({ rol: 'trabajador', negocioId: 'n1' });
  await expect(crearUsuarioImpl(deps, datos('trabajador', 'n2'), ADMIN)).rejects.toThrow();
  await expect(crearUsuarioImpl(deps, datos('admin', 'n1'), ADMIN)).rejects.toThrow();
});

it('trabajador no puede crear usuarios', async () => {
  await expect(crearUsuarioImpl(deps, datos('trabajador', 'n1'),
    { uid: 't1', rol: 'trabajador', negocioId: 'n1' })).rejects.toThrow();
});
```

`functions/src/__tests__/suscripcion.emulator.test.ts`:

```ts
import * as admin from 'firebase-admin';
import { activarNegocioImpl } from '../handlers/suscripcion';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const SA = { uid: 'sa1', rol: 'superadmin' as const, negocioId: null };
const DIA = 86400000;

it('negocio vencido: los 30 días cuentan desde hoy', async () => {
  await db.doc('negocios/nv').set({ nombre: 'V', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() - 10 * DIA) });
  const { activoHastaNuevo } = await activarNegocioImpl({ db }, { negocioId: 'nv', monto: 50000 }, SA);
  expect(activoHastaNuevo).toBeGreaterThan(Date.now() + 29 * DIA);
  expect(activoHastaNuevo).toBeLessThan(Date.now() + 31 * DIA);
  const pagos = await db.collection('negocios/nv/pagosSuscripcion').get();
  expect(pagos.size).toBe(1);
  expect(pagos.docs[0].data()).toMatchObject({ monto: 50000, diasActivados: 30, medio: 'TRANSFERENCIA' });
});

it('negocio vigente: los días se SUMAN al vencimiento actual', async () => {
  const hasta = Date.now() + 5 * DIA;
  await db.doc('negocios/ng').set({ nombre: 'G', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(hasta) });
  const { activoHastaNuevo } = await activarNegocioImpl({ db }, { negocioId: 'ng', monto: 50000 }, SA);
  expect(activoHastaNuevo).toBe(hasta + 30 * DIA);
});

it('solo superadmin', async () => {
  await expect(activarNegocioImpl({ db }, { negocioId: 'ng', monto: 1 },
    { uid: 'a', rol: 'admin', negocioId: 'ng' })).rejects.toThrow();
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npm run test:functions:emulator`
Expected: FAIL — handlers no existen

- [ ] **Step 3: Implementar `functions/src/handlers/usuarios.ts`**

```ts
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';

export interface CrearUsuarioInput {
  email: string; contrasena: string; nombre: string; apellido: string;
  telefono: string; documento: string;
  rol: 'admin' | 'supervisor' | 'trabajador'; negocioId: string;
}

export async function crearUsuarioImpl(
  deps: { db: Firestore; auth: Auth }, data: CrearUsuarioInput, caller: Caller,
): Promise<{ uid: string }> {
  if (caller.rol === 'superadmin') {
    if (data.rol !== 'admin') throw new Error('El superadmin solo crea admins de negocio');
  } else if (caller.rol === 'admin') {
    if (data.rol !== 'supervisor' && data.rol !== 'trabajador') {
      throw new Error('El admin solo crea supervisores y trabajadores');
    }
    if (data.negocioId !== caller.negocioId) throw new Error('Solo puedes crear usuarios de tu negocio');
  } else {
    throw new Error('No autorizado');
  }
  if (!data.email || data.contrasena.length < 8) throw new Error('Email o contraseña inválidos (mínimo 8)');

  const user = await deps.auth.createUser({ email: data.email, password: data.contrasena });
  await deps.auth.setCustomUserClaims(user.uid, { rol: data.rol, negocioId: data.negocioId });
  await deps.db.doc(`usuarios/${user.uid}`).set({
    nombre: data.nombre, apellido: data.apellido, telefono: data.telefono,
    documento: data.documento, rol: data.rol, negocioId: data.negocioId,
    activo: true, creadoEn: Date.now(), creadoPor: caller.uid,
  });
  return { uid: user.uid };
}
```

- [ ] **Step 4: Implementar `functions/src/handlers/suscripcion.ts`**

```ts
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';

const DIA = 86400000;

export async function activarNegocioImpl(
  deps: { db: Firestore },
  data: { negocioId: string; monto: number; dias?: number; referencia?: string; observacion?: string },
  caller: Caller,
): Promise<{ activoHastaNuevo: number }> {
  if (caller.rol !== 'superadmin') throw new Error('Solo el superadmin activa negocios');
  if (!Number.isInteger(data.monto) || data.monto <= 0) throw new Error('Monto inválido');
  const dias = data.dias ?? 30;
  const negocioRef = deps.db.doc(`negocios/${data.negocioId}`);
  const pagoRef = negocioRef.collection('pagosSuscripcion').doc();

  return deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(negocioRef);
    if (!snap.exists) throw new Error('El negocio no existe');
    const anterior: number = snap.data()!.activoHasta?.toMillis?.() ?? 0;
    const base = Math.max(Date.now(), anterior);
    const nuevo = base + dias * DIA;
    tx.update(negocioRef, { activoHasta: Timestamp.fromMillis(nuevo) });
    tx.set(pagoRef, {
      monto: data.monto, medio: 'TRANSFERENCIA', referencia: data.referencia ?? '',
      diasActivados: dias, activoHastaAnterior: anterior, activoHastaNuevo: nuevo,
      observacion: data.observacion ?? '', registradoPor: caller.uid, creadoEn: Date.now(),
    });
    return { activoHastaNuevo: nuevo };
  });
}
```

- [ ] **Step 5: Crear `functions/src/index.ts` (wrappers onCall; los de la Task 7 se agregan después)**

```ts
import * as admin from 'firebase-admin';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import type { Caller } from './tipos';
import { crearUsuarioImpl } from './handlers/usuarios';
import { activarNegocioImpl } from './handlers/suscripcion';

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();

function caller(req: CallableRequest): Caller {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Inicia sesión');
  return {
    uid: req.auth.uid,
    rol: (req.auth.token.rol as Caller['rol']) ?? 'trabajador',
    negocioId: (req.auth.token.negocioId as string | undefined) ?? null,
  };
}

async function ejecutar<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof HttpsError) throw e;
    throw new HttpsError('failed-precondition', (e as Error).message);
  }
}

export const crearUsuario = onCall((req) =>
  ejecutar(() => crearUsuarioImpl({ db, auth }, req.data, caller(req))));
export const activarNegocio = onCall((req) =>
  ejecutar(() => activarNegocioImpl({ db }, req.data, caller(req))));
```

- [ ] **Step 6: Verificar que pasan**

Run: `npm --prefix functions run build`
Expected: compila sin errores

Run: `npm run test:functions:emulator`
Expected: PASS (6 tests)

- [ ] **Step 7: Crear `scripts/superadmin.mjs` (operación por fuera de la app)**

```js
// Uso (producción):  GOOGLE_APPLICATION_CREDENTIALS=clave.json node scripts/superadmin.mjs <cmd> ...
// Uso (emulador):    FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
//                    GCLOUD_PROJECT=demo-hugocobro node scripts/superadmin.mjs <cmd> ...
// Comandos:
//   crear-superadmin <email> <clave>
//   crear-negocio <nombre> [zonaHoraria]
//   crear-admin <negocioId> <email> <clave> <nombre> <apellido>
//   activar <negocioId> <monto> [dias] [referencia]
import admin from 'firebase-admin';

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const db = admin.firestore();
const auth = admin.auth();
const DIA = 86400000;

const PERMISOS_DEFECTO = {
  supervisor: { crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: true,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: true },
  trabajador: { crearClientes: true, editarClientes: false, crearCreditos: false, refinanciarCreditos: false,
    registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
    verSaldoCaja: false, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false },
};

const [cmd, ...args] = process.argv.slice(2);

async function main() {
  if (cmd === 'crear-superadmin') {
    const [email, clave] = args;
    const u = await auth.createUser({ email, password: clave });
    await auth.setCustomUserClaims(u.uid, { rol: 'superadmin', negocioId: null });
    await db.doc(`usuarios/${u.uid}`).set({ nombre: 'Super', apellido: 'Admin', telefono: '',
      documento: '', rol: 'superadmin', negocioId: null, activo: true, creadoEn: Date.now(), creadoPor: 'bootstrap' });
    console.log('superadmin creado:', u.uid);
  } else if (cmd === 'crear-negocio') {
    const [nombre, zona] = args;
    const ref = await db.collection('negocios').add({
      nombre, activo: true, activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * DIA),
      zonaHoraria: zona ?? 'America/Bogota', permisos: PERMISOS_DEFECTO,
      creadoEn: Date.now(), creadoPor: 'superadmin-script',
    });
    console.log('negocio creado (30 días de cortesía):', ref.id);
  } else if (cmd === 'crear-admin') {
    const [negocioId, email, clave, nombre, apellido] = args;
    const u = await auth.createUser({ email, password: clave });
    await auth.setCustomUserClaims(u.uid, { rol: 'admin', negocioId });
    await db.doc(`usuarios/${u.uid}`).set({ nombre, apellido, telefono: '', documento: '',
      rol: 'admin', negocioId, activo: true, creadoEn: Date.now(), creadoPor: 'superadmin-script' });
    console.log('admin creado:', u.uid);
  } else if (cmd === 'activar') {
    const [negocioId, monto, dias, referencia] = args;
    const ref = db.doc(`negocios/${negocioId}`);
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) throw new Error('negocio no existe');
      const anterior = s.data().activoHasta?.toMillis?.() ?? 0;
      const nuevo = Math.max(Date.now(), anterior) + (Number(dias) || 30) * DIA;
      tx.update(ref, { activoHasta: admin.firestore.Timestamp.fromMillis(nuevo) });
      tx.set(ref.collection('pagosSuscripcion').doc(), {
        monto: Number(monto), medio: 'TRANSFERENCIA', referencia: referencia ?? '',
        diasActivados: Number(dias) || 30, activoHastaAnterior: anterior, activoHastaNuevo: nuevo,
        observacion: '', registradoPor: 'superadmin-script', creadoEn: Date.now(),
      });
      console.log('activo hasta:', new Date(nuevo).toISOString());
    });
  } else {
    console.log('comando desconocido:', cmd);
    process.exit(1);
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e.message); process.exit(1); });
```

- [ ] **Step 8: Smoke del script contra emulador**

Run:
```bash
npx firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GCLOUD_PROJECT=demo-hugocobro \
   node scripts/superadmin.mjs crear-negocio 'Negocio Demo'"
```
Expected: imprime `negocio creado (30 días de cortesía): <id>`

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(functions): crearUsuario y activarNegocio con claims, más script de superadmin"
```

---

### Task 7: Cloud Functions `anularMovimiento`, `refinanciarCredito`, `cerrarCuadre`

**Files:**
- Create: `functions/src/handlers/movimientos.ts`, `functions/src/handlers/creditos.ts`, `functions/src/handlers/cuadres.ts`
- Modify: `functions/src/index.ts`
- Test: `functions/src/__tests__/operaciones.emulator.test.ts`

**Interfaces:**
- Consumes: `efectosAnulacion`, `TIPOS_ANULABLES`, `calcularRefinanciacion` (Task 5)
- Produces:
  - `anularMovimientoImpl(deps: { db }, data: { negocioId; movimientoId; motivo }, caller): Promise<{ anulacionId: string }>`
  - `refinanciarCreditoImpl(deps: { db }, data: { negocioId; creditoId; interesPct; numCuotas; tipoCobro; fechaInicio; dineroAdicional; observacion? }, caller): Promise<{ creditoNuevoId: string }>`
  - `cerrarCuadreImpl(deps: { db }, data: { negocioId; rutaId; fechaDia; efectivoContado; observacion? }, caller): Promise<{ cuadreId: string; diferencia: number }>`
- **Regla de autorización compartida** (helper `puedeOperar`): superadmin o admin del negocio siempre; supervisor/trabajador requieren pertenecer a la ruta Y el permiso de la matriz (`anularMovimientos` / `refinanciarCreditos` / `hacerCuadre`).

- [ ] **Step 1: Tests que fallan — `functions/src/__tests__/operaciones.emulator.test.ts`**

```ts
import * as admin from 'firebase-admin';
import { anularMovimientoImpl } from '../handlers/movimientos';
import { refinanciarCreditoImpl } from '../handlers/creditos';
import { cerrarCuadreImpl } from '../handlers/cuadres';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const ADMIN = { uid: 'adm1', rol: 'admin' as const, negocioId: 'nop' };
const NEG = 'negocios/nop';

async function sembrar() {
  await db.doc(NEG).set({ nombre: 'Op', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000),
    zonaHoraria: 'America/Bogota',
    permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  await db.doc(`${NEG}/rutas/r1`).set({ nombre: 'R1', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/clientes/cl1`).set({ rutaId: 'r1', nombre: 'Ana', apellido: 'D',
    documento: '1', direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null,
    observacion: '', activo: true, creditosActivos: 1, creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'ACTIVO', totalAbonado: 80000, saldoPendiente: 40000,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
    creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/movimientos/ab1`).set({ tipo: 'ABONO', rutaId: 'r1', monto: 5000,
    afectaCaja: true, fecha: 1, fechaDia: '2026-07-20', descripcion: '', creditoId: 'c1',
    clienteId: 'cl1', creditoNuevoId: null, registradoPor: 't1', estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: 1 });
  await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-20`).set({ rutaId: 'r1', fechaDia: '2026-07-20',
    cobrado: 5000, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
    numAbonos: 1, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0,
    numDesembolsos: 0, saldoInicioDia: 95000, saldoFinDia: 100000 });
}

beforeEach(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-hugocobro/databases/(default)/documents',
    { method: 'DELETE' });
  await sembrar();
});

it('anularMovimiento: contra-asiento, original ANULADO y agregados revertidos', async () => {
  const { anulacionId } = await anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'error de digitación' }, ADMIN);
  const anulacion = (await db.doc(`${NEG}/movimientos/${anulacionId}`).get()).data()!;
  expect(anulacion).toMatchObject({ tipo: 'ANULACION', afectaCaja: false, monto: 5000,
    anulaMovimientoId: 'ab1', motivoAnulacion: 'error de digitación', estado: 'VIGENTE' });
  expect((await db.doc(`${NEG}/movimientos/ab1`).get()).data()!.estado).toBe('ANULADO');
  expect((await db.doc(`${NEG}/rutas/r1`).get()).data()!.saldoActual).toBe(95000);
  const res = (await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-20`).get()).data()!;
  expect(res.cobrado).toBe(0); expect(res.numAbonos).toBe(0);
  const cred = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(cred.totalAbonado).toBe(75000); expect(cred.saldoPendiente).toBe(45000);
  // doble anulación rechazada
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, ADMIN)).rejects.toThrow();
});

it('refinanciarCredito: viejo REFINANCIADO, nuevo con saldo+adicional, caja solo baja el adicional', async () => {
  const { creditoNuevoId } = await refinanciarCreditoImpl({ db }, {
    negocioId: 'nop', creditoId: 'c1', interesPct: 20, numCuotas: 12,
    tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 60000,
  }, ADMIN);
  const viejo = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(viejo.estado).toBe('REFINANCIADO');
  expect(viejo.refinanciadoPorId).toBe(creditoNuevoId);
  const nuevo = (await db.doc(`${NEG}/creditos/${creditoNuevoId}`).get()).data()!;
  expect(nuevo).toMatchObject({ montoPrestado: 100000, totalAPagar: 120000, valorCuota: 10000,
    saldoTransferido: 40000, dineroAdicional: 60000, refinanciaDeId: 'c1', estado: 'ACTIVO',
    totalAbonado: 0, saldoPendiente: 120000 });
  expect((await db.doc(`${NEG}/rutas/r1`).get()).data()!.saldoActual).toBe(40000); // 100000 - 60000
  const movs = await db.collection(`${NEG}/movimientos`)
    .where('creditoNuevoId', '==', creditoNuevoId).get();
  expect(movs.docs.map((d) => d.data().tipo).sort()).toEqual(['REFINANCIACION']);
});

it('cerrarCuadre: foto de totales, diferencia y versionado', async () => {
  const r1 = await cerrarCuadreImpl({ db },
    { negocioId: 'nop', rutaId: 'r1', fechaDia: '2026-07-20', efectivoContado: 98000 }, ADMIN);
  expect(r1.diferencia).toBe(-2000); // contado 98000 - esperado 100000
  const r2 = await cerrarCuadreImpl({ db },
    { negocioId: 'nop', rutaId: 'r1', fechaDia: '2026-07-20', efectivoContado: 100000 }, ADMIN);
  const c1 = (await db.doc(`${NEG}/cuadres/${r1.cuadreId}`).get()).data()!;
  const c2 = (await db.doc(`${NEG}/cuadres/${r2.cuadreId}`).get()).data()!;
  expect(c1.version).toBe(1); expect(c1.esVigente).toBe(false);
  expect(c2.version).toBe(2); expect(c2.esVigente).toBe(true);
  expect(c2).toMatchObject({ cobrado: 5000, saldoEsperado: 100000, diferencia: 0 });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npm run test:functions:emulator`
Expected: FAIL — handlers no existen

- [ ] **Step 3: Implementar `functions/src/handlers/movimientos.ts`**

```ts
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { efectosAnulacion } from '../logic/anulacion';
import type { Caller } from '../tipos';

export async function puedeOperar(
  db: Firestore, caller: Caller, negocioId: string, rutaId: string, permisoMatriz: string,
): Promise<void> {
  if (caller.rol === 'superadmin') return;
  if (caller.negocioId !== negocioId) throw new Error('No perteneces a este negocio');
  if (caller.rol === 'admin') return;
  const [negocio, ruta] = await Promise.all([
    db.doc(`negocios/${negocioId}`).get(),
    db.doc(`negocios/${negocioId}/rutas/${rutaId}`).get(),
  ]);
  const permisos = negocio.data()?.permisos?.[caller.rol] ?? {};
  const r = ruta.data();
  const enRuta = r && (r.trabajadorId === caller.uid || r.supervisorId === caller.uid);
  if (!enRuta || permisos[permisoMatriz] !== true) throw new Error('No autorizado');
}

export async function anularMovimientoImpl(
  deps: { db: Firestore },
  data: { negocioId: string; movimientoId: string; motivo: string },
  caller: Caller,
): Promise<{ anulacionId: string }> {
  const { db } = deps;
  if (!data.motivo?.trim()) throw new Error('El motivo es obligatorio');
  const movRef = db.doc(`negocios/${data.negocioId}/movimientos/${data.movimientoId}`);
  const previo = await movRef.get();
  if (!previo.exists) throw new Error('El movimiento no existe');
  await puedeOperar(db, caller, data.negocioId, previo.data()!.rutaId, 'anularMovimientos');
  const anulacionRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(movRef);
    const m = snap.data()!;
    if (m.estado !== 'VIGENTE') throw new Error('El movimiento ya está anulado');
    const efectos = efectosAnulacion({ tipo: m.tipo, monto: m.monto });
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${m.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${m.rutaId}_${m.fechaDia}`);
    const ruta = await tx.get(rutaRef);
    let credito: FirebaseFirestore.DocumentSnapshot | null = null;
    if (efectos.credito && m.creditoId) {
      credito = await tx.get(db.doc(`negocios/${data.negocioId}/creditos/${m.creditoId}`));
    }

    tx.set(anulacionRef, {
      tipo: 'ANULACION', rutaId: m.rutaId, monto: m.monto, afectaCaja: false,
      fecha: Date.now(), fechaDia: m.fechaDia, descripcion: `Anula ${m.tipo}`,
      creditoId: m.creditoId ?? null, clienteId: m.clienteId ?? null, creditoNuevoId: null,
      registradoPor: caller.uid, estado: 'VIGENTE',
      anulaMovimientoId: data.movimientoId, motivoAnulacion: data.motivo, creadoEn: Date.now(),
    });
    tx.update(movRef, { estado: 'ANULADO' });
    tx.update(rutaRef, { saldoActual: ruta.data()!.saldoActual + efectos.deltaSaldo });
    tx.update(resumenRef, {
      [efectos.campoResumen]: FieldValue.increment(-m.monto),
      [efectos.contadorResumen]: FieldValue.increment(-1),
      saldoFinDia: FieldValue.increment(efectos.deltaSaldo),
    });
    if (efectos.credito && credito?.exists) {
      const c = credito.data()!;
      const totalAbonado = c.totalAbonado + efectos.credito.deltaAbonado;
      const saldoPendiente = c.totalAPagar - totalAbonado;
      tx.update(credito.ref, {
        totalAbonado, saldoPendiente,
        estado: c.estado === 'PAGADO' && saldoPendiente > 0 ? 'ACTIVO' : c.estado,
      });
    }
  });
  return { anulacionId: anulacionRef.id };
}
```

- [ ] **Step 4: Implementar `functions/src/handlers/creditos.ts`**

```ts
import type { Firestore } from 'firebase-admin/firestore';
import { calcularRefinanciacion } from '../logic/calculos';
import type { Caller, TipoCobro } from '../tipos';
import { puedeOperar } from './movimientos';

export async function refinanciarCreditoImpl(
  deps: { db: Firestore },
  data: {
    negocioId: string; creditoId: string; interesPct: number; numCuotas: number;
    tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number; observacion?: string;
  },
  caller: Caller,
): Promise<{ creditoNuevoId: string }> {
  const { db } = deps;
  const viejoRef = db.doc(`negocios/${data.negocioId}/creditos/${data.creditoId}`);
  const previo = await viejoRef.get();
  if (!previo.exists) throw new Error('El crédito no existe');
  await puedeOperar(db, caller, data.negocioId, previo.data()!.rutaId, 'refinanciarCreditos');
  const negocio = await db.doc(`negocios/${data.negocioId}`).get();
  const zona: string = negocio.data()?.zonaHoraria ?? 'America/Bogota';
  const fechaDia = new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(new Date());
  const nuevoRef = db.collection(`negocios/${data.negocioId}/creditos`).doc();
  const movRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(viejoRef);
    const c = snap.data()!;
    if (c.estado !== 'ACTIVO' || c.saldoPendiente <= 0) throw new Error('Solo se refinancian créditos activos con saldo');
    const calc = calcularRefinanciacion(c.saldoPendiente, data);
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${c.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${c.rutaId}_${fechaDia}`);
    // TODAS las lecturas antes de cualquier escritura (regla de transacciones de Firestore)
    const [ruta, resumen] = await Promise.all([tx.get(rutaRef), tx.get(resumenRef)]);
    if (data.dineroAdicional > 0 && ruta.data()!.saldoActual < data.dineroAdicional) {
      throw new Error('La caja no tiene saldo para el dinero adicional');
    }

    tx.set(nuevoRef, {
      rutaId: c.rutaId, clienteId: c.clienteId, nombreCliente: c.nombreCliente,
      montoPrestado: calc.montoPrestado, interesPct: data.interesPct,
      totalAPagar: calc.totalAPagar, numCuotas: data.numCuotas, valorCuota: calc.valorCuota,
      tipoCobro: data.tipoCobro, fechaInicio: data.fechaInicio, fechaFinEstimada: calc.fechaFinEstimada,
      observacion: data.observacion ?? '', estado: 'ACTIVO', totalAbonado: 0,
      saldoPendiente: calc.totalAPagar, refinanciaDeId: data.creditoId,
      saldoTransferido: c.saldoPendiente, dineroAdicional: data.dineroAdicional,
      refinanciadoPorId: null, creadoEn: Date.now(), creadoPor: caller.uid,
    });
    tx.update(viejoRef, { estado: 'REFINANCIADO', refinanciadoPorId: nuevoRef.id });
    tx.set(movRef, {
      tipo: 'REFINANCIACION', rutaId: c.rutaId, monto: c.saldoPendiente, afectaCaja: false,
      fecha: Date.now(), fechaDia, descripcion: 'Refinanciación',
      creditoId: data.creditoId, clienteId: c.clienteId, creditoNuevoId: nuevoRef.id,
      registradoPor: caller.uid, estado: 'VIGENTE',
      anulaMovimientoId: null, motivoAnulacion: null, creadoEn: Date.now(),
    });
    if (data.dineroAdicional > 0) {
      const saldoAntes: number = ruta.data()!.saldoActual;
      const saldoDespues = saldoAntes - data.dineroAdicional;
      const desembolsoRef = db.collection(`negocios/${data.negocioId}/movimientos`).doc();
      tx.set(desembolsoRef, {
        tipo: 'DESEMBOLSO', rutaId: c.rutaId, monto: data.dineroAdicional, afectaCaja: true,
        fecha: Date.now(), fechaDia, descripcion: 'Adicional refinanciación',
        creditoId: nuevoRef.id, clienteId: c.clienteId, creditoNuevoId: null,
        registradoPor: caller.uid, estado: 'VIGENTE',
        anulaMovimientoId: null, motivoAnulacion: null, creadoEn: Date.now(),
      });
      tx.update(rutaRef, { saldoActual: saldoDespues });
      if (resumen.exists) {
        tx.update(resumenRef, {
          prestado: FieldValue.increment(data.dineroAdicional),
          numDesembolsos: FieldValue.increment(1),
          saldoFinDia: saldoDespues,
        });
      } else {
        tx.set(resumenRef, {
          rutaId: c.rutaId, fechaDia,
          cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0,
          prestado: data.dineroAdicional,
          numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0,
          numDesembolsos: 1, saldoInicioDia: saldoAntes, saldoFinDia: saldoDespues,
        });
      }
    }
  });
  return { creditoNuevoId: nuevoRef.id };
}
```

(Nota: agregar `FieldValue` al import: `import { FieldValue, type Firestore } from 'firebase-admin/firestore';`)

- [ ] **Step 5: Implementar `functions/src/handlers/cuadres.ts`**

```ts
import type { Firestore } from 'firebase-admin/firestore';
import type { Caller } from '../tipos';
import { puedeOperar } from './movimientos';

const RESUMEN_CERO = {
  cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
};

export async function cerrarCuadreImpl(
  deps: { db: Firestore },
  data: { negocioId: string; rutaId: string; fechaDia: string; efectivoContado: number; observacion?: string },
  caller: Caller,
): Promise<{ cuadreId: string; diferencia: number }> {
  const { db } = deps;
  if (caller.rol === 'trabajador') throw new Error('El cuadre lo hace el supervisor o el admin');
  if (!Number.isInteger(data.efectivoContado) || data.efectivoContado < 0) throw new Error('Efectivo contado inválido');
  await puedeOperar(db, caller, data.negocioId, data.rutaId, 'hacerCuadre');
  const cuadreRef = db.collection(`negocios/${data.negocioId}/cuadres`).doc();

  const diferencia = await db.runTransaction(async (tx) => {
    const rutaRef = db.doc(`negocios/${data.negocioId}/rutas/${data.rutaId}`);
    const resumenRef = db.doc(`negocios/${data.negocioId}/resumenesDiarios/${data.rutaId}_${data.fechaDia}`);
    const vigentesQuery = db.collection(`negocios/${data.negocioId}/cuadres`)
      .where('rutaId', '==', data.rutaId).where('fechaDia', '==', data.fechaDia);
    const [ruta, resumen, previos] = await Promise.all([
      tx.get(rutaRef), tx.get(resumenRef), tx.get(vigentesQuery),
    ]);
    if (!ruta.exists) throw new Error('La ruta no existe');
    const r = resumen.exists ? resumen.data()! : RESUMEN_CERO;
    const saldoEsperado: number = ruta.data()!.saldoActual;
    const dif = data.efectivoContado - saldoEsperado;
    previos.docs.forEach((d) => tx.update(d.ref, { esVigente: false }));
    tx.set(cuadreRef, {
      rutaId: data.rutaId, fechaDia: data.fechaDia,
      cobrado: r.cobrado, gastado: r.gastado, ingresado: r.ingresado,
      invertido: r.invertido, retirado: r.retirado, prestado: r.prestado,
      saldoEsperado, efectivoContado: data.efectivoContado, diferencia: dif,
      observacion: data.observacion ?? '', cerradoPor: caller.uid,
      version: previos.size + 1, esVigente: true, creadoEn: Date.now(),
    });
    return dif;
  });
  return { cuadreId: cuadreRef.id, diferencia };
}
```

- [ ] **Step 6: Registrar las 3 callables en `functions/src/index.ts`**

Agregar imports y exports (mismo patrón `ejecutar`/`caller` de la Task 6):

```ts
import { anularMovimientoImpl } from './handlers/movimientos';
import { refinanciarCreditoImpl } from './handlers/creditos';
import { cerrarCuadreImpl } from './handlers/cuadres';

export const anularMovimiento = onCall((req) =>
  ejecutar(() => anularMovimientoImpl({ db }, req.data, caller(req))));
export const refinanciarCredito = onCall((req) =>
  ejecutar(() => refinanciarCreditoImpl({ db }, req.data, caller(req))));
export const cerrarCuadre = onCall((req) =>
  ejecutar(() => cerrarCuadreImpl({ db }, req.data, caller(req))));
```

- [ ] **Step 7: Verificar**

Run: `npm --prefix functions run build`
Expected: compila sin errores

Run: `npm run test:functions:emulator`
Expected: PASS (los 3 tests nuevos + los 6 de la Task 6)

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(functions): anularMovimiento, refinanciarCredito y cerrarCuadre transaccionales"
```

---

### Task 8: sessionStore + authService + useAuth

**Files:**
- Create: `src/stores/sessionStore.ts`, `src/features/auth/authService.ts`, `src/features/auth/useAuth.ts`
- Test: `src/features/auth/__tests__/authService.emulator.test.ts`

**Interfaces:**
- Consumes: `auth`, `db` de `src/lib/firebase.ts`; tipos `Usuario`, `Negocio`
- Produces:
  - `useSessionStore` con `{ usuario: Usuario | null; negocio: Negocio | null; suspendido: boolean; cargando: boolean; setSesion(p): void; limpiar(): void }`
  - `login(email: string, contrasena: string): Promise<void>` · `logout(): Promise<void>`
  - `cargarPerfil(db: Firestore, uid: string): Promise<{ usuario: Usuario; negocio: Negocio | null; suspendido: boolean }>` — convierte `activoHasta` (Timestamp) a epoch ms
  - `useAuth(): void` — engancha `onAuthStateChanged` al store (una vez, en el layout raíz)

- [ ] **Step 1: Test que falla — `src/features/auth/__tests__/authService.emulator.test.ts`**

```ts
import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { cargarPerfil } from '../authService';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'usuarios/u1'), { nombre: 'Pepe', apellido: 'P', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n1', activo: true, creadoEn: 1, creadoPor: 'a' });
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  });
});

const dbDe = (uid: string, claims: Record<string, unknown>) =>
  env.authenticatedContext(uid, claims).firestore() as never;

it('carga usuario + negocio vigente → no suspendido', async () => {
  const p = await cargarPerfil(dbDe('u1', { rol: 'trabajador', negocioId: 'n1' }), 'u1');
  expect(p.usuario.nombre).toBe('Pepe');
  expect(p.negocio?.nombre).toBe('N1');
  expect(typeof p.negocio?.activoHasta).toBe('number');
  expect(p.suspendido).toBe(false);
});

it('suscripción vencida → suspendido', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), 'negocios/n1'), { activoHasta: new Date(Date.now() - 1000) }, { merge: true }));
  const p = await cargarPerfil(dbDe('u1', { rol: 'trabajador', negocioId: 'n1' }), 'u1');
  expect(p.suspendido).toBe(true);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:emulator -- authService`
Expected: FAIL — `Cannot find module '../authService'`

- [ ] **Step 3: Implementar `src/stores/sessionStore.ts`**

```ts
import { create } from 'zustand';
import type { Negocio, Usuario } from '../types/models';

interface SessionState {
  usuario: Usuario | null;
  negocio: Negocio | null;
  suspendido: boolean;
  cargando: boolean;
  setSesion: (p: { usuario: Usuario; negocio: Negocio | null; suspendido: boolean }) => void;
  limpiar: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  usuario: null,
  negocio: null,
  suspendido: false,
  cargando: true,
  setSesion: ({ usuario, negocio, suspendido }) =>
    set({ usuario, negocio, suspendido, cargando: false }),
  limpiar: () => set({ usuario: null, negocio: null, suspendido: false, cargando: false }),
}));
```

- [ ] **Step 4: Implementar `src/features/auth/authService.ts`**

```ts
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { auth } from '../../lib/firebase';
import type { Negocio, Usuario } from '../../types/models';

export async function login(email: string, contrasena: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), contrasena);
}

export async function logout(): Promise<void> {
  await signOut(auth);
}

export async function cargarPerfil(
  db: Firestore, uid: string,
): Promise<{ usuario: Usuario; negocio: Negocio | null; suspendido: boolean }> {
  const uSnap = await getDoc(doc(db, 'usuarios', uid));
  if (!uSnap.exists()) throw new Error('Usuario sin perfil — contacta al administrador');
  const usuario = { uid, ...uSnap.data() } as Usuario;
  if (usuario.rol === 'superadmin' || !usuario.negocioId) {
    return { usuario, negocio: null, suspendido: false };
  }
  const nSnap = await getDoc(doc(db, 'negocios', usuario.negocioId));
  if (!nSnap.exists()) throw new Error('El negocio no existe');
  const data = nSnap.data();
  const negocio = {
    id: nSnap.id, ...data, activoHasta: data.activoHasta?.toMillis?.() ?? 0,
  } as Negocio;
  const suspendido = !negocio.activo || Date.now() >= negocio.activoHasta;
  return { usuario, negocio, suspendido };
}
```

- [ ] **Step 5: Implementar `src/features/auth/useAuth.ts`**

```ts
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { useEffect } from 'react';
import { auth, db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { cargarPerfil } from './authService';

export function useAuth(): void {
  const setSesion = useSessionStore((s) => s.setSesion);
  const limpiar = useSessionStore((s) => s.limpiar);
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { limpiar(); return; }
      try {
        const perfil = await cargarPerfil(db, user.uid);
        if (!perfil.usuario.activo) { await signOut(auth); limpiar(); return; }
        setSesion(perfil);
      } catch {
        await signOut(auth);
        limpiar();
      }
    });
  }, [setSesion, limpiar]);
}
```

- [ ] **Step 6: Verificar + commit**

Run: `npm run test:emulator -- authService`
Expected: PASS (2 tests)

Run: `npm run typecheck`
Expected: sin errores

```bash
git add -A
git commit -m "feat(auth): sessionStore, login/perfil con chequeo de suscripción y useAuth"
```

---

### Task 9: Servicios de rutas y clientes

**Files:**
- Create: `src/features/rutas/rutasService.ts`, `src/features/rutas/rutasSchema.ts`, `src/features/clientes/clientesService.ts`, `src/features/clientes/clientesSchema.ts`
- Test: `src/features/clientes/__tests__/clientesService.emulator.test.ts`

**Interfaces:**
- Produces:
  - `nuevaRutaSchema` (zod): `{ nombre: string≥1; trabajadorId: string≥1; supervisorId: string≥1 }` · tipo `NuevaRuta = z.infer<...>`
  - `crearRuta(db, negocioId: string, datos: NuevaRuta, uid: string): Promise<string>`
  - `listarRutas(db, negocioId: string, usuario: { uid: string; rol: Rol }): Promise<Ruta[]>` — admin/superadmin: todas; supervisor/trabajador: solo las suyas
  - `actualizarRuta(db, negocioId, rutaId, cambios: Partial<Pick<Ruta, 'nombre' | 'trabajadorId' | 'supervisorId' | 'activa'>>): Promise<void>`
  - `nuevoClienteSchema` (zod): campos del spec §4.4 (telefono2 y observacion opcionales) · `NuevoCliente = z.infer<...>`
  - `crearCliente(db, negocioId, rutaId, datos: NuevoCliente, uid): Promise<string>`
  - `editarCliente(db, negocioId, clienteId, cambios: Partial<NuevoCliente> & { activo?: boolean }): Promise<void>`
  - `listarClientes(db, negocioId, rutaId, filtro: 'todos' | 'activos' | 'conCredito'): Promise<Cliente[]>`

- [ ] **Step 1: Test que falla — `src/features/clientes/__tests__/clientesService.emulator.test.ts`**

```ts
import {
  assertFails, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { crearCliente, editarCliente, listarClientes } from '../clientesService';
import { crearRuta, listarRutas } from '../../rutas/rutasService';

let env: RulesTestEnvironment;
const PERMISOS = {
  crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: false,
  registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
  verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false,
};
const CLIENTE = {
  nombre: 'Ana', apellido: 'Diaz', documento: '111', direccionCasa: 'Cll 1',
  direccionNegocio: 'Cra 2', telefono: '300', telefono2: null, observacion: '',
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: PERMISOS, trabajador: PERMISOS }, creadoEn: 1, creadoPor: 'sa' });
  });
});

const adminDb = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
const trabDb = () => env.authenticatedContext('t1', { rol: 'trabajador', negocioId: 'n1' }).firestore() as never;

it('admin crea ruta; el trabajador solo lista la suya', async () => {
  const r1 = await crearRuta(adminDb(), 'n1', { nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }, 'adm1');
  await crearRuta(adminDb(), 'n1', { nombre: 'Norte', trabajadorId: 't2', supervisorId: 's1' }, 'adm1');
  expect((await listarRutas(adminDb(), 'n1', { uid: 'adm1', rol: 'admin' })).length).toBe(2);
  const mias = await listarRutas(trabDb(), 'n1', { uid: 't1', rol: 'trabajador' });
  expect(mias.map((r) => r.id)).toEqual([r1]);
});

it('crear/editar/listar clientes con filtros', async () => {
  const rutaId = await crearRuta(adminDb(), 'n1', { nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }, 'adm1');
  const c1 = await crearCliente(trabDb(), 'n1', rutaId, CLIENTE, 't1');
  const c2 = await crearCliente(trabDb(), 'n1', rutaId, { ...CLIENTE, nombre: 'Beto', documento: '222' }, 't1');
  await editarCliente(trabDb(), 'n1', c2, { activo: false });
  expect((await listarClientes(trabDb(), 'n1', rutaId, 'todos')).length).toBe(2);
  const activos = await listarClientes(trabDb(), 'n1', rutaId, 'activos');
  expect(activos.map((c) => c.id)).toEqual([c1]);
  expect((await listarClientes(trabDb(), 'n1', rutaId, 'conCredito')).length).toBe(0);
});

it('las reglas frenan a un trabajador creando cliente en ruta ajena', async () => {
  const rutaAjena = await crearRuta(adminDb(), 'n1', { nombre: 'Norte', trabajadorId: 't2', supervisorId: 's2' }, 'adm1');
  await assertFails(crearCliente(trabDb(), 'n1', rutaAjena, CLIENTE, 't1') as never);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:emulator -- clientesService`
Expected: FAIL — módulos no existen

- [ ] **Step 3: Implementar schemas**

`src/features/rutas/rutasSchema.ts`:

```ts
import { z } from 'zod';

export const nuevaRutaSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  trabajadorId: z.string().min(1, 'Asigna un trabajador'),
  supervisorId: z.string().min(1, 'Asigna un supervisor'),
});
export type NuevaRuta = z.infer<typeof nuevaRutaSchema>;
```

`src/features/clientes/clientesSchema.ts`:

```ts
import { z } from 'zod';

export const nuevoClienteSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  apellido: z.string().trim().min(1, 'El apellido es obligatorio'),
  documento: z.string().trim().min(1, 'El documento es obligatorio'),
  direccionCasa: z.string().trim().min(1, 'La dirección de casa es obligatoria'),
  direccionNegocio: z.string().trim().default(''),
  telefono: z.string().trim().min(1, 'El teléfono es obligatorio'),
  telefono2: z.string().trim().nullable().default(null),
  observacion: z.string().trim().default(''),
});
export type NuevoCliente = z.infer<typeof nuevoClienteSchema>;
```

- [ ] **Step 4: Implementar `src/features/rutas/rutasService.ts`**

```ts
import {
  addDoc, collection, doc, getDocs, or, orderBy, query, updateDoc, where, type Firestore,
} from 'firebase/firestore';
import type { Rol, Ruta } from '../../types/models';
import type { NuevaRuta } from './rutasSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'rutas');

export async function crearRuta(
  db: Firestore, negocioId: string, datos: NuevaRuta, uid: string,
): Promise<string> {
  const ref = await addDoc(col(db, negocioId), {
    ...datos, activa: true, saldoActual: 0, creadoEn: Date.now(), creadoPor: uid,
  });
  return ref.id;
}

export async function listarRutas(
  db: Firestore, negocioId: string, usuario: { uid: string; rol: Rol },
): Promise<Ruta[]> {
  const base = col(db, negocioId);
  const q = usuario.rol === 'admin' || usuario.rol === 'superadmin'
    ? query(base, orderBy('nombre'))
    : query(base, or(
        where('trabajadorId', '==', usuario.uid),
        where('supervisorId', '==', usuario.uid),
      ));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ruta);
}

export async function actualizarRuta(
  db: Firestore, negocioId: string, rutaId: string,
  cambios: Partial<Pick<Ruta, 'nombre' | 'trabajadorId' | 'supervisorId' | 'activa'>>,
): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'rutas', rutaId), cambios);
}
```

- [ ] **Step 5: Implementar `src/features/clientes/clientesService.ts`**

```ts
import {
  addDoc, collection, doc, getDocs, orderBy, query, updateDoc, where, type Firestore,
} from 'firebase/firestore';
import type { Cliente } from '../../types/models';
import type { NuevoCliente } from './clientesSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'clientes');

export async function crearCliente(
  db: Firestore, negocioId: string, rutaId: string, datos: NuevoCliente, uid: string,
): Promise<string> {
  const ref = await addDoc(col(db, negocioId), {
    ...datos, rutaId, activo: true, creditosActivos: 0, creadoEn: Date.now(), creadoPor: uid,
  });
  return ref.id;
}

export async function editarCliente(
  db: Firestore, negocioId: string, clienteId: string,
  cambios: Partial<NuevoCliente> & { activo?: boolean },
): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'clientes', clienteId), cambios);
}

export async function listarClientes(
  db: Firestore, negocioId: string, rutaId: string,
  filtro: 'todos' | 'activos' | 'conCredito',
): Promise<Cliente[]> {
  const base = col(db, negocioId);
  const q = filtro === 'activos'
    ? query(base, where('rutaId', '==', rutaId), where('activo', '==', true), orderBy('nombre'))
    : filtro === 'conCredito'
      ? query(base, where('rutaId', '==', rutaId), where('creditosActivos', '>', 0))
      : query(base, where('rutaId', '==', rutaId), orderBy('nombre'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Cliente);
}
```

- [ ] **Step 6: Verificar + commit**

Run: `npm run test:emulator -- clientesService`
Expected: PASS (3 tests)

```bash
git add -A
git commit -m "feat(rutas,clientes): servicios y schemas con tests contra emulador"
```

---

### Task 10: Servicios de movimientos y créditos (el corazón transaccional)

**Files:**
- Create: `src/features/movimientos/direccion.ts`, `src/features/movimientos/movimientosService.ts`, `src/features/creditos/creditosSchema.ts`, `src/features/creditos/creditosService.ts`
- Test: `src/features/movimientos/__tests__/caja.emulator.test.ts`

**Interfaces:**
- Consumes: `calcularCredito`, `fechaFinEstimada` (Task 2); `hoyISO` (Task 2)
- Produces:
  - `DIRECCION: Record<TipoMovimiento, 1 | -1 | 0>`, `CAMPO_RESUMEN`, `CONTADOR_RESUMEN`, `RESUMEN_CERO`
  - `registrarMovimientoCaja(db, p: { negocioId; rutaId; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO'; monto: number; descripcion: string; uid: string; zonaHoraria: string }): Promise<string>`
  - `nuevoCreditoSchema` (zod) · `NuevoCredito = z.infer<...>`: `{ montoPrestado: int > 0; interesPct: number ≥ 0; numCuotas: int > 0; tipoCobro: TipoCobro; fechaInicio: 'YYYY-MM-DD'; observacion?: string }`
  - `crearCredito(db, p: { negocioId; rutaId; clienteId; nombreCliente; datos: NuevoCredito; uid; zonaHoraria }): Promise<string>`
  - `abonarCredito(db, p: { negocioId; creditoId: string; monto: number; uid; zonaHoraria }): Promise<void>`
  - `listarCreditosPorRuta(db, negocioId, rutaId, estado?: EstadoCredito): Promise<Credito[]>`
  - `listarCreditosDeCliente(db, negocioId, clienteId): Promise<Credito[]>`

- [ ] **Step 1: Test que falla — `src/features/movimientos/__tests__/caja.emulator.test.ts`**

```ts
import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { registrarMovimientoCaja } from '../movimientosService';
import { abonarCredito, crearCredito, listarCreditosPorRuta } from '../../creditos/creditosService';
import { hoyISO } from '../../../utils/fecha';

let env: RulesTestEnvironment;
const HOY = hoyISO('America/Bogota');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
    await setDoc(doc(fs, 'negocios/n1/rutas/r1'), { nombre: 'R1', trabajadorId: 't1',
      supervisorId: 's1', activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1' });
    await setDoc(doc(fs, 'negocios/n1/clientes/cl1'), { rutaId: 'r1', nombre: 'Ana', apellido: 'D',
      documento: '1', direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null,
      observacion: '', activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1' });
  });
});

const db = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
const base = { negocioId: 'n1', rutaId: 'r1', uid: 'adm1', zonaHoraria: 'America/Bogota' };

it('INVARIANTE: inversión → crédito → abonos → gasto cuadran caja, resumen y crédito', async () => {
  await registrarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 500000, descripcion: 'capital' });
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  await abonarCredito(db(), { ...base, creditoId, monto: 5000 });
  await abonarCredito(db(), { ...base, creditoId, monto: 7000 });
  await registrarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 10000, descripcion: 'gasolina' });

  // saldo = 500000 - 100000 + 5000 + 7000 - 10000
  expect((await getDoc(doc(db(), 'negocios/n1/rutas/r1'))).data()!.saldoActual).toBe(402000);
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen).toMatchObject({ invertido: 500000, prestado: 100000, cobrado: 12000,
    gastado: 10000, numAbonos: 2, numDesembolsos: 1, saldoInicioDia: 0, saldoFinDia: 402000 });
  const [credito] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(credito).toMatchObject({ totalAPagar: 120000, valorCuota: 5000,
    totalAbonado: 12000, saldoPendiente: 108000 });
  expect((await getDoc(doc(db(), 'negocios/n1/clientes/cl1'))).data()!.creditosActivos).toBe(1);
});

it('no presta más de lo que hay en caja; no abona más del saldo; abono exacto paga', async () => {
  await registrarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 50000, descripcion: 'capital' });
  await expect(crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } }))
    .rejects.toThrow(/caja/i);
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 10000, interesPct: 10, numCuotas: 11, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  await expect(abonarCredito(db(), { ...base, creditoId, monto: 20000 })).rejects.toThrow(/saldo/i);
  await abonarCredito(db(), { ...base, creditoId, monto: 11000 }); // paga completo
  const [pagado] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'PAGADO');
  expect(pagado.saldoPendiente).toBe(0);
  expect((await getDoc(doc(db(), 'negocios/n1/clientes/cl1'))).data()!.creditosActivos).toBe(0);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:emulator -- caja.emulator`
Expected: FAIL — módulos no existen

- [ ] **Step 3: Implementar `src/features/movimientos/direccion.ts`**

```ts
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
```

- [ ] **Step 4: Implementar `src/features/movimientos/movimientosService.ts`**

```ts
import {
  collection, doc, increment, runTransaction, serverTimestamp,
  type DocumentReference, type DocumentSnapshot, type Firestore, type Transaction,
} from 'firebase/firestore';
import { hoyISO } from '../../utils/fecha';
import type { TipoMovimiento } from '../../types/models';
import { CAMPO_RESUMEN, CONTADOR_RESUMEN, DIRECCION, RESUMEN_CERO } from './direccion';

// Escribe el movimiento + actualiza ruta y resumen. REUTILIZADO por creditosService.
export function escribirMovimientoEnTx(tx: Transaction, p: {
  movRef: DocumentReference; rutaRef: DocumentReference; resumenRef: DocumentReference;
  resumenSnap: DocumentSnapshot; rutaId: string; fechaDia: string; tipo: TipoMovimiento;
  monto: number; descripcion: string; saldoAntes: number; uid: string;
  creditoId?: string | null; clienteId?: string | null;
}): void {
  const delta = DIRECCION[p.tipo] * p.monto;
  const saldoDespues = p.saldoAntes + delta;
  tx.set(p.movRef, {
    tipo: p.tipo, rutaId: p.rutaId, monto: p.monto, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: p.fechaDia, descripcion: p.descripcion,
    creditoId: p.creditoId ?? null, clienteId: p.clienteId ?? null, creditoNuevoId: null,
    registradoPor: p.uid, estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: serverTimestamp(),
  });
  tx.update(p.rutaRef, { saldoActual: saldoDespues });
  const campo = CAMPO_RESUMEN[p.tipo]!;
  const contador = CONTADOR_RESUMEN[p.tipo]!;
  if (!p.resumenSnap.exists()) {
    tx.set(p.resumenRef, {
      rutaId: p.rutaId, fechaDia: p.fechaDia, ...RESUMEN_CERO,
      [campo]: p.monto, [contador]: 1,
      saldoInicioDia: p.saldoAntes, saldoFinDia: saldoDespues,
    });
  } else {
    tx.update(p.resumenRef, {
      [campo]: increment(p.monto), [contador]: increment(1), saldoFinDia: saldoDespues,
    });
  }
}

export async function registrarMovimientoCaja(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
  monto: number; descripcion: string; uid: string; zonaHoraria: string;
}): Promise<string> {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (!p.descripcion.trim()) throw new Error('La descripción es obligatoria');
  const fechaDia = hoyISO(p.zonaHoraria);
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${fechaDia}`);
  await runTransaction(db, async (tx) => {
    const [rutaSnap, resumenSnap] = [await tx.get(rutaRef), await tx.get(resumenRef)];
    if (!rutaSnap.exists()) throw new Error('La ruta no existe');
    const saldoAntes: number = rutaSnap.data().saldoActual;
    if ((p.tipo === 'GASTO' || p.tipo === 'RETIRO') && saldoAntes < p.monto) {
      throw new Error('La caja no tiene saldo suficiente');
    }
    escribirMovimientoEnTx(tx, {
      movRef, rutaRef, resumenRef, resumenSnap, rutaId: p.rutaId, fechaDia,
      tipo: p.tipo, monto: p.monto, descripcion: p.descripcion.trim(),
      saldoAntes, uid: p.uid,
    });
  });
  return movRef.id;
}
```

- [ ] **Step 5: Implementar `src/features/creditos/creditosSchema.ts`**

```ts
import { z } from 'zod';

export const nuevoCreditoSchema = z.object({
  montoPrestado: z.number().int().positive('El monto debe ser mayor a cero'),
  interesPct: z.number().min(0, 'El interés no puede ser negativo'),
  numCuotas: z.number().int().positive('Las cuotas deben ser al menos 1'),
  tipoCobro: z.enum(['DIARIO', 'SEMANAL', 'CADA_DOS_DIAS']),
  fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida'),
  observacion: z.string().trim().default(''),
});
export type NuevoCredito = z.infer<typeof nuevoCreditoSchema>;
```

- [ ] **Step 6: Implementar `src/features/creditos/creditosService.ts`**

```ts
import {
  collection, doc, getDocs, increment, orderBy, query, runTransaction, where, type Firestore,
} from 'firebase/firestore';
import { calcularCredito, fechaFinEstimada } from '../../utils/credito';
import { hoyISO } from '../../utils/fecha';
import type { Credito, EstadoCredito } from '../../types/models';
import { escribirMovimientoEnTx } from '../movimientos/movimientosService';
import type { NuevoCredito } from './creditosSchema';

const col = (db: Firestore, negocioId: string) => collection(db, 'negocios', negocioId, 'creditos');

export async function crearCredito(db: Firestore, p: {
  negocioId: string; rutaId: string; clienteId: string; nombreCliente: string;
  datos: NuevoCredito; uid: string; zonaHoraria: string;
}): Promise<string> {
  const { totalAPagar, valorCuota } = calcularCredito(
    p.datos.montoPrestado, p.datos.interesPct, p.datos.numCuotas);
  const fechaDia = hoyISO(p.zonaHoraria);
  const creditoRef = doc(col(db, p.negocioId));
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${fechaDia}`);
  const clienteRef = doc(db, 'negocios', p.negocioId, 'clientes', p.clienteId);

  await runTransaction(db, async (tx) => {
    const [rutaSnap, resumenSnap] = [await tx.get(rutaRef), await tx.get(resumenRef)];
    if (!rutaSnap.exists()) throw new Error('La ruta no existe');
    const saldoAntes: number = rutaSnap.data().saldoActual;
    if (saldoAntes < p.datos.montoPrestado) throw new Error('La caja no tiene saldo para este préstamo');
    tx.set(creditoRef, {
      rutaId: p.rutaId, clienteId: p.clienteId, nombreCliente: p.nombreCliente,
      montoPrestado: p.datos.montoPrestado, interesPct: p.datos.interesPct,
      totalAPagar, numCuotas: p.datos.numCuotas, valorCuota,
      tipoCobro: p.datos.tipoCobro, fechaInicio: p.datos.fechaInicio,
      fechaFinEstimada: fechaFinEstimada(p.datos.fechaInicio, p.datos.tipoCobro, p.datos.numCuotas),
      observacion: p.datos.observacion, estado: 'ACTIVO', totalAbonado: 0,
      saldoPendiente: totalAPagar, refinanciaDeId: null, saldoTransferido: null,
      dineroAdicional: null, refinanciadoPorId: null, creadoEn: Date.now(), creadoPor: p.uid,
    });
    escribirMovimientoEnTx(tx, {
      movRef, rutaRef, resumenRef, resumenSnap, rutaId: p.rutaId, fechaDia,
      tipo: 'DESEMBOLSO', monto: p.datos.montoPrestado, descripcion: 'Desembolso de crédito',
      saldoAntes, uid: p.uid, creditoId: creditoRef.id, clienteId: p.clienteId,
    });
    tx.update(clienteRef, { creditosActivos: increment(1) });
  });
  return creditoRef.id;
}

export async function abonarCredito(db: Firestore, p: {
  negocioId: string; creditoId: string; monto: number; uid: string; zonaHoraria: string;
}): Promise<void> {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El abono debe ser un entero positivo');
  const fechaDia = hoyISO(p.zonaHoraria);
  const creditoRef = doc(db, 'negocios', p.negocioId, 'creditos', p.creditoId);
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));

  await runTransaction(db, async (tx) => {
    const creditoSnap = await tx.get(creditoRef);
    if (!creditoSnap.exists()) throw new Error('El crédito no existe');
    const c = creditoSnap.data() as Credito;
    if (c.estado !== 'ACTIVO') throw new Error('El crédito no está activo');
    if (p.monto > c.saldoPendiente) throw new Error('El abono supera el saldo pendiente');
    const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', c.rutaId);
    const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${c.rutaId}_${fechaDia}`);
    const [rutaSnap, resumenSnap] = [await tx.get(rutaRef), await tx.get(resumenRef)];
    const saldoAntes: number = rutaSnap.data()!.saldoActual;

    escribirMovimientoEnTx(tx, {
      movRef, rutaRef, resumenRef, resumenSnap, rutaId: c.rutaId, fechaDia,
      tipo: 'ABONO', monto: p.monto, descripcion: 'Abono de cuota',
      saldoAntes, uid: p.uid, creditoId: p.creditoId, clienteId: c.clienteId,
    });
    const totalAbonado = c.totalAbonado + p.monto;
    const saldoPendiente = c.totalAPagar - totalAbonado;
    tx.update(creditoRef, {
      totalAbonado, saldoPendiente, estado: saldoPendiente === 0 ? 'PAGADO' : 'ACTIVO',
    });
    if (saldoPendiente === 0) {
      tx.update(doc(db, 'negocios', p.negocioId, 'clientes', c.clienteId),
        { creditosActivos: increment(-1) });
    }
  });
}

export async function listarCreditosPorRuta(
  db: Firestore, negocioId: string, rutaId: string, estado?: EstadoCredito,
): Promise<Credito[]> {
  const filtros = estado
    ? query(col(db, negocioId), where('rutaId', '==', rutaId), where('estado', '==', estado), orderBy('creadoEn', 'desc'))
    : query(col(db, negocioId), where('rutaId', '==', rutaId), orderBy('creadoEn', 'desc'));
  return (await getDocs(filtros)).docs.map((d) => ({ id: d.id, ...d.data() }) as Credito);
}

export async function listarCreditosDeCliente(
  db: Firestore, negocioId: string, clienteId: string,
): Promise<Credito[]> {
  const q = query(col(db, negocioId), where('clienteId', '==', clienteId));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }) as Credito);
}
```

- [ ] **Step 7: Verificar + commit**

Run: `npm run test:emulator -- caja.emulator`
Expected: PASS (2 tests, incluido el invariante contable)

Run: `npm run typecheck`
Expected: sin errores

```bash
git add -A
git commit -m "feat(caja,creditos): ledger transaccional con agregados, desembolso y abonos con TDD"
```

---

### Task 11: Verificación integral + README de desarrollo

**Files:**
- Create: `README.md`
- Modify: ninguno (solo si la verificación revela fallas)

**Interfaces:**
- Consumes: todo lo anterior

- [ ] **Step 1: Correr TODO**

Run: `npm run typecheck && npm --prefix functions run build`
Expected: sin errores

Run: `npm test`
Expected: PASS (solo unitarios)

Run: `npm run test:emulator`
Expected: PASS (unitarios + integración app)

Run: `npm run test:functions:emulator`
Expected: PASS (functions)

Si algo falla: arreglarlo ANTES de continuar y commitear el arreglo como `fix: <descripción>`.

- [ ] **Step 2: Escribir `README.md`**

```markdown
# HugoCobro

App móvil de cobros de microcréditos por rutas (multi-negocio). Expo/RN + Firebase.

## Desarrollo

- `npm start` — Expo dev server
- `npm test` — tests unitarios
- `npm run test:emulator` — integración app contra emuladores (auth+firestore)
- `npm run test:functions:emulator` — integración de Cloud Functions
- `npm run typecheck` — TypeScript

## Bootstrap de un entorno nuevo (orden obligatorio)

1. `node scripts/superadmin.mjs crear-superadmin <email> <clave>`
2. `node scripts/superadmin.mjs crear-negocio "<nombre>"` → copia el id
3. `node scripts/superadmin.mjs crear-admin <negocioId> <email> <clave> <nombre> <apellido>`
4. El admin entra a la app y crea supervisores/trabajadores/rutas.
5. Mensualidad: `node scripts/superadmin.mjs activar <negocioId> <monto> [dias] [referencia]`

Contra emulador, exportar antes: `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`,
`FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `GCLOUD_PROJECT=demo-hugocobro`.
En producción: `GOOGLE_APPLICATION_CREDENTIALS=<service-account.json>`.

NOTA: si cambias el rol de un usuario, sus claims cambian; el usuario debe
cerrar sesión y volver a entrar para que el token se refresque.

## Documentación

- Spec del esquema: `docs/superpowers/specs/2026-07-23-esquema-bd-cobros-design.md`
- Stack y convenciones: `docs/TECH_STACK.md`
- Planes: `docs/superpowers/plans/`
```

- [ ] **Step 3: Commit final de fase**

```bash
git add -A
git commit -m "docs: README de desarrollo y verificación integral de la fase 1"
```

---

## Agrupación en fases (para `progress.md`)

- **F1 Dominio:** Tasks 1-2 (scaffolding, tipos, utilidades puras)
- **F2 Infraestructura:** Tasks 3-4 (firebase, emuladores, reglas)
- **F3 Functions:** Tasks 5-7 (lógica pura, usuarios/suscripción, operaciones)
- **F4 Servicios:** Tasks 8-10 (auth, rutas/clientes, caja/créditos)
- **F5 Cierre:** Task 11 (verificación integral + README)

## Verificación end-to-end de la fase

1. `npm run typecheck && npm --prefix functions run build` — limpio.
2. `npm run test:emulator` y `npm run test:functions:emulator` — todo verde.
3. Smoke manual con emuladores (`npx firebase emulators:start` + script superadmin): bootstrap completo del README paso a paso, verificando en la UI del emulador (http://127.0.0.1:4000) que quedan: negocio con `activoHasta` (+30 días), admin con claims, y tras usar los servicios desde tests: movimientos VIGENTES, resumen del día y `saldoActual` cuadrado.
4. El invariante contable del spec §6 queda cubierto por el test de la Task 10 y el de anulación de la Task 7.

## Qué queda para la Fase 2 (plan aparte, tras ejecutar este)

Pantallas y navegación (login, tabs por rol, clientes, créditos+abono, caja, cuadre, resumen, admin de rutas/usuarios/permisos), hooks `onSnapshot` por feature, componentes UI con tokens, `app.config.js` + EAS, y pantalla de suspendido. La Fase 2 consume EXCLUSIVAMENTE las interfaces "Produces" de este plan.



