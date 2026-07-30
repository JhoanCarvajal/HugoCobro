# Modo solo-online Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hacer que HugoCobro opere SOLO con internet (fail-fast en toda escritura si no hay conexión), preservando el código offline (cola `pendientesStore` + `useSincronizacion`) íntegro y reversible tras un feature flag.

**Architecture:** Un flag único (`MODO_OFFLINE_HABILITADO` en `src/config/modo.ts`, nuevo) ramifica los call-sites de escritura (`registrar()` en `app/(tabs)/caja.tsx`, `cobrar()` en `app/credito/[id].tsx`) y la UI de sincronización (`BannerConexion`, tarjetas de fallidos, headers "sin sincronizar"). El fail-fast sale del gate de conectividad (`useConectividad`/NetInfo) — nunca de `await commit()`, que en el SDK web con caché en memoria no rechaza estando offline. `movimientosService.ts` no cambia: su familia `encolar*()` (batch con `increment()` de ruta+resumen+crédito) se reutiliza en ambos modos; solo cambia cómo el call-site consume `confirmado` (disparar-y-verificar vs. `await` bloqueante).

**Tech Stack:** Expo/React Native + TypeScript strict, Firebase Web SDK (Firestore, `writeBatch`), Zustand, Jest 29 + jest-expo + `@testing-library/react-native` v14 (API async), `@firebase/rules-unit-testing` contra el emulador Firestore.

**Spec:** `docs/superpowers/specs/2026-07-23-modo-solo-online-design.md` — leerlo antes de ejecutar.

## Global Constraints

- Flag único de verdad: `export const MODO_OFFLINE_HABILITADO = false;` en `src/config/modo.ts` (NUEVO). Revivir el offline = cambiar ese valor a `true`, en una sola línea.
- NO se tocan: reglas de Firestore (`firestore.rules`, incluida `resource==null` en `:126-128`), Cloud Functions ni el trigger `onMovimientoCreado`, los 7 listeners `onSnapshot` (`useCredito`, `useCreditosRuta`, `useMovimientosDia`, `useResumenDia`, `useAlertas`, `useRutas`, `useCuadreVigente`), el transporte `experimentalForceLongPolling` (`src/lib/firebase.ts`), ni el cuerpo de `encolar`/`encolarMovimientoCaja`/`encolarAbono` en `src/features/movimientos/movimientosService.ts:57-103`.
- El fail-fast viene del gate de conectividad (`useConectividad`, sobre NetInfo), nunca de un timeout sobre `await commit()` — evita el riesgo de doble escritura.
- Emulador Firestore en el puerto **8085** (`firebase emulators:exec --only firestore,auth --project demo-hugocobro`); las suites `.emulator.test.ts` se excluyen fuera del emulador (`jest.config.js: testPathIgnorePatterns`).
- TypeScript strict (`tsconfig.json: "strict": true`); sin `any`; código nuevo tipado explícito.
- Testing Library v14: **`await`** en `render(...)`, `renderHook(...)` y `fireEvent.*(...)` — API async, no opcional.
- No existe alias `@/` en este repo (ni en `tsconfig.json` ni en `jest.config.js`) — todos los imports son relativos; usa la misma convención (`../../src/...` desde `app/`, `../` desde `src/`) en código y en `jest.mock(...)`.
- Trampa de Jest: toda variable referenciada dentro de un `jest.mock(path, factory)` debe tener prefijo `mock` (p. ej. `mockEncolarMovimientoCaja`) o Jest lanza por el hoisting de `babel-plugin-jest-hoist`.
- Nada de `await import(...)` dinámico. Para testear ambos ramales del flag se usan **archivos de test separados**, cada uno con `jest.mock('<ruta-relativa-a-src/config/modo>', () => ({ MODO_OFFLINE_HABILITADO: <true|false> }))` — un valor estático por archivo.
- `src/stores/__tests__/pendientesStore.test.ts` debe seguir en verde sin cambios. `src/features/conexion/__tests__/useSincronizacion.test.tsx` debe seguir en verde (se le agrega un mock del flag en `true` para mantener su intención original).
- Commits: Conventional Commits en español, mensaje de una sola línea, sin cuerpo ni firma de co-autoría (estilo de los planes previos del repo).
- Comando de tests: `npx jest <ruta>` (o `npm test -- <patrón>`); typecheck: `npm run typecheck` (`tsc --noEmit`).

---

## Nota de diseño importante (léela antes de implementar)

El spec dice, en la sección "Gate de los botones": *"extender `deshabilitado={!conectado}` a los botones de GASTO, INGRESO y ABONO"*, presentándolo como un cambio de UI aparte del `if (MODO_OFFLINE_HABILITADO) {...} else {...}` de `registrar()`/`cobrar()`. Tomado literalmente y SIN condicionar por el flag, esa extensión rompería la decisión #4 del spec ("revivir el offline = poner el flag en `true`, una sola línea"): si el botón de GASTO queda deshabilitado sin conexión de forma incondicional, revivir el flag ya NO permitiría capturar GASTO/INGRESO/ABONO estando offline para encolarlos — que es exactamente el propósito de `pendientesStore`/`useSincronizacion`.

Este plan resuelve la tensión condicionando ese gate por el flag: `deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando}`. Con el flag en `false` (hoy) el efecto es idéntico al pedido por el spec (deshabilitado sin conexión). Con el flag en `true` (offline revivido) el botón NO se deshabilita por conectividad, preservando la captura offline intacta — igual que hoy. Los botones de INVERSION/RETIRO NO se tocan: ya tienen `deshabilitado={!conectado}` sin flag porque esas operaciones YA eran "online-required" antes de este cambio (no entran a `pendientesStore` ni en modo offline — comentario existente en `caja.tsx`), así que no hay tensión que resolver ahí.

---

### Task 1: Flag `src/config/modo.ts` + camino solo-online del ABONO en `app/credito/[id].tsx`

**Files:**
- Create: `src/config/modo.ts`
- Modify: `app/credito/[id].tsx:1-63` (imports, estado, `cobrar()`, botón "Cobrar")
- Test: `app/credito/__tests__/detalleCredito.test.tsx` (NUEVO, flag en `false`)
- Test: `app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx` (NUEVO, flag en `true`)

**Interfaces:**
- Consumes: `encolarAbono(db, p): { movId: string; confirmado: Promise<void> }` (existente, `src/features/movimientos/movimientosService.ts:86-103`, sin cambios); `useConectividad(): boolean` (existente).
- Produces: `export const MODO_OFFLINE_HABILITADO: boolean` en `src/config/modo.ts` — Tasks 2, 3 y 4 importan este mismo nombre/tipo.

