# Corrección Grupo Alto/Crítico — Plan de Implementación

> **Para trabajadores agénticos:** SUB-SKILL REQUERIDA: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan sintaxis de checkbox (`- [ ]`) para seguimiento.

**Goal:** Corregir los 5 hallazgos Alto/Crítico accionables de las auditorías `docs/auditoria-2026-07-30-*.md` (BUG-01, BUG-02, BUG-03, BUG-04, LOG-01), cada uno con test que reproduce el fallo antes del fix.

**Architecture:** App Expo/React Native + TypeScript sobre Firebase. Todos los fixes viven en la capa de UI/hooks del cliente y se prueban con `@testing-library/react-native` mockeando Firebase (sin emulador). Un hallazgo (LOG-04) queda **fuera de alcance** por decisión del usuario (ver §Fuera de alcance).

**Tech Stack:** Expo Router, React 18, Zustand (stores), Firebase Web SDK (`onSnapshot`/`doc`/`collection`), Jest + `@testing-library/react-native`.

## Global Constraints

- **Modo de producción actual:** solo-online. `MODO_OFFLINE_HABILITADO = false` (`src/config/modo.ts`). Los tests mockean este flag a `false`.
- **Comando de test unitario/pantalla:** `npm test -- <ruta>` (ejecuta `jest <ruta>`, mockea Firebase, NO requiere emulador).
- **Typecheck:** `npm run typecheck` (`tsc --noEmit`) debe pasar tras cada tarea.
- **Roles del sistema:** `'admin' | 'superadmin' | 'supervisor' | 'trabajador'`. `admin`/`superadmin` tienen todos los permisos (`src/features/auth/permisos.ts:7`).
- **Caracteres exactos en labels:** los botones "− Gasto", "− Retiro" usan el signo menos U+2212 (`−`), NO el guion ASCII. Reprodúcelo idéntico en `getByText(...)`.
- **Trabajo en rama:** ejecutar sobre una rama `fix/grupo-alto-critico` (no sobre la rama por defecto). Un commit por tarea.
- **Idioma:** código, mensajes de UI y de commit en español, con acentos correctos.

---

## File Structure

| Archivo | Responsabilidad | Acción |
|---|---|---|
| `src/features/clientes/useCliente.ts` | Hook: suscripción en vivo a UN documento de cliente por id (patrón espejo de `useCredito`) | Crear (Tarea 1) |
| `app/cliente/[id].tsx` | Pantalla editar cliente: resolver el cliente por documento directo, con estados cargando/no-encontrado/ok | Modificar (Tarea 1) |
| `app/cliente/__tests__/editarCliente.test.tsx` | Tests de la pantalla editar cliente | Crear (Tarea 1) |
| `app/(tabs)/caja.tsx` | Pantalla Caja: gating de Inversión/Retiro durante envío | Modificar (Tarea 2) |
| `app/(tabs)/__tests__/caja.test.tsx` | Añadir test de gating de Inversión/Retiro | Modificar (Tarea 2) |
| `app/credito/[id].tsx` | Detalle de crédito: refrescar abonos tras cobrar online | Modificar (Tarea 3) |
| `app/credito/__tests__/detalleCredito.test.tsx` | Añadir test de refetch de abonos | Modificar (Tarea 3) |
| `app/(tabs)/cuadre.tsx` | Cuadre: restringir cierre/efectivo-esperado al día en curso | Modificar (Tarea 4) |
| `app/(tabs)/__tests__/cuadre.test.tsx` | Tests de la pantalla Cuadre | Crear (Tarea 4) |
| `src/features/rutas/visibilidadSelector.ts` | Helper puro: ¿mostrar la pestaña "Rutas" según rol y nº de rutas? | Crear (Tarea 5) |
| `app/(tabs)/_layout.tsx` | Layout de tabs: exponer "Rutas" al trabajador multi-ruta | Modificar (Tarea 5) |
| `src/features/rutas/__tests__/visibilidadSelector.test.ts` | Tests del helper | Crear (Tarea 5) |

---

### Task 1: BUG-01 (Crítico) — `cliente/[id]` no resuelve el cliente por documento directo

**Contexto del fallo:** `app/cliente/[id].tsx` obtiene el cliente con `useClientesRuta(ruta?.id).find(c => c.id === id)`. Si el cliente no pertenece a la ruta seleccionada (o no hay ruta), `find` devuelve `undefined` y la pantalla hace `return null` → pantalla en blanco permanente, sin botón para volver. Fix: suscribirse al documento del cliente por su id (patrón `useCredito`), con estados de carga y no-encontrado.

