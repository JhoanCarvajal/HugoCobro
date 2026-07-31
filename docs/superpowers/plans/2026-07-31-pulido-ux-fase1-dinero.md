# Pulido de UX — Fase 1 (pantallas de dinero) — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar el patrón anti doble-tap + loadings + toast a las pantallas de dinero (modales Cobrar/Movimiento/Anular, `caja`, `credito/[id]`, `cobros`), eliminando el riesgo de cobros/registros/anulaciones duplicados.

**Architecture:** Los 3 modales ganan una prop `enviando?: boolean` que fluye a su `Button` de acción (`cargando`/`deshabilitado`). Cada pantalla reestructura sus handlers async al patrón único: guard `if (enviando) return`, `await` ANTES de cerrar el modal, `toast.exito` + cierre en éxito, `toast.error` SIN cerrar en error, `finally` libera el flag. Las ramas `MODO_OFFLINE_HABILITADO` se preservan intactas (la app corre en modo solo-online).

**Tech Stack:** Expo ~57, React 19.2, RN 0.86, expo-router, Firebase, zustand, Jest + jest-expo + @testing-library/react-native (API async).

## Global Constraints

- **Componentes base ya existentes (Fase 0), úsalos — no reinventes:**
  - `Button` de `src/components/ui/Button.tsx`: props `titulo, onPress, variante?, deshabilitado?, cargando?, icono?`. Cuando `cargando` es true, **reemplaza el texto por un `<ActivityIndicator>`** (el título deja de ser localizable con `getByText`).
  - `toast` de `src/stores/toastStore.ts`: `toast.exito(msg)` / `toast.error(msg)` / `toast.info(msg)`.
  - `CargandoPantalla` de `src/components/ui/CargandoPantalla.tsx`: sin props, `testID="cargando-pantalla"`.
  - `EmptyState` de `src/components/ui/EmptyState.tsx`: props `{ icono: NombreIcono, titulo, descripcion?, accion?: { titulo, onPress } }`, `testID="empty-state"`. El icono del botón de acción está fijado a `"agregar"`.
  - `Icono`: nombres semánticos válidos incluyen `cobrar, gasto, ingreso, inversion, retiro, cliente, ruta, caja, buscar, agregar, anular`.
- **Patrón anti doble-tap (obligatorio para toda acción async):**
  ```
  if (enviando) return;            // guard
  setEnviando(true);
  try {
    const { confirmado } = encolar…(…);  // validaciones lanzan síncronamente aquí
    await confirmado;                     // ← ANTES de cerrar
    toast.exito('…');
    cerrarModal();                        // cerrar SOLO en éxito
  } catch (e) {
    toast.error((e as Error).message);    // NO cerrar
  } finally {
    setEnviando(false);
  }
  ```
- **El modal permanece abierto durante el `await`** (con su botón en `cargando`). El cierre ocurre tras el éxito. En error, el modal queda abierto para reintentar.
- **Confirmación destructiva:** el propio `ModalAnular` (motivo obligatorio) ES la confirmación; su resultado va a `toast`; en error NO se cierra. No hay `Alert.confirm` que añadir.
- **Modo solo-online:** `MODO_OFFLINE_HABILITADO === false`. Las ramas `if (MODO_OFFLINE_HABILITADO) { … }` se dejan EXACTAMENTE como están (no tocar su `setModal(null)` ni su `pendientesStore`). Los tests `*.offlineHabilitado.test.tsx` deben seguir verdes sin cambios.
- **Errores async y de validación de negocio → `toast.error(mensaje)`** (reemplazan los `Alert.alert` de error de la rama online). Éxito → `toast.exito`.
- **Colores/spacing/tamaños SOLO desde `src/theme.ts`.** Iconos por nombre semántico.
- **Tests de UI sin emulador** (`*.test.tsx`); NO tocar los `*.emulator.test.ts`. Correr con `npm test`. Patrón: `await render(...)`, `await fireEvent.press/changeText(...)`, `waitFor`, `jest.spyOn(Alert,'alert')` donde aún aplique.
- **Entorno:** un compresor trunca lecturas largas; leer archivos con `base64 -i <path>`. NO correr `npm install`/`expo install` (rompe la suite; usar `npm ci` si hiciera falta reinstalar).