- [ ] **Step 1: Crear el directorio y el flag**

Run: `mkdir -p /Users/jhoancarvajal/Documents/HugoCobro/src/config`

Crear `src/config/modo.ts`:

```ts
/**
 * Modo offline (cola de escritura + verificación diferida).
 * Deshabilitado (false): la app opera SOLO con internet; las escrituras exigen conexión.
 * Para revivir el offline: poner en true. Ver docs/PENDIENTES-FASE-2.md y
 * docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
 */
export const MODO_OFFLINE_HABILITADO = false;
```

- [ ] **Step 2: Escribir los tests que fallan (flag en `false`, comportamiento nuevo)**

Crear `app/credito/__tests__/detalleCredito.test.tsx`:

```tsx
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import DetalleCredito from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarAbono = jest.fn();
const mockListarAbonosDeCredito = jest.fn(() => Promise.resolve([]));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/creditos/useCredito', () => ({
  useCredito: () => ({ credito: CREDITO, cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarAbono: (...args: unknown[]) => mockEncolarAbono(...args),
  listarAbonosDeCredito: (...args: unknown[]) => mockListarAbonosDeCredito(...args),
}));

const CREDITO = {
  id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana', montoPrestado: 100000,
  interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000, tipoCobro: 'DIARIO',
  fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '', estado: 'ACTIVO',
  totalAbonado: 0, saldoPendiente: 100000, refinanciaDeId: null, saldoTransferido: null,
  dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarAbono.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('sin conexión no permite abonar', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  expect(queryByText('Cobrar a Ana')).toBeNull();
  expect(mockEncolarAbono).not.toHaveBeenCalled();
});

it('con conexión, cobrar hace await del commit y no encola en pendientesStore', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  expect(mockEncolarAbono).toHaveBeenCalledWith(expect.objectContaining({ monto: 5000 }));
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
  resolverConfirmado();
  await waitFor(() => expect(alertSpy).not.toHaveBeenCalled());
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, si el commit es rechazado, muestra el motivo', async () => {
  mockEncolarAbono.mockReturnValue({ movId: 'a2', confirmado: Promise.reject(new Error('saldo cambió')) });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('No se registró el abono', 'saldo cambió'));
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});
```

- [ ] **Step 3: Correr y ver fallar**

Run: `npx jest "app/credito/__tests__/detalleCredito.test.tsx"`
Expected: FAIL — `Cannot find module '../../../src/config/modo'` (el archivo aún no existe cuando Jest resuelve el mock) y, tras crearlo en el Step 1, FAIL porque `cobrar()` en `[id].tsx` todavía no reconoce el flag ni hace `await confirmado` (el mensaje "No se registró el abono" nunca se muestra, `pendientesStore` sigue recibiendo `agregar()`).

- [ ] **Step 4: Modificar `app/credito/[id].tsx` — import del flag**

Antes (líneas 1-22):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ModalAnular } from '../../src/components/ModalAnular';
import { ModalCobrar } from '../../src/components/ModalCobrar';
import { FormRefinanciar } from '../../src/components/FormRefinanciar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { useCredito } from '../../src/features/creditos/useCredito';
import { TIPOS_ANULABLES } from '../../src/features/movimientos/anulables';
import { encolarAbono, listarAbonosDeCredito } from '../../src/features/movimientos/movimientosService';
import { anularMovimiento, refinanciarCredito } from '../../src/features/operaciones/operacionesService';
import { db, functions } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import type { Movimiento } from '../../src/types/models';
import { theme } from '../../src/theme';
```

Después (se agrega una línea tras el import de `react-native`):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../../src/config/modo';
import { ModalAnular } from '../../src/components/ModalAnular';
import { ModalCobrar } from '../../src/components/ModalCobrar';
import { FormRefinanciar } from '../../src/components/FormRefinanciar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { useCredito } from '../../src/features/creditos/useCredito';
import { TIPOS_ANULABLES } from '../../src/features/movimientos/anulables';
import { encolarAbono, listarAbonosDeCredito } from '../../src/features/movimientos/movimientosService';
import { anularMovimiento, refinanciarCredito } from '../../src/features/operaciones/operacionesService';
import { db, functions } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import type { Movimiento } from '../../src/types/models';
import { theme } from '../../src/theme';
```

- [ ] **Step 5: Agregar el estado `cobrando`**

Antes (líneas 31-36):

```tsx
  const [abonos, setAbonos] = useState<Movimiento[]>([]);
  const [modal, setModal] = useState(false);
  const [refinanciando, setRefinanciando] = useState(false);
  const [guardandoRef, setGuardandoRef] = useState(false);
  const [anulandoAbono, setAnulandoAbono] = useState<Movimiento | null>(null);
  const pendientes = usePendientesStore((s) => s.pendientes);
```

Después:

```tsx
  const [abonos, setAbonos] = useState<Movimiento[]>([]);
  const [modal, setModal] = useState(false);
  const [refinanciando, setRefinanciando] = useState(false);
  const [guardandoRef, setGuardandoRef] = useState(false);
  const [anulandoAbono, setAnulandoAbono] = useState<Movimiento | null>(null);
  const [cobrando, setCobrando] = useState(false);
  const pendientes = usePendientesStore((s) => s.pendientes);
```

- [ ] **Step 6: Ramificar `cobrar()`**

Antes (líneas 49-63):

```tsx
  function cobrar(monto: number) {
    const { movId, confirmado } = encolarAbono(db, {
      negocioId: usuario!.negocioId!, credito: credito!, monto,
      uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
    });
    usePendientesStore.getState().agregar({
      movId, uid: usuario!.uid, tipo: 'ABONO', monto, etiqueta: `Abono ${credito!.nombreCliente}`,
      negocioId: usuario!.negocioId!, rutaId: credito!.rutaId, creditoId: credito!.id,
      capturadoEn: Date.now(),
    });
    confirmado
      .then(() => usePendientesStore.getState().retirar(movId))
      .catch(() => usePendientesStore.getState().marcarFallido(movId));
    setModal(false);
  }
```

Después:

```tsx
  async function cobrar(monto: number) {
    if (MODO_OFFLINE_HABILITADO) {
      const { movId, confirmado } = encolarAbono(db, {
        negocioId: usuario!.negocioId!, credito: credito!, monto,
        uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
      });
      usePendientesStore.getState().agregar({
        movId, uid: usuario!.uid, tipo: 'ABONO', monto, etiqueta: `Abono ${credito!.nombreCliente}`,
        negocioId: usuario!.negocioId!, rutaId: credito!.rutaId, creditoId: credito!.id,
        capturadoEn: Date.now(),
      });
      confirmado
        .then(() => usePendientesStore.getState().retirar(movId))
        .catch(() => usePendientesStore.getState().marcarFallido(movId));
      setModal(false);
      return;
    }
    // Modo solo-online: fail-fast por conectividad, sin pendientesStore.
    if (!conectado) {
      Alert.alert('Necesitas conexión', 'No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setModal(false);
    setCobrando(true);
    try {
      const { confirmado } = encolarAbono(db, {
        negocioId: usuario!.negocioId!, credito: credito!, monto,
        uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
      });
      await confirmado;
    } catch (e) {
      Alert.alert('No se registró el abono', (e as Error).message);
    } finally {
      setCobrando(false);
    }
  }
```

- [ ] **Step 7: Extender el gate del botón "Cobrar"**

Antes (líneas 103-104):

```tsx
        <Button titulo={`Cobrar (cuota ${formatearMoneda(credito.valorCuota)})`}
          onPress={() => setModal(true)} deshabilitado={credito.estado !== 'ACTIVO' || tope <= 0} />
```

Después:

```tsx
        <Button titulo={`Cobrar (cuota ${formatearMoneda(credito.valorCuota)})`}
          onPress={() => setModal(true)}
          deshabilitado={credito.estado !== 'ACTIVO' || tope <= 0 || (!MODO_OFFLINE_HABILITADO && !conectado) || cobrando} />
```

- [ ] **Step 8: Correr y ver pasar (flag en `false`)**

Run: `npx jest "app/credito/__tests__/detalleCredito.test.tsx"`
Expected: PASS — 3 tests verdes.

- [ ] **Step 9: Test de regresión — el camino offline sigue intacto con el flag en `true`**

Crear `app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx` (mismos mocks que el Step 2 salvo el flag y sin necesidad del spy de `Alert`):

```tsx
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import DetalleCredito from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarAbono = jest.fn();
const mockListarAbonosDeCredito = jest.fn(() => Promise.resolve([]));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/creditos/useCredito', () => ({
  useCredito: () => ({ credito: CREDITO, cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarAbono: (...args: unknown[]) => mockEncolarAbono(...args),
  listarAbonosDeCredito: (...args: unknown[]) => mockListarAbonosDeCredito(...args),
}));

const CREDITO = {
  id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana', montoPrestado: 100000,
  interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000, tipoCobro: 'DIARIO',
  fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '', estado: 'ACTIVO',
  totalAbonado: 0, saldoPendiente: 100000, refinanciaDeId: null, saldoTransferido: null,
  dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarAbono.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('con el flag en true, cobrar preserva el camino offline: agrega, encola y retira al confirmar', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  expect(mockEncolarAbono).toHaveBeenCalledWith(expect.objectContaining({ monto: 5000 }));
  expect(usePendientesStore.getState().pendientes).toEqual([
    expect.objectContaining({ movId: 'a1', estado: 'PENDIENTE', tipo: 'ABONO' }),
  ]);
  resolverConfirmado();
  await waitFor(() => expect(usePendientesStore.getState().pendientes).toHaveLength(0));
});

it('con el flag en true, el botón Cobrar no se deshabilita sin conexión (permite encolar offline)', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  expect(queryByText('Cobrar a Ana')).toBeTruthy();
});
```

- [ ] **Step 10: Correr y ver pasar**

Run: `npx jest "app/credito/__tests__/detalleCredito"`
Expected: PASS — 5 tests verdes (3 del Step 2 + 2 de este Step) en ambos archivos.

- [ ] **Step 11: Typecheck y commit**

Run: `npm run typecheck`
Expected: sin errores.

```bash
git add src/config/modo.ts app/credito/[id].tsx app/credito/__tests__/detalleCredito.test.tsx app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx
git commit -m "feat(credito): abono solo-online con fail-fast por conectividad tras flag"
```

---

### Task 2: Camino solo-online en `app/(tabs)/caja.tsx` (`registrar()`: GASTO/INGRESO/INVERSION/RETIRO)

**Files:**
- Modify: `app/(tabs)/caja.tsx:1-24` (import), `:40-44` (estado), `:52-71` (`registrar()`), `:105-112` (botones), `:137-138` (`ModalMovimiento`)
- Test: `app/(tabs)/__tests__/caja.test.tsx` (NUEVO, flag en `false`)
- Test: `app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx` (NUEVO, flag en `true`)

**Interfaces:**
- Consumes: `MODO_OFFLINE_HABILITADO: boolean` (Task 1); `encolarMovimientoCaja(db, p): { movId; confirmado }` (existente, sin cambios); `useConectividad(): boolean`.
- Produces: nada nuevo consumido por tareas siguientes (Task 3 reutiliza el mismo import ya agregado aquí).

- [ ] **Step 1: Crear el directorio de tests y escribir los tests que fallan**

Run: `mkdir -p "/Users/jhoancarvajal/Documents/HugoCobro/app/(tabs)/__tests__"`

Crear `app/(tabs)/__tests__/caja.test.tsx`:

```tsx
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import Caja from '../caja';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarMovimientoCaja = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => ({ rutas: [RUTA], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/useMovimientosDia', () => ({
  useMovimientosDia: () => ({ movimientos: [], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarMovimientoCaja: (...args: unknown[]) => mockEncolarMovimientoCaja(...args),
}));

const RUTA = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarMovimientoCaja.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useRutaStore.setState({ ruta: RUTA } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('sin conexión deshabilita Gasto e Ingreso y no encola', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('− Gasto'));
  expect(queryByText('Registrar gasto')).toBeNull();
  await fireEvent.press(getByText('+ Ingreso'));
  expect(queryByText('Registrar ingreso')).toBeNull();
  expect(mockEncolarMovimientoCaja).not.toHaveBeenCalled();
});

it('con conexión, registrar GASTO hace await del commit y no encola en pendientesStore', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({
    movId: 'm1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText, getByTestId, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('− Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(mockEncolarMovimientoCaja).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'GASTO', monto: 5000 }));
  expect(queryByText('Registrar gasto')).toBeNull();
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
  resolverConfirmado();
  await waitFor(() => expect(alertSpy).not.toHaveBeenCalled());
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, si el commit es rechazado, muestra el motivo', async () => {
  mockEncolarMovimientoCaja.mockReturnValue({
    movId: 'm2', confirmado: Promise.reject(new Error('saldo insuficiente en el servidor')),
  });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('+ Ingreso'));
  await fireEvent.changeText(getByTestId('descripcion'), 'venta');
  await fireEvent.changeText(getByTestId('money-input'), '3000');
  await fireEvent.press(getByText('Registrar'));
  await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('No se registró', 'saldo insuficiente en el servidor'));
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});
```