**Files:**
- Create: `src/features/clientes/useCliente.ts`
- Create: `app/cliente/__tests__/editarCliente.test.tsx`
- Modify: `app/cliente/[id].tsx` (reemplazar líneas 19, 22-24 y el bloque de returns tempranos)

**Interfaces:**
- Produces: `useCliente(clienteId: string | null): { cliente: Cliente | null; cargando: boolean }`

- [ ] **Step 1: Escribir el hook (aún sin usar) para poder importarlo desde el test**

Create `src/features/clientes/useCliente.ts`:

```typescript
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Cliente } from '../../types/models';

export function useCliente(clienteId: string | null): { cliente: Cliente | null; cargando: boolean } {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !clienteId) { setCliente(null); setCargando(false); return; }
    return onSnapshot(doc(db, 'negocios', negocioId, 'clientes', clienteId), (snap) => {
      setCliente(snap.exists() ? ({ id: snap.id, ...snap.data() } as Cliente) : null);
      setCargando(false);
    });
  }, [negocioId, clienteId]);
  return { cliente, cargando };
}
```

- [ ] **Step 2: Escribir los tests de la pantalla (fallan)**

Create `app/cliente/__tests__/editarCliente.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import EditarCliente from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseCliente = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'cl1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {} }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../src/features/clientes/useCliente', () => ({ useCliente: () => mockUseCliente() }));

const mockCliente = {
  id: 'cl1', nombre: 'Ana', apellido: 'Gómez', rutaId: 'rX', activo: true,
  creditosActivos: 0, creadoEn: 1, creadoPor: 'a',
} as never;

beforeEach(() => {
  mockUseCliente.mockReset();
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('cliente inexistente muestra "Volver" en vez de pantalla en blanco', () => {
  mockUseCliente.mockReturnValue({ cliente: null, cargando: false });
  const { getByText } = render(<EditarCliente />);
  expect(getByText('No se encontró el cliente.')).toBeTruthy();
  expect(getByText('Volver')).toBeTruthy();
});

it('renderiza el cliente aunque no esté en la ruta seleccionada', () => {
  mockUseCliente.mockReturnValue({ cliente: mockCliente, cargando: false });
  const { getByText } = render(<EditarCliente />);
  expect(getByText('+ Nuevo crédito para este cliente')).toBeTruthy();
});
```

- [ ] **Step 3: Correr los tests y verificar que fallan**

Run: `npm test -- app/cliente/__tests__/editarCliente.test.tsx`
Expected: FAIL — la pantalla actual usa `useClientesRuta` (no `useCliente`) y hace `return null` cuando el cliente no está en la ruta, así que "No se encontró el cliente." no existe.

- [ ] **Step 4: Modificar la pantalla para usar `useCliente` con estados**

En `app/cliente/[id].tsx`:

1. En los imports de `react-native`, añade `ActivityIndicator` y `Text`:
```tsx
import { ActivityIndicator, Alert, Text, View } from 'react-native';
```
2. Elimina el import `import { useClientesRuta } from '../../src/features/clientes/useClientesRuta';` y el import `import { useRutaStore } from '../../src/stores/rutaStore';`.
3. Añade `import { useCliente } from '../../src/features/clientes/useCliente';`.
4. Reemplaza el cuerpo desde la línea del `ruta` hasta el `if (!cliente ...) return null;` por:

```tsx
  const usuario = useSessionStore((s) => s.usuario);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);
  const { cliente, cargando } = useCliente(id ?? null);

  if (!usuario?.negocioId) return null;
  if (cargando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!cliente) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing(4), backgroundColor: theme.colors.fondo }}>
        <Text style={{ color: theme.colors.texto, marginBottom: theme.spacing(3), textAlign: 'center' }}>
          No se encontró el cliente.
        </Text>
        <Button titulo="Volver" onPress={() => router.back()} />
      </View>
    );
  }
```

(El resto del componente —`guardar()` y el `return` con `FormCliente` + botón "+ Nuevo crédito para este cliente"— queda igual.)

- [ ] **Step 5: Correr los tests y verificar que pasan**