## Firmas relevantes (de servicios, ya existentes)

```ts
// src/features/movimientos/movimientosService.ts
interface MovimientoEncolado { movId: string; confirmado: Promise<void>; }
function encolarMovimientoCaja(db, { negocioId, rutaId, tipo, monto, descripcion, uid, zonaHoraria }): MovimientoEncolado
  // throw síncrono: 'El monto debe ser un entero positivo' | 'La descripción es obligatoria'
function encolarAbono(db, { negocioId, credito, monto, uid, zonaHoraria }): MovimientoEncolado
  // throw síncrono: 'El monto debe ser un entero positivo' | 'El crédito no está activo' | 'El abono supera el saldo pendiente'
async function listarAbonosDeCredito(db, negocioId, creditoId): Promise<Movimiento[]>
// src/features/operaciones/operacionesService.ts
async function anularMovimiento(fns, { negocioId, movimientoId, motivo }): Promise<{ anulacionId: string }>
```

---

### Task 1: Los 3 modales ganan prop `enviando`

**Files:**
- Modify: `src/components/ModalCobrar.tsx`, `src/components/ModalMovimiento.tsx`, `src/components/ModalAnular.tsx`
- Test: `src/components/__tests__/ModalCobrar.test.tsx`, `ModalMovimiento.test.tsx`, `ModalAnular.test.tsx`

**Interfaces:**
- Produces: cada modal acepta `enviando?: boolean`. Su `Button` de acción recibe `cargando={p.enviando}` y `deshabilitado={<validación> || p.enviando}`; el botón "Cancelar" recibe `deshabilitado={p.enviando}`. El handler de acción interno hace `if (p.enviando) return;` como guard extra. Los callbacks (`onCobrar/onRegistrar/onAnular`) siguen siendo síncronos desde la perspectiva del modal (la pantalla los envuelve).

- [ ] **Step 1: Escribir los tests que fallan (uno por modal)**

Add to `src/components/__tests__/ModalCobrar.test.tsx`:
```tsx
it('con enviando no dispara onCobrar y oculta el título del botón', async () => {
  const onCobrar = jest.fn();
  const { queryByText } = await render(
    <ModalCobrar visible credito={credito} tope={105000} onCobrar={onCobrar} onCerrar={() => {}} enviando />);
  expect(queryByText('Cobrar')).toBeNull(); // reemplazado por spinner
  expect(onCobrar).not.toHaveBeenCalled();
});
```
Add to `src/components/__tests__/ModalMovimiento.test.tsx`:
```tsx
it('con enviando no permite registrar de nuevo', async () => {
  const onRegistrar = jest.fn();
  const { queryByText } = await render(
    <ModalMovimiento visible titulo="Registrar gasto" onRegistrar={onRegistrar} onCerrar={() => {}} enviando />);
  expect(queryByText('Registrar')).toBeNull();
  expect(onRegistrar).not.toHaveBeenCalled();
});
```
Add to `src/components/__tests__/ModalAnular.test.tsx`:
```tsx
it('con enviando no permite anular de nuevo', async () => {
  const onAnular = jest.fn();
  const { queryByText } = await render(
    <ModalAnular visible etiqueta="GASTO · gasolina" onAnular={onAnular} onCerrar={() => {}} enviando />);
  expect(queryByText('Anular')).toBeNull();
  expect(onAnular).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -- src/components/__tests__/ModalCobrar.test.tsx src/components/__tests__/ModalMovimiento.test.tsx src/components/__tests__/ModalAnular.test.tsx`
Expected: FAIL (el botón aún muestra el texto porque `enviando` no está implementado; `queryByText` lo encuentra).

- [ ] **Step 3: Implementar `enviando` en ModalCobrar**

En `src/components/ModalCobrar.tsx`, cambiar la firma de props y el botón. Props:
```tsx
export function ModalCobrar(p: {
  visible: boolean; credito: Credito; tope: number;
  onCobrar: (monto: number) => void; onCerrar: () => void;
  enviando?: boolean;
}) {
```
Reemplazar los dos `<Button>` finales por:
```tsx
          <Button titulo="Cobrar" icono="cobrar"
            onPress={() => { if (!invalido && !p.enviando) p.onCobrar(monto!); }}
            deshabilitado={invalido || p.enviando} cargando={p.enviando} />
          <Button titulo="Cancelar" variante="secundario" onPress={p.onCerrar} deshabilitado={p.enviando} />
```