- [ ] **Step 2: Correr y ver fallar**

Run: `npx jest "app/(tabs)/__tests__/caja.test.tsx"`
Expected: FAIL — `Cannot find module '../../../src/config/modo'` (aún no existe la referencia en `caja.tsx`; tras crearla, el test de rechazo falla porque `registrar()` no hace `await confirmado` ni muestra el motivo).

- [ ] **Step 3: Modificar `app/(tabs)/caja.tsx` — import del flag**

Antes (líneas 1-4):

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { BannerConexion } from '../../src/components/BannerConexion';
```

Después:

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../../src/config/modo';
import { BannerConexion } from '../../src/components/BannerConexion';
```

- [ ] **Step 4: Agregar el estado `enviando`**

Antes (línea 40, dentro del cuerpo de `Caja()`):

```tsx
  const [modal, setModal] = useState<TipoCaja | null>(null);
```

Después:

```tsx
  const [modal, setModal] = useState<TipoCaja | null>(null);
  const [enviando, setEnviando] = useState(false);
```

- [ ] **Step 5: Ramificar `registrar()`**

Antes (líneas 52-71):

```tsx
  function registrar(tipo: TipoCaja, monto: number, descripcion: string) {
    if ((tipo === 'GASTO' || tipo === 'RETIRO') && monto > ruta!.saldoActual) {
      Alert.alert('Saldo insuficiente', 'El monto supera el saldo de la caja');
      return;
    }
    const { movId, confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
      tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
    if (tipo === 'GASTO' || tipo === 'INGRESO') {
      usePendientesStore.getState().agregar({ movId, uid: usuario!.uid, tipo, monto,
        etiqueta: `${TITULOS[tipo]}: ${descripcion}`,
        negocioId: usuario!.negocioId!, rutaId: ruta!.id, creditoId: null, capturadoEn: Date.now() });
      confirmado
        .then(() => usePendientesStore.getState().retirar(movId))
        .catch(() => usePendientesStore.getState().marcarFallido(movId));
    } else {
      // INVERSION/RETIRO no entran a pendientesStore (sin red de verificación): feedback directo si falla.
      void confirmado.catch(() => Alert.alert('No se registró', 'El movimiento no se guardó, intenta de nuevo'));
    }
    setModal(null);
  }
```

Después:

```tsx
  async function registrar(tipo: TipoCaja, monto: number, descripcion: string) {
    if ((tipo === 'GASTO' || tipo === 'RETIRO') && monto > ruta!.saldoActual) {
      Alert.alert('Saldo insuficiente', 'El monto supera el saldo de la caja');
      return;
    }
    if (MODO_OFFLINE_HABILITADO) {
      const { movId, confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
        tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
      if (tipo === 'GASTO' || tipo === 'INGRESO') {
        usePendientesStore.getState().agregar({ movId, uid: usuario!.uid, tipo, monto,
          etiqueta: `${TITULOS[tipo]}: ${descripcion}`,
          negocioId: usuario!.negocioId!, rutaId: ruta!.id, creditoId: null, capturadoEn: Date.now() });
        confirmado
          .then(() => usePendientesStore.getState().retirar(movId))
          .catch(() => usePendientesStore.getState().marcarFallido(movId));
      } else {
        // INVERSION/RETIRO no entran a pendientesStore (sin red de verificación): feedback directo si falla.
        void confirmado.catch(() => Alert.alert('No se registró', 'El movimiento no se guardó, intenta de nuevo'));
      }
      setModal(null);
      return;
    }
    // Modo solo-online: fail-fast por conectividad, sin pendientesStore.
    if (!conectado) {
      Alert.alert('Necesitas conexión', 'No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setModal(null);
    setEnviando(true);
    try {
      const { confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
        tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
      await confirmado;
    } catch (e) {
      Alert.alert('No se registró', (e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
```

- [ ] **Step 6: Extender el gate de los botones GASTO/INGRESO**

Antes (líneas 105-112):

```tsx
      <View style={s.botones}>
        <Button titulo="− Gasto" variante="peligro" onPress={() => setModal('GASTO')} />
        <Button titulo="+ Ingreso" onPress={() => setModal('INGRESO')} />
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="+ Inversión" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="− Retiro" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('RETIRO')} />)}
      </View>
```

Después:

```tsx
      <View style={s.botones}>
        <Button titulo="− Gasto" variante="peligro"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('GASTO')} />
        <Button titulo="+ Ingreso"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INGRESO')} />
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="+ Inversión" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="− Retiro" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('RETIRO')} />)}
      </View>
```

- [ ] **Step 7: `registrar()` ahora es async — ajustar el wiring de `ModalMovimiento`**

Antes (líneas 137-138):

```tsx
      <ModalMovimiento visible={modal !== null} titulo={modal ? TITULOS[modal] : ''}
        onRegistrar={(m, d) => modal && registrar(modal, m, d)} onCerrar={() => setModal(null)} />
```

Después:

```tsx
      <ModalMovimiento visible={modal !== null} titulo={modal ? TITULOS[modal] : ''}
        onRegistrar={(m, d) => { if (modal) void registrar(modal, m, d); }} onCerrar={() => setModal(null)} />
```

- [ ] **Step 8: Correr y ver pasar (flag en `false`)**

Run: `npx jest "app/(tabs)/__tests__/caja.test.tsx"`
Expected: PASS — 3 tests verdes.

- [ ] **Step 9: Test de regresión — el camino offline sigue intacto con el flag en `true`**

Crear `app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx`:

```tsx
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Caja from '../caja';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarMovimientoCaja = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => ({ rutas: [RUTA], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/useMovimientosDia', () => ({
  useMovimientosDia: () => ({ movimientos: [], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarMovimientoCaja: (...args: unknown[]) => mockEncolarMovimientoCaja(...args),
}));

const RUTA = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarMovimientoCaja.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useRutaStore.setState({ ruta: RUTA } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('con el flag en true, GASTO preserva el camino offline: agrega, encola y retira al confirmar', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({
    movId: 'm1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('− Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(usePendientesStore.getState().pendientes).toEqual([
    expect.objectContaining({ movId: 'm1', tipo: 'GASTO', estado: 'PENDIENTE' }),
  ]);
  resolverConfirmado();
  await waitFor(() => expect(usePendientesStore.getState().pendientes).toHaveLength(0));
});

it('con el flag en true, Gasto sigue habilitado sin conexión (permite encolar offline)', async () => {
  mockUseConectividad.mockReturnValue(false);
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm3', confirmado: new Promise<void>(() => {}) });
  const { getByText, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('− Gasto'));
  expect(queryByText('Registrar gasto')).toBeTruthy();
});
```