Run: `npm test -- app/cliente/__tests__/editarCliente.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 7: Commit**

```bash
git add src/features/clientes/useCliente.ts app/cliente/[id].tsx app/cliente/__tests__/editarCliente.test.tsx
git commit -m "fix(BUG-01): resolver cliente por documento directo con estados carga/no-encontrado

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: BUG-03 (Alto) — Inversión/Retiro sin gating durante el envío → doble registro de dinero

**Contexto del fallo:** en `app/(tabs)/caja.tsx`, los botones "− Gasto" y "+ Ingreso" ya se deshabilitan con `(!MODO_OFFLINE_HABILITADO && !conectado) || enviando`, pero "+ Inversión" (línea 132) y "− Retiro" (línea 134) usan solo `deshabilitado={!conectado}`. En modo solo-online (`conectado === true`) quedan habilitados durante el envío → un segundo toque registra el movimiento de dinero dos veces.

**Files:**
- Modify: `app/(tabs)/caja.tsx:132,134`
- Modify: `app/(tabs)/__tests__/caja.test.tsx` (añadir un test)

**Interfaces:**
- Consumes: `MODO_OFFLINE_HABILITADO` (ya importado en `caja.tsx`), estado `enviando` (ya definido en `caja.tsx`).

- [ ] **Step 1: Añadir el test que reproduce el fallo (falla)**

En `app/(tabs)/__tests__/caja.test.tsx`, añade este test al final (usa los mocks/`beforeEach` existentes; `getByTestId` para los inputs ya se usa en el archivo):

```tsx
it('durante el envío, Inversión y Retiro también quedan deshabilitados', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({
    movId: 'm1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('− Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));           // enviando = true
  expect(getByText('+ Inversión')).toBeDisabled();
  expect(getByText('− Retiro')).toBeDisabled();
  resolverConfirmado();
  await waitFor(() => expect(getByText('+ Inversión')).not.toBeDisabled());
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run: `npm test -- app/(tabs)/__tests__/caja.test.tsx -t "Inversión y Retiro"`
Expected: FAIL — "+ Inversión"/"− Retiro" siguen habilitados durante el envío (solo dependen de `!conectado`, que es `false`).

- [ ] **Step 3: Aplicar el gating**

En `app/(tabs)/caja.tsx`, líneas 132 y 134, cambia `deshabilitado={!conectado}` por la misma condición que Gasto/Ingreso:

```tsx
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="+ Inversión" variante="secundario" deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="− Retiro" variante="secundario" deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('RETIRO')} />)}
```

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: `npm test -- app/(tabs)/__tests__/caja.test.tsx`
Expected: PASS (todos, incluido el nuevo).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add app/(tabs)/caja.tsx app/(tabs)/__tests__/caja.test.tsx
git commit -m "fix(BUG-03): deshabilitar Inversión/Retiro durante el envío para evitar doble registro

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: BUG-02 (Alto) — la lista de abonos no se refresca tras cobrar (modo solo-online)

**Contexto del fallo:** en `app/credito/[id].tsx`, el efecto que carga abonos (líneas 42-45) depende de `pendientes.length`. En modo solo-online `cobrar()` NO usa `pendientesStore`, así que `pendientes.length` no cambia tras cobrar y el efecto no se re-dispara: el nuevo abono no aparece hasta re-montar la pantalla. Fix: refrescar explícitamente los abonos tras `await confirmado` en la rama online.

**Files:**
- Modify: `app/credito/[id].tsx` (rama online de `cobrar()`, tras la línea `await confirmado;`)
- Modify: `app/credito/__tests__/detalleCredito.test.tsx` (añadir test + limpiar el mock en `beforeEach`)

**Interfaces:**
- Consumes: `listarAbonosDeCredito(db, negocioId, creditoId): Promise<Movimiento[]>` (ya importado), `setAbonos` (ya definido).

- [ ] **Step 1: Preparar el mock y añadir el test que reproduce el fallo (falla)**

En `app/credito/__tests__/detalleCredito.test.tsx`, dentro de `beforeEach`, añade la limpieza del contador del mock ya declarado en el archivo:

```tsx
  mockListarAbonosDeCredito.mockClear();
```

Y añade este test:

```tsx
it('con conexión, tras cobrar refresca la lista de abonos', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1)); // carga inicial
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  resolverConfirmado();
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(2)); // refetch tras cobrar
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run: `npm test -- app/credito/__tests__/detalleCredito.test.tsx -t "refresca la lista de abonos"`
Expected: FAIL — `mockListarAbonosDeCredito` se queda en 1 llamada (no hay refetch tras cobrar).