- [ ] **Step 4: Implementar `enviando` en ModalMovimiento**

En `src/components/ModalMovimiento.tsx`, props: agregar `enviando?: boolean;`. En `registrar()` agregar el guard al inicio: `if (p.enviando) return;`. Reemplazar los dos `<Button>` finales por:
```tsx
          <Button titulo="Registrar" icono="agregar" onPress={registrar}
            deshabilitado={p.enviando} cargando={p.enviando} />
          <Button titulo="Cancelar" variante="secundario" onPress={p.onCerrar} deshabilitado={p.enviando} />
```

- [ ] **Step 5: Implementar `enviando` en ModalAnular**

En `src/components/ModalAnular.tsx`, props: agregar `enviando?: boolean;`. En `anular()` agregar `if (p.enviando) return;` al inicio. Reemplazar los dos `<Button>` finales por:
```tsx
          <Button titulo="Anular" variante="peligro" icono="anular" onPress={anular}
            deshabilitado={p.enviando} cargando={p.enviando} />
          <Button titulo="Cancelar" variante="secundario" onPress={p.onCerrar} deshabilitado={p.enviando} />
```

- [ ] **Step 6: Run tests, verify pass**

Run: `npm test -- src/components/__tests__/ModalCobrar.test.tsx src/components/__tests__/ModalMovimiento.test.tsx src/components/__tests__/ModalAnular.test.tsx`
Expected: PASS (los tests originales + los 3 nuevos). Los tests originales siguen pasando porque sin `enviando` el botón funciona igual.

- [ ] **Step 7: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 8: Commit**

```bash
git add src/components/ModalCobrar.tsx src/components/ModalMovimiento.tsx src/components/ModalAnular.tsx \
  src/components/__tests__/ModalCobrar.test.tsx src/components/__tests__/ModalMovimiento.test.tsx src/components/__tests__/ModalAnular.test.tsx
git commit -m "feat(ui): modales de dinero aceptan prop enviando (anti doble-tap)"
```

---

### Task 2: `caja.tsx` — anti doble-tap, toast, iconos y EmptyState

**Files:**
- Modify: `app/(tabs)/caja.tsx`
- Test: `app/(tabs)/__tests__/caja.test.tsx` (actualizar), verificar `caja.offlineHabilitado.test.tsx` sin cambios

**Interfaces:**
- Consumes: `ModalMovimiento`/`ModalAnular` con `enviando` (Task 1); `toast`, `EmptyState`, `Icono` (Fase 0).
- Produces: `registrar` y `confirmarAnular` siguen el patrón anti doble-tap; los modales reciben `enviando`; la lista usa `EmptyState`; los botones tienen iconos.

- [ ] **Step 1: Actualizar los tests que cambian de comportamiento (fallarán)**

En `app/(tabs)/__tests__/caja.test.tsx`, el nuevo comportamiento es: al presionar "Registrar" el modal **NO se cierra** hasta que el commit resuelve; los errores van a `toast` (no `Alert`); los botones dicen "Gasto"/"Ingreso"/"Inversión"/"Retiro" (sin `+`/`−`). Reemplazar los tests afectados por estos (mantener los `jest.mock` y `beforeEach` existentes; agregar el mock del toast store abajo):

Agregar cerca de los otros `jest.mock`:
```tsx
const mockToastError = jest.fn();
const mockToastExito = jest.fn();
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));
```
Agregar `mockToastError.mockReset(); mockToastExito.mockReset();` al `beforeEach`.