- [ ] **Step 10: Correr y ver pasar**

Run: `npx jest "app/(tabs)/__tests__/caja"`
Expected: PASS — 5 tests verdes (3 del Step 1 + 2 de este Step).

- [ ] **Step 11: Typecheck y commit**

Run: `npm run typecheck`
Expected: sin errores.

```bash
git add "app/(tabs)/caja.tsx" "app/(tabs)/__tests__/caja.test.tsx" "app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx"
git commit -m "feat(caja): registrar movimientos solo-online con fail-fast por conectividad"
```

---

### Task 3: `BannerConexion` + tarjetas de fallidos + headers "sin sincronizar" tras el flag

**Files:**
- Modify: `src/components/BannerConexion.tsx` (reescritura completa, ~34 líneas)
- Modify: `app/(tabs)/caja.tsx` (bloque de tarjetas "fallidos" y header "por sincronizar" — líneas aproximadas 114-122 tras la Task 2; ubicar por el texto exacto de abajo)
- Modify: `app/credito/[id].tsx` (header "abono(s) sin sincronizar" — líneas aproximadas 131-134 tras la Task 1; ubicar por el texto exacto de abajo)
- Test: `src/components/__tests__/BannerConexion.test.tsx` (NUEVO, flag en `false`)
- Test: `src/components/__tests__/BannerConexion.offlineHabilitado.test.tsx` (NUEVO, flag en `true`)
- Modify: `app/(tabs)/__tests__/caja.test.tsx` (agrega 1 test) y `app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx` (agrega 1 test) — de la Task 2
- Modify: `app/credito/__tests__/detalleCredito.test.tsx` (agrega 1 test) y `app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx` (agrega 1 test) — de la Task 1

**Interfaces:**
- Consumes: `MODO_OFFLINE_HABILITADO` (Task 1, ya importado en `caja.tsx`/`[id].tsx`; nuevo en `BannerConexion.tsx`).
- Produces: nada nuevo (cambio puramente de UI).

- [ ] **Step 1: Escribir los tests de `BannerConexion` que fallan (flag en `false`)**

Crear `src/components/__tests__/BannerConexion.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { BannerConexion } from '../BannerConexion';
import { usePendientesStore } from '../../stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);

jest.mock('../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../../features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  usePendientesStore.setState({ pendientes: [] });
});

it('sin conexión muestra el mensaje colapsado, sin contadores', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<BannerConexion />);
  expect(getByText('📴 Sin conexión — las operaciones están deshabilitadas')).toBeTruthy();
  expect(queryByText(/por sincronizar/)).toBeNull();
});

it('con conexión no muestra nada, aunque haya pendientes/fallidos en el store', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm1', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { queryByText } = await render(<BannerConexion />);
  expect(queryByText(/Sin conexión/)).toBeNull();
  expect(queryByText(/NO sincronizados/)).toBeNull();
});
```

- [ ] **Step 2: Correr y ver fallar**

Run: `npx jest "src/components/__tests__/BannerConexion.test.tsx"`
Expected: FAIL — `Cannot find module '../../config/modo'` y, tras el Step 3, el mensaje mostrado sin conexión sigue siendo `'📴 Sin conexión'` (sin el sufijo "— las operaciones están deshabilitadas").

- [ ] **Step 3: Reescribir `src/components/BannerConexion.tsx`**

Antes (archivo completo):

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { useConectividad } from '../features/conexion/useConectividad';
import { usePendientesStore } from '../stores/pendientesStore';
import { theme } from '../theme';

export function BannerConexion() {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE').length;
  const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO').length;
  if (fallidos > 0) return (
    <View style={[s.banner, { backgroundColor: theme.colors.peligro }]}>
      <Text style={s.texto}>⚠️ {fallidos} movimiento(s) NO sincronizados — revisar en Caja</Text>
    </View>
  );
  if (!conectado) return (
    <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
      <Text style={s.texto}>📴 Sin conexión{enCola ? ` — ${enCola} por sincronizar` : ''}</Text>
    </View>
  );
  return null;
}

const s = StyleSheet.create({
  banner: { padding: theme.spacing(2), alignItems: 'center' },
  texto: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: '600' },
});
```

Después:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../config/modo';
import { useConectividad } from '../features/conexion/useConectividad';
import { usePendientesStore } from '../stores/pendientesStore';
import { theme } from '../theme';

export function BannerConexion() {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);

  if (MODO_OFFLINE_HABILITADO) {
    const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE').length;
    const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO').length;
    if (fallidos > 0) return (
      <View style={[s.banner, { backgroundColor: theme.colors.peligro }]}>
        <Text style={s.texto}>⚠️ {fallidos} movimiento(s) NO sincronizados — revisar en Caja</Text>
      </View>
    );
    if (!conectado) return (
      <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
        <Text style={s.texto}>📴 Sin conexión{enCola ? ` — ${enCola} por sincronizar` : ''}</Text>
      </View>
    );
    return null;
  }

  // Modo solo-online: sin contadores de pendientes/fallidos (no existen en este modo).
  if (!conectado) return (
    <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
      <Text style={s.texto}>📴 Sin conexión — las operaciones están deshabilitadas</Text>
    </View>
  );
  return null;
}

const s = StyleSheet.create({
  banner: { padding: theme.spacing(2), alignItems: 'center' },
  texto: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: '600' },
});
```

- [ ] **Step 4: Correr y ver pasar (flag en `false`)**

Run: `npx jest "src/components/__tests__/BannerConexion.test.tsx"`
Expected: PASS — 2 tests verdes.

- [ ] **Step 5: Test de regresión del banner — comportamiento preservado con el flag en `true`**

Crear `src/components/__tests__/BannerConexion.offlineHabilitado.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { BannerConexion } from '../BannerConexion';
import { usePendientesStore } from '../../stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);

jest.mock('../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../../features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));

const pendiente = (estado: 'PENDIENTE' | 'FALLIDO') => ({
  movId: 'm1', uid: 'u1', tipo: 'GASTO' as const, monto: 100, etiqueta: 'x',
  negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado,
});

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  usePendientesStore.setState({ pendientes: [] });
});

it('con fallidos, muestra el banner rojo con el contador', async () => {
  usePendientesStore.setState({ pendientes: [pendiente('FALLIDO')] });
  const { getByText } = await render(<BannerConexion />);
  expect(getByText('⚠️ 1 movimiento(s) NO sincronizados — revisar en Caja')).toBeTruthy();
});

it('sin conexión y con pendientes en cola, muestra el banner ámbar con el contador', async () => {
  mockUseConectividad.mockReturnValue(false);
  usePendientesStore.setState({ pendientes: [pendiente('PENDIENTE')] });
  const { getByText } = await render(<BannerConexion />);
  expect(getByText('📴 Sin conexión — 1 por sincronizar')).toBeTruthy();
});
```