- [ ] **Step 3: Añadir el refetch tras el commit online**

En `app/credito/[id].tsx`, dentro de `cobrar()`, en la rama solo-online, justo después de `await confirmado;` (línea 80):

```tsx
      await confirmado;
      setAbonos(await listarAbonosDeCredito(db, usuario!.negocioId!, credito!.id));
```

- [ ] **Step 4: Correr los tests y verificar que pasan**

Run: `npm test -- app/credito/__tests__/detalleCredito.test.tsx`
Expected: PASS (todos).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add app/credito/[id].tsx app/credito/__tests__/detalleCredito.test.tsx
git commit -m "fix(BUG-02): refrescar la lista de abonos tras cobrar en modo solo-online

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: LOG-01 (Alto) — el cuadre de días pasados usa el saldo de HOY (bloquear fechas pasadas)

**Contexto del fallo:** en `app/(tabs)/cuadre.tsx`, `saldoEsperado = ruta.saldoActual` es el saldo acumulado EN VIVO (de hoy). La UI permite navegar con `←`/`→` a cualquier fecha pasada, mostrando ese "Efectivo esperado" de hoy y una "Diferencia" falsa, e incluso cerrar el cuadre persistiendo esa diferencia. Decisión del usuario: **bloquear el cierre de fechas pasadas** — dejar solo lectura del resumen histórico, y permitir cuadrar solo el día en curso.

**Files:**
- Modify: `app/(tabs)/cuadre.tsx`
- Create: `app/(tabs)/__tests__/cuadre.test.tsx`

**Interfaces:**
- Consumes: `hoyISO(zonaHoraria)`, `agregarDias(fecha, n)` (ya importados de `src/utils/fecha`).

- [ ] **Step 1: Escribir los tests de la pantalla (fallan)**

Create `app/(tabs)/__tests__/cuadre.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import Cuadre from '../cuadre';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

jest.mock('../../../src/lib/firebase', () => ({ functions: {} }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => ({ rutas: [mockRuta], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/useResumenDia', () => ({
  useResumenDia: () => ({
    resumen: { cobrado: 0, ingresado: 0, invertido: 0, gastado: 0, retirado: 0, prestado: 0, saldoInicioDia: 0, saldoFinDia: 0 },
    cargando: false,
  }),
}));
jest.mock('../../../src/features/cuadres/useCuadreVigente', () => ({
  useCuadreVigente: () => ({ cuadre: null, cargando: false }),
}));
jest.mock('../../../src/features/cuadres/cuadresService', () => ({ cerrarCuadre: jest.fn() }));
jest.mock('../../../src/utils/fecha', () => ({
  ...jest.requireActual('../../../src/utils/fecha'),
  hoyISO: () => '2026-07-30',
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('en el día en curso muestra Efectivo esperado y permite cerrar', () => {
  const { getByText } = render(<Cuadre />);
  expect(getByText('Efectivo esperado')).toBeTruthy();
  expect(getByText('Cerrar cuadre')).toBeTruthy();
});

it('al navegar a un día pasado oculta el esperado y el cierre, y avisa solo lectura', async () => {
  const { getByText, queryByText } = render(<Cuadre />);
  await fireEvent.press(getByText('←'));               // 2026-07-29 (pasado)
  expect(queryByText('Efectivo esperado')).toBeNull();
  expect(queryByText('Cerrar cuadre')).toBeNull();
  expect(getByText(/Solo el día en curso puede cuadrarse/)).toBeTruthy();
});
```

- [ ] **Step 2: Correr los tests y verificar que fallan**

Run: `npm test -- app/(tabs)/__tests__/cuadre.test.tsx`
Expected: FAIL — hoy la pantalla muestra "Efectivo esperado"/"Cerrar cuadre" en cualquier fecha y no existe el aviso de solo lectura.

- [ ] **Step 3: Restringir el cierre al día en curso**

En `app/(tabs)/cuadre.tsx`:

1. Justo antes de `const saldoEsperado = ruta.saldoActual;` (línea 39), añade:
```tsx
  const esHoy = fecha === hoyISO(negocio?.zonaHoraria);
```
2. En el botón `→` (línea 62), impide navegar al futuro añadiendo `deshabilitado={esHoy}`:
```tsx
        <Button titulo="→" variante="secundario" deshabilitado={esHoy} onPress={() => setFecha(agregarDias(fecha, 1))} />
```
3. Envuelve la fila "Efectivo esperado" (líneas 71-73, dentro del `<Card>`) en `{esHoy && (...)}`:
```tsx
        {esHoy && (
          <View style={[s.fila, { borderTopWidth: 1, borderColor: theme.colors.borde, paddingTop: theme.spacing(2) }]}>
            <Text style={s.etiquetaFuerte}>Efectivo esperado</Text><Money valor={saldoEsperado} grande />
          </View>
        )}
```
4. Reemplaza el bloque de input + diferencia + mensaje + botón (líneas 75-84) por una versión condicionada:
```tsx
      {esHoy ? (
        <>
          <MoneyInput etiqueta="Efectivo contado" valor={contado} onCambio={setContado} />
          {diferencia !== null && (
            <Text style={[s.diferencia, { color: diferencia === 0 ? theme.colors.exito : theme.colors.peligro }]}>
              Diferencia: {formatearMoneda(diferencia)}{diferencia === 0 ? ' ✓ cuadra' : diferencia > 0 ? ' (sobra)' : ' (falta)'}
            </Text>
          )}
          {!!mensaje && <Text style={s.mensaje}>{mensaje}</Text>}
          <Button titulo={cuadre ? `Re-cuadrar (hay v${cuadre.version})` : 'Cerrar cuadre'}
            onPress={() => { void cerrar(); }} cargando={cerrando}
            deshabilitado={contado === null || !conectado} />
        </>
      ) : (
        <Text style={s.aviso}>Solo el día en curso puede cuadrarse. Estás viendo un día pasado en modo solo lectura.</Text>
      )}
```

(La tarjeta del cuadre vigente `{cuadre && (...)}` y el aviso `{!conectado && ...}` quedan igual: siguen visibles como consulta histórica.)

- [ ] **Step 4: Correr los tests y verificar que pasan**

Run: `npm test -- app/(tabs)/__tests__/cuadre.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add app/(tabs)/cuadre.tsx app/(tabs)/__tests__/cuadre.test.tsx
git commit -m "fix(LOG-01): restringir el cierre de cuadre al día en curso (días pasados solo lectura)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: BUG-04 (Alto) — el trabajador multi-ruta queda atascado en una sola ruta

**Contexto del fallo:** en `app/(tabs)/_layout.tsx:22`, la pestaña "Rutas" (el selector) se oculta al trabajador con `href: esTrabajador ? null : undefined`, y el `useEffect` (16-18) le auto-selecciona `rutas[0]`. Un trabajador con más de una ruta no tiene forma de cambiar. La pantalla `app/(tabs)/rutas.tsx` ya lista las rutas del trabajador (usa `useRutas()` y `seleccionar(item)`); solo está oculta. Decisión del usuario: **multi-ruta con selector** → mostrar la pestaña "Rutas" al trabajador cuando tenga más de una ruta.

**Files:**
- Create: `src/features/rutas/visibilidadSelector.ts`
- Create: `src/features/rutas/__tests__/visibilidadSelector.test.ts`
- Modify: `app/(tabs)/_layout.tsx` (import + línea 22)

**Interfaces:**
- Produces: `debeMostrarSelectorRutas(rol: Usuario['rol'] | undefined, numRutas: number): boolean`

- [ ] **Step 1: Escribir los tests del helper (fallan)**

Create `src/features/rutas/__tests__/visibilidadSelector.test.ts`:

```typescript
import { debeMostrarSelectorRutas } from '../visibilidadSelector';

it('el trabajador con una sola ruta (o ninguna) NO ve el selector', () => {
  expect(debeMostrarSelectorRutas('trabajador', 0)).toBe(false);
  expect(debeMostrarSelectorRutas('trabajador', 1)).toBe(false);
});

it('el trabajador con varias rutas SÍ ve el selector', () => {
  expect(debeMostrarSelectorRutas('trabajador', 2)).toBe(true);
});