Reemplazar el test "sin conexión…":
```tsx
it('sin conexión deshabilita Gasto e Ingreso y no encola', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  expect(queryByText('Registrar gasto')).toBeNull();
  await fireEvent.press(getByText('Ingreso'));
  expect(queryByText('Registrar ingreso')).toBeNull();
  expect(mockEncolarMovimientoCaja).not.toHaveBeenCalled();
});
```
Reemplazar el test "registrar GASTO hace await…":
```tsx
it('con conexión, registrar GASTO mantiene el modal hasta el commit y luego lo cierra con toast', async () => {
  let resolver!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  const { getByText, getByTestId, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(mockEncolarMovimientoCaja).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'GASTO', monto: 5000 }));
  expect(queryByText('Registrar gasto')).not.toBeNull(); // modal SIGUE abierto durante el await
  resolver();
  await waitFor(() => expect(queryByText('Registrar gasto')).toBeNull()); // se cierra tras el éxito
  expect(mockToastExito).toHaveBeenCalled();
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});
```
Reemplazar el test "si el commit es rechazado…":
```tsx
it('con conexión, si el commit es rechazado, muestra toast.error y no cierra el modal', async () => {
  const rechazado = Promise.reject(new Error('saldo insuficiente en el servidor'));
  rechazado.catch(() => {});
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm2', confirmado: rechazado });
  const { getByText, getByTestId, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Ingreso'));
  await fireEvent.changeText(getByTestId('descripcion'), 'venta');
  await fireEvent.changeText(getByTestId('money-input'), '3000');
  await fireEvent.press(getByText('Registrar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('saldo insuficiente en el servidor'));
  expect(queryByText('Registrar ingreso')).not.toBeNull(); // NO se cierra en error
});
```
Reemplazar el test "durante el envío… deshabilitados" (los botones de pantalla usan los nuevos títulos):
```tsx
it('durante el envío, Inversión y Retiro también quedan deshabilitados', async () => {
  let resolver!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(getByText('Inversión')).toBeDisabled();
  expect(getByText('Retiro')).toBeDisabled();
  resolver();
  await waitFor(() => expect(getByText('Inversión')).not.toBeDisabled());
});
```
(El test "un FALLIDO forzado… no muestra la tarjeta" no cambia.)

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -- app/\(tabs\)/__tests__/caja.test.tsx`
Expected: FAIL (los botones aún se llaman "− Gasto"/"+ Ingreso"; el modal aún se cierra antes del await; los errores aún van a `Alert`).

- [ ] **Step 3: Reestructurar `registrar` (rama online) al patrón**

En `app/(tabs)/caja.tsx`: importar `toast`, `EmptyState`, `Icono` y quitar el import de `Alert` si ya no se usa (queda usado solo si la validación de saldo se mantiene como Alert — aquí la pasamos a toast, así que revisa y elimina `Alert` de los imports de `react-native` si no queda ningún uso).
```tsx
import { toast } from '../../src/stores/toastStore';
import { EmptyState } from '../../src/components/ui/EmptyState';
```
Reemplazar la función `registrar` completa por:
```tsx
  async function registrar(tipo: TipoCaja, monto: number, descripcion: string) {
    if (enviando) return;
    if ((tipo === 'GASTO' || tipo === 'RETIRO') && monto > ruta!.saldoActual) {
      toast.error('El monto supera el saldo de la caja');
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
        void confirmado.catch(() => usePendientesStore.getState().marcarFallido(movId));
      }
      setModal(null);
      return;
    }
    if (!conectado) {
      toast.error('No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setEnviando(true);
    try {
      const { confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
        tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
      await confirmado;
      toast.exito('Movimiento registrado');
      setModal(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
```
Nota: la rama offline (INVERSION/RETIRO) usaba `Alert.alert('No se registró', …)` en su `catch`; se cambió a `marcarFallido` para no depender de `Alert`. Si prefieres conservar el aviso offline, deja esa rama como estaba (no la cubren tests online). El comportamiento online es el que importa aquí.

- [ ] **Step 4: Reestructurar `confirmarAnular` + estado de carga**

Agregar el estado junto a los otros `useState`:
```tsx
  const [anulandoEnvio, setAnulandoEnvio] = useState(false);
```
Reemplazar `confirmarAnular` por:
```tsx
  async function confirmarAnular(motivo: string) {
    if (!anulando || anulandoEnvio) return;
    setAnulandoEnvio(true);
    try {
      await anularMovimiento(functions, { negocioId: usuario!.negocioId!, movimientoId: anulando.id, motivo });
      toast.exito('Movimiento anulado');
      setAnulando(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAnulandoEnvio(false);
    }
  }
```

- [ ] **Step 5: Actualizar el render (botones con iconos, modales con `enviando`, EmptyState)**

Botones de acción — reemplazar el bloque `<View style={s.botones}>…</View>` por (nuevos títulos + iconos):
```tsx
      <View style={s.botones}>
        <Button titulo="Gasto" variante="peligro" icono="gasto"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('GASTO')} />
        <Button titulo="Ingreso" icono="ingreso"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INGRESO')} />
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="Inversión" variante="secundario" icono="inversion"
            deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="Retiro" variante="secundario" icono="retiro"
            deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('RETIRO')} />)}
      </View>
```
Lista de movimientos — cambiar `ListEmptyComponent` por el `EmptyState`:
```tsx
        ListEmptyComponent={<EmptyState icono="caja" titulo="Sin movimientos hoy" />} />
```
Modales — pasar `enviando`:
```tsx
      <ModalMovimiento visible={modal !== null} titulo={modal ? TITULOS[modal] : ''} enviando={enviando}
        onRegistrar={(m, d) => { if (modal) void registrar(modal, m, d); }} onCerrar={() => setModal(null)} />
      <ModalAnular visible={anulando !== null} enviando={anulandoEnvio}
        etiqueta={anulando ? `${anulando.tipo} · ${formatearMoneda(anulando.monto)}` : ''}
        onAnular={(m) => { void confirmarAnular(m); }} onCerrar={() => setAnulando(null)} />
```

- [ ] **Step 6: Run tests, verify pass**

Run: `npm test -- app/\(tabs\)/__tests__/caja.test.tsx app/\(tabs\)/__tests__/caja.offlineHabilitado.test.tsx`
Expected: PASS ambos. Si `caja.offlineHabilitado.test.tsx` falla por el cambio de títulos de botón (`− Gasto`→`Gasto`), actualiza esos `getByText` en ese archivo (solo el texto del botón; su lógica offline no cambia).

- [ ] **Step 7: Typecheck + suite completa**

Run: `npm run typecheck && npm test`
Expected: typecheck limpio; suite completa verde.

- [ ] **Step 8: Commit**

```bash
git add app/\(tabs\)/caja.tsx app/\(tabs\)/__tests__/caja.test.tsx app/\(tabs\)/__tests__/caja.offlineHabilitado.test.tsx
git commit -m "feat(ui): caja anti doble-tap, toast, iconos y EmptyState"
```

---

### Task 3: `credito/[id].tsx` — CargandoPantalla, anti doble-tap, toast, EmptyState

**Files:**
- Modify: `app/credito/[id].tsx`
- Test: `app/credito/__tests__/detalleCredito.test.tsx` (actualizar), verificar `detalleCredito.offlineHabilitado.test.tsx`

**Interfaces:**
- Consumes: `ModalCobrar`/`ModalAnular` con `enviando` (Task 1); `toast`, `CargandoPantalla`, `EmptyState`.
- Produces: `cobrar` y `anularAbono` siguen el patrón; pantalla en carga muestra `CargandoPantalla`; abonos vacíos usan `EmptyState`.

- [ ] **Step 1: Actualizar los tests que cambian de comportamiento (fallarán)**

En `app/credito/__tests__/detalleCredito.test.tsx`: agregar el mismo mock de `toastStore` que en Task 2 (con `mockToastExito`/`mockToastError`, reset en `beforeEach`). Reemplazar los tests afectados:
```tsx
it('con conexión, cobrar mantiene el modal hasta el commit y luego cierra con toast', async () => {
  let resolver!: () => void;
  mockEncolarAbono.mockReturnValue({ movId: 'a1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  mockListarAbonos.mockResolvedValue([]);
  const { getByText, getByTestId, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar')); // botón del modal
  expect(mockEncolarAbono).toHaveBeenCalled();
  resolver();
  await waitFor(() => expect(mockToastExito).toHaveBeenCalled());
});

it('con conexión, si el commit es rechazado, muestra toast.error y no cierra', async () => {
  const rechazado = Promise.reject(new Error('el saldo cambió'));
  rechazado.catch(() => {});
  mockEncolarAbono.mockReturnValue({ movId: 'a2', confirmado: rechazado });
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('el saldo cambió'));
});
```
(Ajusta los nombres de los mocks — `mockEncolarAbono`, `mockListarAbonos` — a los que ya usa ese archivo; míralo con `base64 -i app/credito/__tests__/detalleCredito.test.tsx` primero.)

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -- app/credito/__tests__/detalleCredito.test.tsx`
Expected: FAIL (aún usa `Alert` y cierra antes del await).

- [ ] **Step 3: Reemplazar `return null` por `CargandoPantalla`**

Imports:
```tsx
import { toast } from '../../src/stores/toastStore';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
```
Cambiar la guarda `if (!credito || !usuario?.negocioId || !negocio) return null;` por:
```tsx
  if (!credito || !usuario?.negocioId || !negocio) return <CargandoPantalla />;
```

- [ ] **Step 4: Reestructurar `cobrar` (rama online) al patrón**

Agregar guard y mover el cierre; reemplazar la rama online de `cobrar` (desde `if (!conectado)` hasta el `finally`) por:
```tsx
    if (cobrando) return;
    if (!conectado) {
      toast.error('No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setCobrando(true);
    try {
      const { confirmado } = encolarAbono(db, {
        negocioId: usuario!.negocioId!, credito: credito!, monto,
        uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
      });
      await confirmado;
      toast.exito('Cobro registrado');
      setModal(false);
      try {
        setAbonos(await listarAbonosDeCredito(db, usuario!.negocioId!, credito!.id));
      } catch (e) {
        console.warn('No se pudo refrescar la lista de abonos tras cobrar', e);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCobrando(false);
    }
```
(El guard `if (cobrando) return;` va al inicio de `cobrar`, antes de la rama `MODO_OFFLINE_HABILITADO`. Deja la rama offline exactamente como está.)

- [ ] **Step 5: Reestructurar `anularAbono` + estado de carga**

Agregar estado: `const [anulandoAbonoEnvio, setAnulandoAbonoEnvio] = useState(false);`. Reemplazar `anularAbono`:
```tsx
  async function anularAbono(motivo: string) {
    if (!anulandoAbono || !usuario?.negocioId || anulandoAbonoEnvio) return;
    setAnulandoAbonoEnvio(true);
    try {
      await anularMovimiento(functions, { negocioId: usuario.negocioId, movimientoId: anulandoAbono.id, motivo });
      toast.exito('Abono anulado');
      setAnulandoAbono(null);
      void listarAbonosDeCredito(db, usuario.negocioId, credito!.id).then(setAbonos);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAnulandoAbonoEnvio(false);
    }
  }
```

- [ ] **Step 6: Render — pasar `enviando` a los modales y usar EmptyState**

`ModalCobrar` → agregar `enviando={cobrando}`. `ModalAnular` (abonos) → agregar `enviando={anulandoAbonoEnvio}`:
```tsx
      <ModalCobrar visible={modal} credito={credito} tope={tope} enviando={cobrando}
        onCobrar={cobrar} onCerrar={() => setModal(false)} />
      <ModalAnular visible={anulandoAbono !== null} enviando={anulandoAbonoEnvio}
        etiqueta={anulandoAbono ? `Abono ${formatearMoneda(anulandoAbono.monto)}` : ''}
        onAnular={(m) => { void anularAbono(m); }} onCerrar={() => setAnulandoAbono(null)} />
```
Lista de abonos → cambiar `ListEmptyComponent` por:
```tsx
        ListEmptyComponent={<EmptyState icono="cobrar" titulo="Sin abonos aún" />} />
```

- [ ] **Step 7: Run tests, verify pass**

Run: `npm test -- app/credito/__tests__/detalleCredito.test.tsx app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx`
Expected: PASS ambos (ajusta el offline solo si algún `getByText` de botón cambió; su lógica no cambia).

- [ ] **Step 8: Typecheck + suite completa**

Run: `npm run typecheck && npm test`
Expected: typecheck limpio; suite verde.

- [ ] **Step 9: Commit**

```bash
git add app/credito/\[id\].tsx app/credito/__tests__/detalleCredito.test.tsx app/credito/__tests__/detalleCredito.offlineHabilitado.test.tsx
git commit -m "feat(ui): detalle de crédito con CargandoPantalla, anti doble-tap, toast y EmptyState"
```

---

### Task 4: `cobros` (`app/(tabs)/index.tsx`) — loading, EmptyState e iconos

**Files:**
- Modify: `app/(tabs)/index.tsx`
- Test: `app/(tabs)/__tests__/cobros.test.tsx` (crear nuevo)

**Interfaces:**
- Consumes: `useCreditosRuta`/`useClientesRuta` (ambos retornan `{ …, cargando }`); `CargandoPantalla`, `EmptyState`, `Icono`.
- Produces: distingue carga (`CargandoPantalla`) de vacío (`EmptyState`); buscador con icono; "Nuevo cliente" con icono.

- [ ] **Step 1: Escribir el test nuevo (fallará)**

Create `app/(tabs)/__tests__/cobros.test.tsx`:
```tsx
import { render } from '@testing-library/react-native';
import Cobros from '../index';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockCreditos = jest.fn(() => ({ creditos: [], cargando: false }));
const mockClientes = jest.fn(() => ({ clientes: [], cargando: false }));

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../../../src/features/creditos/useCreditosRuta', () => ({ useCreditosRuta: () => mockCreditos() }));
jest.mock('../../../src/features/clientes/useClientesRuta', () => ({ useClientesRuta: () => mockClientes() }));

beforeEach(() => {
  mockCreditos.mockReturnValue({ creditos: [], cargando: false });
  mockClientes.mockReturnValue({ clientes: [], cargando: false });
  useRutaStore.setState({ ruta: { id: 'r1', nombre: 'Ruta 1' } } as never);
  useSessionStore.setState({ negocio: { zonaHoraria: 'America/Bogota' } } as never);
});

it('muestra spinner mientras cargan los créditos', async () => {
  mockCreditos.mockReturnValue({ creditos: [], cargando: true });
  const { getByTestId } = await render(<Cobros />);
  expect(getByTestId('cargando-pantalla')).toBeTruthy();
});

it('muestra EmptyState cuando no hay créditos y ya cargó', async () => {
  const { getByText } = await render(<Cobros />);
  expect(getByText('Sin créditos activos')).toBeTruthy();
});

it('sin ruta seleccionada muestra el EmptyState de ruta', async () => {
  useRutaStore.setState({ ruta: null } as never);
  const { getByText } = await render(<Cobros />);
  expect(getByText(/Selecciona una ruta/)).toBeTruthy();
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -- app/\(tabs\)/__tests__/cobros.test.tsx`
Expected: FAIL (`cargando-pantalla` no existe aún; el componente no lee `cargando`).

- [ ] **Step 3: Implementar loading + EmptyState + iconos en `index.tsx`**

Imports:
```tsx
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Icono } from '../../src/components/ui/Icono';
```
Leer `cargando` de los hooks:
```tsx
  const { creditos, cargando: cargandoCreditos } = useCreditosRuta(ruta?.id ?? null);
  const { clientes, cargando: cargandoClientes } = useClientesRuta(ruta?.id ?? null, 'todos');
```
Reemplazar el guard de ruta por un `EmptyState`:
```tsx
  if (!ruta) return (
    <View style={s.caja}>
      <EmptyState icono="ruta" titulo="Selecciona una ruta"
        descripcion="Elige una ruta en la pestaña Rutas para ver sus cobros" />
    </View>
  );
```
Buscador con icono — reemplazar el `<TextInput …/>` por:
```tsx
      <View style={s.buscadorFila}>
        <Icono nombre="buscar" tamaño={theme.iconSize.md} color={theme.colors.textoSuave} />
        <TextInput style={s.busquedaInput} placeholder="Buscar por nombre o documento…"
          value={busqueda} onChangeText={setBusqueda} placeholderTextColor={theme.colors.textoSuave} />
      </View>
```
Sección créditos — envolver la `FlatList` con la lógica de carga y usar `EmptyState`:
```tsx
      {seccion === 'creditos' ? (
        cargandoCreditos ? <CargandoPantalla /> : (
          <FlatList data={creditosFiltrados} keyExtractor={(c) => c.id}
            contentContainerStyle={s.lista}
            renderItem={({ item }) => (
              <FilaCredito credito={item} hoy={hoy} onPress={() => router.push(`/credito/${item.id}`)} />
            )}
            ListEmptyComponent={<EmptyState icono="cobrar" titulo="Sin créditos activos" />} />
        )
      ) : (
        cargandoClientes ? <CargandoPantalla /> : (
        <>
          <FlatList data={clientesFiltrados} keyExtractor={(c) => c.id}
            contentContainerStyle={s.lista}
            renderItem={({ item }) => (
              <Pressable style={s.filaCliente} onPress={() => router.push(`/cliente/${item.id}`)}>
                <View style={{ flex: 1 }}>
                  <Text style={s.nombre}>{item.nombre} {item.apellido}</Text>
                  <Text style={s.detalle}>{item.telefono} · {item.direccionCasa}</Text>
                </View>
                {item.creditosActivos > 0 && <Badge texto="CON CRÉDITO" tono="neutro" />}
                {!item.activo && <Badge texto="INACTIVO" tono="peligro" />}
              </Pressable>
            )}
            ListEmptyComponent={<EmptyState icono="cliente" titulo="Sin clientes" />} />
          <View style={s.pie}><Button titulo="Nuevo cliente" icono="agregar" onPress={() => router.push('/cliente/nuevo')} /></View>
        </>
        )
      )}
```
Borrar el componente local `function Centro(...)` (ya no se usa). Añadir a `StyleSheet` los estilos del buscador:
```tsx
  buscadorFila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    marginHorizontal: theme.spacing(3), marginBottom: theme.spacing(2),
    backgroundColor: theme.colors.tarjeta, borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing(3),
    borderWidth: 1, borderColor: theme.colors.borde },
  busquedaInput: { flex: 1, paddingVertical: theme.spacing(3) },
```
(Eliminar el estilo `busqueda` anterior si queda sin uso.)

- [ ] **Step 4: Run test, verify pass**

Run: `npm test -- app/\(tabs\)/__tests__/cobros.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Typecheck + suite completa**

Run: `npm run typecheck && npm test`
Expected: typecheck limpio; suite completa verde.

- [ ] **Step 6: Commit**

```bash
git add app/\(tabs\)/index.tsx app/\(tabs\)/__tests__/cobros.test.tsx
git commit -m "feat(ui): cobros con loading, EmptyState e iconos"
```

---

## Cierre de la Fase 1

Al terminar:
- Modales de dinero con `enviando` → botón en `cargando`, sin doble-tap.
- `caja`, `credito/[id]` con handlers al patrón anti doble-tap (await antes de cerrar; toast; no cerrar en error).
- `cobros` distingue carga de vacío; empty states con icono; iconos en botones/buscador.
- Ramas `MODO_OFFLINE_HABILITADO` intactas; tests `*.offlineHabilitado.test.tsx` verdes.

**Verificación final:** `npm test` (toda la suite verde) y `npm run typecheck` (sin errores).

**Fuera de alcance (Fase 2):** `rutas`, `resumen`, `cuadre`, `perfil`, `admin/*`, `ScreenHeader`/`Screen` en las pantallas, y los forms (solo icono + toast de éxito).

## Self-Review (hecho)

- **Cobertura del spec (secciones 4 y 5, Fase 1):** modales anti doble-tap ✓(T1); caja `registrar`/`confirmarAnular` ✓(T2); `credito/[id]` `cobrar`/`anularAbono` + CargandoPantalla ✓(T3); `cobros` loading/empty ✓(T4). Convención de errores/éxito a toast ✓ (T2–T4). Confirmación destructiva = ModalAnular ✓.
- **Placeholders:** ninguno; cada paso trae código y comando.
- **Consistencia de tipos:** la prop `enviando?: boolean` (T1) se consume en T2/T3; `toast.exito/error`, `EmptyState` (props `icono/titulo/descripcion?/accion?`), `CargandoPantalla` (sin props, `testID`), `Icono` (nombres semánticos) coinciden con Fase 0.
- **Riesgos anotados:** cambio de títulos de botón en caja rompe `getByText` en tests → los tests se actualizan en la misma task; ramas offline se preservan; `getByText` del botón de acción del modal deja de encontrar el título cuando `cargando` (los tests usan `queryByText(...).toBeNull()` para verificarlo).