- [ ] **Step 6: Correr y ver pasar**

Run: `npx jest "src/components/__tests__/BannerConexion"`
Expected: PASS — 4 tests verdes.

- [ ] **Step 7: Gatear las tarjetas de "fallidos" y el header "por sincronizar" en `caja.tsx`**

Antes:

```tsx
      {fallidos.map((f) => (
        <Card key={f.movId} style={s.fallido}>
          <Text style={s.fallidoTexto}>⚠️ {f.etiqueta} — {formatearMoneda(f.monto)} NO se sincronizó</Text>
          <Button titulo={f.tipo === 'ABONO' ? 'Ir al crédito' : 'Reintentar'} onPress={() => reintentar(f.movId)} />
        </Card>
      ))}
      <Text style={s.subtitulo}>Movimientos de hoy</Text>
      <FlatList data={movimientos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={enCola.length ? <Text style={s.pendiente}>🕓 {enCola.length} por sincronizar</Text> : null}
```

Después:

```tsx
      {MODO_OFFLINE_HABILITADO && fallidos.map((f) => (
        <Card key={f.movId} style={s.fallido}>
          <Text style={s.fallidoTexto}>⚠️ {f.etiqueta} — {formatearMoneda(f.monto)} NO se sincronizó</Text>
          <Button titulo={f.tipo === 'ABONO' ? 'Ir al crédito' : 'Reintentar'} onPress={() => reintentar(f.movId)} />
        </Card>
      ))}
      <Text style={s.subtitulo}>Movimientos de hoy</Text>
      <FlatList data={movimientos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={MODO_OFFLINE_HABILITADO && enCola.length ? <Text style={s.pendiente}>🕓 {enCola.length} por sincronizar</Text> : null}
```

- [ ] **Step 8: Gatear el header "abono(s) sin sincronizar" en `app/credito/[id].tsx`**

Antes:

```tsx
      <Text style={s.subtitulo}>Abonos</Text>
      <FlatList data={abonos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={pendientesDeEste.length ? (
          <Text style={s.pendiente}>🕓 {pendientesDeEste.length} abono(s) sin sincronizar</Text>) : null}
```

Después:

```tsx
      <Text style={s.subtitulo}>Abonos</Text>
      <FlatList data={abonos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={MODO_OFFLINE_HABILITADO && pendientesDeEste.length ? (
          <Text style={s.pendiente}>🕓 {pendientesDeEste.length} abono(s) sin sincronizar</Text>) : null}
```

- [ ] **Step 9: Agregar un test defensivo en cada archivo de Caja probando que el gate de UI funciona aunque hubiera datos en `pendientesStore`**

Agregar a `app/(tabs)/__tests__/caja.test.tsx` (flag `false`), al final del archivo:

```tsx
it('con el flag en false, un FALLIDO forzado en el store no muestra la tarjeta ni el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm9', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { queryByText } = await render(<Caja />);
  expect(queryByText(/NO se sincronizó/)).toBeNull();
  expect(queryByText(/por sincronizar/)).toBeNull();
});
```

Agregar a `app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx` (flag `true`), al final del archivo:

```tsx
it('con el flag en true, un FALLIDO en el store muestra la tarjeta y el botón Reintentar', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm9', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'Registrar gasto: x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { getByText } = await render(<Caja />);
  expect(getByText(/NO se sincronizó/)).toBeTruthy();
  expect(getByText('Reintentar')).toBeTruthy();
});
```

Agregar a `app/credito/__tests__/detalleCredito.test.tsx` (flag `false`), al final del archivo:

```tsx
it('con el flag en false, un pendiente forzado del mismo crédito no muestra el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'p9', uid: 'u1', tipo: 'ABONO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1, estado: 'PENDIENTE' }],
  });
  const { queryByText } = await render(<DetalleCredito />);
  expect(queryByText(/sin sincronizar/)).toBeNull();
});
```

Agregar a `app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx` (flag `true`), al final del archivo:

```tsx
it('con el flag en true, un pendiente del mismo crédito muestra el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'p9', uid: 'u1', tipo: 'ABONO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1, estado: 'PENDIENTE' }],
  });
  const { getByText } = await render(<DetalleCredito />);
  expect(getByText('🕓 1 abono(s) sin sincronizar')).toBeTruthy();
});
```

- [ ] **Step 10: Correr y ver pasar todo**

Run: `npx jest "src/components/__tests__/BannerConexion" "app/(tabs)/__tests__/caja" "app/credito/__tests__/detalleCredito"`
Expected: PASS — todos los tests de las Tasks 1, 2 y 3 verdes (14 tests).

- [ ] **Step 11: Typecheck y commit**

Run: `npm run typecheck`
Expected: sin errores.

```bash
git add src/components/BannerConexion.tsx "app/(tabs)/caja.tsx" app/credito/\[id\].tsx src/components/__tests__/BannerConexion.test.tsx src/components/__tests__/BannerConexion.offlineHabilitado.test.tsx "app/(tabs)/__tests__/caja.test.tsx" "app/(tabs)/__tests__/caja.offlineHabilitado.test.tsx" app/credito/__tests__/detalleCredito.test.tsx app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx
git commit -m "feat(ui): banner y tarjetas de sincronización colapsan tras el flag solo-online"
```

---

### Task 4: `useSincronizacion` early-return + encabezados de preservación

**Files:**
- Modify: `src/features/conexion/useSincronizacion.ts` (encabezado + import del flag + early-return)
- Modify: `src/stores/pendientesStore.ts:1` (solo encabezado, sin lógica)
- Modify: `src/features/conexion/__tests__/useSincronizacion.test.tsx` (agrega el mock del flag en `true`)
- Test: `src/features/conexion/__tests__/useSincronizacion.offlineDeshabilitado.test.tsx` (NUEVO, flag en `false`)

**Interfaces:**
- Consumes: `MODO_OFFLINE_HABILITADO` (Task 1).
- Produces: nada nuevo (comportamiento interno de un hook ya montado en `app/(tabs)/_layout.tsx:9`, sin cambios en esa firma `useSincronizacion(): void`).

- [ ] **Step 1: Blindar el test existente para que siga probando el comportamiento offline (flag en `true`)**

Antes (líneas 1-16 de `src/features/conexion/__tests__/useSincronizacion.test.tsx`):