it('admin, superadmin y supervisor siempre ven el selector', () => {
  expect(debeMostrarSelectorRutas('admin', 1)).toBe(true);
  expect(debeMostrarSelectorRutas('superadmin', 0)).toBe(true);
  expect(debeMostrarSelectorRutas('supervisor', 1)).toBe(true);
});
```

- [ ] **Step 2: Correr los tests y verificar que fallan**

Run: `npm test -- src/features/rutas/__tests__/visibilidadSelector.test.ts`
Expected: FAIL — `visibilidadSelector` no existe todavía.

- [ ] **Step 3: Crear el helper**

Create `src/features/rutas/visibilidadSelector.ts`:

```typescript
import type { Usuario } from '../../types/models';

/**
 * El selector de rutas (pestaña "Rutas") se muestra a admin/superadmin/supervisor
 * siempre; al trabajador solo si tiene más de una ruta entre las que elegir.
 */
export function debeMostrarSelectorRutas(rol: Usuario['rol'] | undefined, numRutas: number): boolean {
  if (rol === 'trabajador') return numRutas > 1;
  return true;
}
```

- [ ] **Step 4: Correr los tests y verificar que pasan**

Run: `npm test -- src/features/rutas/__tests__/visibilidadSelector.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Usar el helper en el layout de tabs**

En `app/(tabs)/_layout.tsx`:

1. Añade el import:
```tsx
import { debeMostrarSelectorRutas } from '../../src/features/rutas/visibilidadSelector';
```
2. Antes del `return`, calcula la visibilidad (reemplaza el uso de `esTrabajador` para la pestaña rutas):
```tsx
  const mostrarRutas = debeMostrarSelectorRutas(rol, rutas.length);
```
3. Cambia la línea 22 de la pestaña "rutas" a:
```tsx
      <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: mostrarRutas ? undefined : null }} />
```

(El `useEffect` de auto-selección y la pestaña "cuadre" quedan igual. `esTrabajador` se sigue usando para "cuadre" en la línea 26.)

- [ ] **Step 6: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 7: Commit**

```bash
git add src/features/rutas/visibilidadSelector.ts src/features/rutas/__tests__/visibilidadSelector.test.ts app/(tabs)/_layout.tsx
git commit -m "fix(BUG-04): mostrar el selector de rutas al trabajador con varias rutas

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

- [ ] **Step 8: Verificación final del grupo completo**

Run: `npm test`
Expected: toda la suite unitaria/de pantalla en verde.

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 9: Marcar RESUELTO en los informes**

Actualiza el estado de BUG-01, BUG-02, BUG-03, BUG-04 en `docs/auditoria-2026-07-30-bugs.md` y LOG-01 en `docs/auditoria-2026-07-30-errores-logica.md` con `**RESUELTO (2026-07-30)**` + hash del commit y referencia a este plan (mismo formato que los LOG-02/03/05 ya resueltos). Commit de documentación aparte.

---

## Fuera de alcance (decidido con el usuario)

- **LOG-04** (`rutas.saldoActual` y agregados de `resumenesDiarios` escribibles con cualquier valor): el propio informe indica que **no es forzable en reglas** sin romper el patrón de transacciones-cliente. Decisión: **construir una Cloud Function de reconciliación** (recalcular `saldoActual` desde los movimientos vigentes y alertar si diverge) como **proyecto aparte** con su propio brainstorming/spec. No forma parte de este plan. Nota de dependencia: LOG-04 es el mecanismo que hace explotable a LOG-03 (ya resuelto en reglas) y es causa raíz de LOG-06.

## Self-Review

- **Cobertura del spec:** los 5 hallazgos Alto/Crítico accionables tienen tarea (BUG-01→T1, BUG-03→T2, BUG-02→T3, LOG-01→T4, BUG-04→T5). LOG-04 documentado como fuera de alcance con justificación.
- **Sin placeholders:** cada paso de código incluye el código real; cada `Run:` incluye comando y resultado esperado.
- **Consistencia de tipos:** `useCliente` devuelve `{ cliente, cargando }` (consumido tal cual en T1). `debeMostrarSelectorRutas(rol, numRutas): boolean` (definido y consumido con la misma firma en T5). `listarAbonosDeCredito(db, negocioId, creditoId)` usado en T3 coincide con la firma importada en `credito/[id].tsx`.
- **Riesgo conocido:** el matcher `toBeDisabled()` (T2) proviene de los matchers integrados de `@testing-library/react-native` v12.4+. Si la versión instalada no lo expone, sustituir por la comprobación de comportamiento (presionar "+ Inversión" durante el envío y verificar que el modal de inversión no se abre).