```tsx
import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';
import { useSessionStore } from '../../../stores/sessionStore';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: jest.fn(() => Promise.resolve()),
  getDocFromServer: jest.fn((ref: { id: string }) => {
    if (ref.id === 'm-ajeno' || ref.id === 'm-error') return Promise.reject(new Error('permission-denied'));
    return Promise.resolve({ exists: () => ref.id !== 'm-perdido' });
  }),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));
```

Después (se agrega una línea):

```tsx
import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';
import { useSessionStore } from '../../../stores/sessionStore';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: jest.fn(() => Promise.resolve()),
  getDocFromServer: jest.fn((ref: { id: string }) => {
    if (ref.id === 'm-ajeno' || ref.id === 'm-error') return Promise.reject(new Error('permission-denied'));
    return Promise.resolve({ exists: () => ref.id !== 'm-perdido' });
  }),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));
```

(El resto del archivo — los 2 `it(...)` existentes — no cambia.)

- [ ] **Step 2: Escribir el test que falla para el flag en `false`**

Crear `src/features/conexion/__tests__/useSincronizacion.offlineDeshabilitado.test.tsx`:

```tsx
import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';
import { useSessionStore } from '../../../stores/sessionStore';

const mockWaitForPendingWrites = jest.fn(() => Promise.resolve());
const mockGetDocFromServer = jest.fn(() => Promise.resolve({ exists: () => true }));

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: () => mockWaitForPendingWrites(),
  getDocFromServer: (ref: { id: string }) => mockGetDocFromServer(ref),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));

const p = (movId: string) => ({ movId, uid: 'u1', tipo: 'ABONO' as const, monto: 5000, etiqueta: 'Abono',
  negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1 });

beforeEach(() => {
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({ usuario: { uid: 'u1' } as never });
  mockWaitForPendingWrites.mockClear();
  mockGetDocFromServer.mockClear();
});

it('con el flag en false, no verifica nada: los pendientes quedan intactos', async () => {
  usePendientesStore.getState().agregar(p('m-ok'));
  await renderHook(() => useSincronizacion());
  await waitFor(() => {
    expect(usePendientesStore.getState().pendientes).toHaveLength(1);
    expect(usePendientesStore.getState().pendientes[0]).toMatchObject({ movId: 'm-ok', estado: 'PENDIENTE' });
  });
  expect(mockWaitForPendingWrites).not.toHaveBeenCalled();
  expect(mockGetDocFromServer).not.toHaveBeenCalled();
});
```

- [ ] **Step 3: Correr y ver fallar**

Run: `npx jest "src/features/conexion/__tests__/useSincronizacion"`
Expected: FAIL en `useSincronizacion.test.tsx` (no existe `../../../config/modo`) y en `useSincronizacion.offlineDeshabilitado.test.tsx` (el hook actual siempre ejecuta la verificación: `mockWaitForPendingWrites` termina llamado).

- [ ] **Step 4: Modificar `src/features/conexion/useSincronizacion.ts`**

Antes (archivo completo):

```ts
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect, useRef } from 'react';
import { db } from '../../lib/firebase';
import { usePendientesStore } from '../../stores/pendientesStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useConectividad } from './useConectividad';

export function useSincronizacion(): void {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const uidActual = useSessionStore((s) => s.usuario?.uid);
  const verificando = useRef(false);

  useEffect(() => {
    if (!conectado || verificando.current || !uidActual) return;
    const porVerificar = pendientes.filter((p) => p.estado === 'PENDIENTE' && p.uid === uidActual);
    if (!porVerificar.length) return;
    verificando.current = true;
    (async () => {
      try {
        await waitForPendingWrites(db); // la cola del SDK ya drenó
        for (const p of porVerificar) {
          try {
            const snap = await getDocFromServer(doc(db, 'negocios', p.negocioId, 'movimientos', p.movId));
            if (snap.exists()) usePendientesStore.getState().retirar(p.movId);
            else usePendientesStore.getState().marcarFallido(p.movId); // rechazado por reglas
          } catch {
            // getDocFromServer lanzó (red/permiso): se deja PENDIENTE y se reintenta en la próxima verificación
          }
        }
      } finally {
        verificando.current = false;
      }
    })().catch(() => {
      // no debe romper el ciclo de render; se reintentará en la próxima verificación
    });
  }, [conectado, pendientes, uidActual]);
}
```

Después:

```ts
// Parte del modo offline (deshabilitado por MODO_OFFLINE_HABILITADO). No se usa en producción
// hoy; ver docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect, useRef } from 'react';
import { MODO_OFFLINE_HABILITADO } from '../../config/modo';
import { db } from '../../lib/firebase';
import { usePendientesStore } from '../../stores/pendientesStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useConectividad } from './useConectividad';

export function useSincronizacion(): void {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const uidActual = useSessionStore((s) => s.usuario?.uid);
  const verificando = useRef(false);

  useEffect(() => {
    if (!MODO_OFFLINE_HABILITADO) return;
    if (!conectado || verificando.current || !uidActual) return;
    const porVerificar = pendientes.filter((p) => p.estado === 'PENDIENTE' && p.uid === uidActual);
    if (!porVerificar.length) return;
    verificando.current = true;
    (async () => {
      try {
        await waitForPendingWrites(db); // la cola del SDK ya drenó
        for (const p of porVerificar) {
          try {
            const snap = await getDocFromServer(doc(db, 'negocios', p.negocioId, 'movimientos', p.movId));
            if (snap.exists()) usePendientesStore.getState().retirar(p.movId);
            else usePendientesStore.getState().marcarFallido(p.movId); // rechazado por reglas
          } catch {
            // getDocFromServer lanzó (red/permiso): se deja PENDIENTE y se reintenta en la próxima verificación
          }
        }
      } finally {
        verificando.current = false;
      }
    })().catch(() => {
      // no debe romper el ciclo de render; se reintentará en la próxima verificación
    });
  }, [conectado, pendientes, uidActual]);
}
```

- [ ] **Step 5: Agregar el encabezado a `src/stores/pendientesStore.ts`**

Antes (líneas 1-4):

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Pendiente {
```

Después:

```ts
// Parte del modo offline (deshabilitado por MODO_OFFLINE_HABILITADO). No se usa en producción
// hoy; ver docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Pendiente {
```

(El resto de `pendientesStore.ts` — `agregar`/`retirar`/`marcarFallido`/`montoPendienteDeCredito` — no cambia; `src/stores/__tests__/pendientesStore.test.ts` sigue verde sin tocarlo.)

- [ ] **Step 6: Correr y ver pasar**

Run: `npx jest "src/features/conexion/__tests__/useSincronizacion" "src/stores/__tests__/pendientesStore.test.ts"`
Expected: PASS — los 2 tests originales de `useSincronizacion.test.tsx` (ahora con el flag mockeado en `true`), el nuevo test de `useSincronizacion.offlineDeshabilitado.test.tsx`, y los 2 tests de `pendientesStore.test.ts` intactos.

- [ ] **Step 7: Typecheck y commit**

Run: `npm run typecheck`
Expected: sin errores.

```bash
git add src/features/conexion/useSincronizacion.ts src/stores/pendientesStore.ts src/features/conexion/__tests__/useSincronizacion.test.tsx src/features/conexion/__tests__/useSincronizacion.offlineDeshabilitado.test.tsx
git commit -m "feat(conexion): useSincronizacion no opera con el modo offline deshabilitado"
```

---

### Task 5: Regresión de "Necesitas conexión" en `FormCliente` (crear/editar cliente)

**Nota de hallazgo:** al leer `src/components/FormCliente.tsx:53-54`, el mensaje `{!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}` y el gate `deshabilitado={!p.conectado}` en el botón "Guardar" **ya existen**, idénticos al patrón de `FormRefinanciar.tsx:60-61`. `app/cliente/nuevo.tsx` y `app/cliente/[id].tsx` ya pasan `conectado={useConectividad()}` real a `FormCliente`. Esta operación (crear/editar cliente) es "ya-online" por diseño (no se ramifica por `MODO_OFFLINE_HABILITADO`: siempre requiere red, con o sin el flag) y ya cumple el punto del spec. **No hay gap de código que cerrar** — esta tarea agrega la cobertura de test que faltaba (no existía `FormCliente.test.tsx`) para fijar el comportamiento y prevenir regresiones futuras.

**Files:**
- Test: `src/components/__tests__/FormCliente.test.tsx` (NUEVO)
- Modify: ninguno en `src/components/FormCliente.tsx` (0 líneas — ya correcto)

**Interfaces:**
- Consumes: `FormCliente(p: { inicial?: Cliente; conectado: boolean; guardando: boolean; onGuardar: (datos: NuevoCliente, activo: boolean) => void })` (existente, sin cambios).
- Produces: nada nuevo.

- [ ] **Step 1: Escribir el test**

Crear `src/components/__tests__/FormCliente.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormCliente } from '../FormCliente';

it('sin conexión muestra "Necesitas conexión" y no permite guardar', async () => {
  const onGuardar = jest.fn();
  const { getByText } = await render(
    <FormCliente conectado={false} guardando={false} onGuardar={onGuardar} />);
  expect(getByText('Necesitas conexión')).toBeTruthy();
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).not.toHaveBeenCalled();
});

it('con conexión no muestra el aviso y permite guardar', async () => {
  const onGuardar = jest.fn();
  const { getByTestId, getByText, queryByText } = await render(
    <FormCliente conectado guardando={false} onGuardar={onGuardar} />);
  expect(queryByText('Necesitas conexión')).toBeNull();
  await fireEvent.changeText(getByTestId('nombre'), 'Ana');
  await fireEvent.changeText(getByTestId('apellido'), 'Diaz');
  await fireEvent.changeText(getByTestId('documento'), '123');
  await fireEvent.changeText(getByTestId('direccionCasa'), 'Calle 1');
  await fireEvent.changeText(getByTestId('telefono'), '3000000000');
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).toHaveBeenCalled();
});
```

- [ ] **Step 2: Correr — se espera que ya pasen (no hay implementación pendiente)**

Run: `npx jest "src/components/__tests__/FormCliente.test.tsx"`
Expected: PASS — 2 tests verdes, sin haber tocado `FormCliente.tsx`. Esto confirma el hallazgo: el gap del spec para este componente ya estaba cerrado.

- [ ] **Step 3: Commit**

```bash
git add src/components/__tests__/FormCliente.test.tsx
git commit -m "test(clientes): fija el gate \"Necesitas conexión\" en FormCliente"
```

---

### Task 6: Documentación — `docs/PENDIENTES-FASE-2.md`

**Files:**
- Modify: `docs/PENDIENTES-FASE-2.md` (se agrega una sección nueva al final del archivo)

**Interfaces:**
- Consumes: nada de código.
- Produces: nada consumido por otras tareas (es la última).

- [ ] **Step 1: Agregar la sección de decisión y revival**

Al final de `docs/PENDIENTES-FASE-2.md` (después de su última línea actual), agregar:

```markdown

## Modo solo-online (2026-07-23) — decisión y cómo revivir el offline

Decisión: la app opera **solo con internet** por ahora (`MODO_OFFLINE_HABILITADO = false` en
`src/config/modo.ts`). El código offline (cola de escritura + verificación diferida) no se
elimina: queda preservado, tipado y con sus tests verdes tras el flag. Motivo y diseño completo
en `docs/superpowers/specs/2026-07-23-modo-solo-online-design.md`; plan de implementación en
`docs/superpowers/plans/2026-07-23-modo-solo-online.md`.

Cómo revivir el offline:
1. Poner `MODO_OFFLINE_HABILITADO = true` en `src/config/modo.ts`.
2. (Opcional, para offline persistente real entre reinicios de la app) migrar a
   `@react-native-firebase` con `persistentLocalCache` — ver nota existente arriba sobre caché
   offline persistente.
```

- [ ] **Step 2: Verificar que el archivo sigue siendo Markdown válido**

Run: `python3 -c "print(open('/Users/jhoancarvajal/Documents/HugoCobro/docs/PENDIENTES-FASE-2.md').read()[-800:])"`
Expected: se ve la nueva sección al final, sin errores de lectura.

- [ ] **Step 3: Commit**

```bash
git add docs/PENDIENTES-FASE-2.md
git commit -m "docs: documentar la decisión de modo solo-online y cómo revivir el offline"
```

---

## Verificación final (tras las 6 tareas)

- [ ] Correr toda la suite unitaria: `npm test` → Expected: PASS (incluye los tests nuevos/modificados de las Tasks 1-5; `pendientesStore.test.ts` y `useSincronizacion.test.tsx` en verde).
- [ ] Correr el typecheck completo: `npm run typecheck` → Expected: sin errores.
- [ ] Correr la suite de emulador (invariantes online, sin tocar): `npm run test:emulator -- caja.emulator` → Expected: PASS, sin cambios respecto a antes del plan (confirma que `movimientosService.ts` no se tocó).
- [ ] Lectura manual: `grep -rn "MODO_OFFLINE_HABILITADO" src app` debe mostrar exactamente: la definición en `src/config/modo.ts`, y los usos en `app/(tabs)/caja.tsx`, `app/credito/[id].tsx`, `src/components/BannerConexion.tsx`, `src/features/conexion/useSincronizacion.ts`.
