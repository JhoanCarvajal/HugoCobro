# Pulido de UX — Fase 2 (Resto) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar el patrón de pulido de UX ya establecido en Fases 0 y 1 (Screen/SafeArea, header consistente, loadings, empty states, iconos, toast y robustez anti doble-tap) a las pantallas restantes: las 4 tabs de contenido, las 4 pantallas de administración, los 5 formularios, y el manejo de error en suscripciones realtime.

**Architecture:** Los 8 componentes base viven en `src/components/ui/` (+ `toast` en `src/stores/toastStore.ts`) y ya están montados globalmente (`ToastHost` en `app/_layout.tsx`). Esta fase **solo cablea** esos componentes en las pantallas que faltan; no crea componentes nuevos. Cada pantalla de contenido de tab se envuelve en `<Screen>` + `<ScreenHeader>`; las pantallas admin usan el header nativo de su `Stack` (no llevan `ScreenHeader`). Toda acción async sigue el patrón anti doble-tap único (P1). Todo feedback pasa por `toast`; las confirmaciones destructivas mantienen el `Alert` nativo.

**Tech Stack:** Expo / React Native + TypeScript, expo-router, zustand, firebase (Firestore onSnapshot), Jest + jest-expo + @testing-library/react-native. Iconos vía `@expo/vector-icons` (Ionicons) envueltos por `Icono`.

## Global Constraints

- **Modo solo-online:** `MODO_OFFLINE_HABILITADO = false`. Toda acción async valida conexión y hace fail-fast con `toast.error(...)` si no hay red (ver P1).
- **Única dependencia nueva permitida:** `@expo/vector-icons` (ya instalada en Fase 0). No agregar librerías de iconos ni de toast.
- **No adoptar `react-hook-form`:** los forms siguen con `useState` como hoy. Solo se les agrega `icono` al botón; NADA más de su lógica cambia.
- **Confirmaciones destructivas:** se mantiene el `Alert` nativo (sí/no) para anular; solo el **resultado** va a `toast`. No migrar confirmaciones a modal propio.
- **Loading = spinner simple** (`CargandoPantalla`), no skeletons.
- **Todo desde el theme:** colores por `theme.colors.*`, tamaños de icono por `theme.iconSize.*`. Ningún color/tamaño hardcodeado nuevo.
- **Dependencias:** usar `npm ci` (no `npm install` pelado) para preservar el hoisting de `expo-asset` fijado en el lockfile en Fase 0.
- **Jest gotchas (obligatorios):** emulador Firestore en puerto **8085**; toda variable referenciada dentro de un factory `jest.mock(...)` debe empezar por `mock`; **sin dynamic import** (solo `import` estático + `jest.mock` a nivel de módulo); una promesa rechazada inyectada en un mock debe llevar `.catch(() => {})` antes de usarse para evitar el falso `unhandledRejection`.
- **Comando de test individual:** `npm test -- <ruta>`. Para rutas con paréntesis del grupo `(tabs)` escaparlos: `npm test -- app/\(tabs\)/__tests__/rutas.test.tsx`. Verificación final de fase: `npm run typecheck && npm test`.

## Precondición ya cumplida (Fase 0) — verificar, NO reimplementar

- **Tab bar** (`app/(tabs)/_layout.tsx`): `tabBarIcon` por pestaña vía `Icono` + `tabBarActiveTintColor: theme.colors.primario` / `tabBarInactiveTintColor: theme.colors.textoSuave` YA están aplicados (Fase 0, commit `d011cc3`). El bullet "Tab bar con iconos + colores activos" del diseño §5 (Fase 2) ya está hecho. **Acción:** al inicio de la fase, abrir el archivo y confirmar que sigue así; no crear tarea para esto.

## Componentes base disponibles (API de referencia — no modificar)

| Componente | Ruta | API |
|---|---|---|
| `Icono` | `src/components/ui/Icono.tsx` | `<Icono nombre={NombreIcono} tamaño?={number} color?={string} testID?={string} />` |
| `Button` | `src/components/ui/Button.tsx` | `<Button titulo onPress variante?={'primario'\|'secundario'\|'peligro'} deshabilitado? cargando? icono?={NombreIcono} />`. Con `cargando`, reemplaza el texto por `<ActivityIndicator>` (el título deja de ser encontrable con `getByText`). |
| `toast` | `src/stores/toastStore.ts` | `toast.exito(msg)` / `toast.error(msg)` / `toast.info(msg)` |
| `EmptyState` | `src/components/ui/EmptyState.tsx` | `<EmptyState icono={NombreIcono} titulo descripcion? accion?={{titulo,onPress}} />`. Con `accion`, dibuja un `Button` con `icono="agregar"`. testIDs: `empty-state`, `empty-state-icon`. |
| `Screen` | `src/components/ui/Screen.tsx` | `<Screen sinPadding?>{children}</Screen>` — SafeArea (insets top/bottom) + padding horizontal + `flex:1` + fondo del theme. **Aún sin usar en ninguna pantalla.** |
| `ScreenHeader` | `src/components/ui/ScreenHeader.tsx` | `<ScreenHeader titulo accionDerecha?={ReactNode} />`. **Aún sin usar en ninguna pantalla.** |
| `CargandoPantalla` | `src/components/ui/CargandoPantalla.tsx` | `<CargandoPantalla />` — spinner full-screen, testID `cargando-pantalla`. Sin props. |

**`NombreIcono` disponibles (23):** `cobrar, gasto, ingreso, inversion, retiro, cliente, ruta, caja, resumen, cuadre, perfil, alerta, ok, error, info, buscar, agregar, cerrar, atras, adelante, chevron, anular, refinanciar`. **No existe** un icono "guardar"; para submits de formulario usar `agregar` (crear) o el icono de dominio (`cliente`, `ruta`, `cobrar`, `refinanciar`).

**Rutas de import según ubicación del archivo:**
- Desde `app/(tabs)/*.tsx` y `app/admin/*.tsx` (2 niveles): `../../src/components/ui/Screen`, `../../src/stores/toastStore`, etc.
- Desde `src/components/Form*.tsx`: `./ui/Button`, `../stores/toastStore`.
- Desde `app/cliente/*.tsx`, `app/credito/*.tsx` (2 niveles): `../../src/stores/toastStore`.

---

## Patrones compartidos (definición única — cada tarea muestra su aplicación concreta)

### P1 — Patrón anti doble-tap para toda acción async (referencia canónica: `app/(tabs)/caja.tsx:57-97`, `registrar`)

```tsx
const [enviando, setEnviando] = useState(false);

async function accion(/* args */) {
  if (enviando) return;                 // 1. guard anti doble-tap
  // ...validaciones fail-fast: toast.error(...) + return...
  if (!conectado) {                     // 2. fail-fast conexión (solo-online)
    toast.error('No hay conexión a internet, intenta de nuevo cuando se restablezca');
    return;
  }
  setEnviando(true);                    // 3. levantar flag
  try {
    await operacion();                  // 4. await ANTES de cerrar modal / navegar
    toast.exito('...');                 // 5. éxito
    cerrar() / router.back();           // 6. cerrar/navegar SOLO en éxito
  } catch (e) {
    toast.error((e as Error).message);  // 7. error: NO cerrar (permite reintentar)
  } finally {
    setEnviando(false);                 // 8. liberar flag
  }
}
// Button: cargando={enviando} deshabilitado={enviando /* || validación */}
```

### P2 — Loading de pantalla vs empty (referencia: `app/credito/[id].tsx:51`, `app/(tabs)/caja.tsx:169`)

```tsx
if (cargando) return <CargandoPantalla />;                       // aún no llega el 1er snapshot
// en la lista:  ListEmptyComponent={<EmptyState icono="..." titulo="..." />}   // snapshot vacío
```
Distingue "cargando" de "no hay datos" (hoy se confunden). Cada hook realtime de esta fase (`useRutas`, `useResumenDia`, `useAlertas`, `useUsuariosNegocio`) YA expone `cargando`; las pantallas simplemente lo ignoran. `useCuadreVigente` NO expone `cargando` (cuadre usa el `cargando` de `useResumenDia`).

### P3 — Harness de test (mocks base) — copiar de `app/(tabs)/__tests__/caja.test.tsx:1-30`

Reglas: todo `jest.mock` a nivel de módulo; variables del factory con prefijo `mock`; `render`/`fireEvent`/`waitFor` se importan igual que en el archivo de referencia (`caja.test.tsx`). Mock de toast estándar (idéntico en toda la fase; **ajustar la profundidad de la ruta** según dónde viva el test):

```tsx
const mockToastError = jest.fn();
const mockToastExito = jest.fn();
jest.mock('<ruta>/src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));
```
`<ruta>` = `../../../` desde `app/(tabs)/__tests__/` y `app/admin/__tests__/`; `../../` desde `src/components/__tests__/`. Los stores reales (`useSessionStore`, `useRutaStore`, `usePendientesStore`) NO se mockean: se inicializan con `.setState(...)` en `beforeEach`. Reset con `.mockReset()`/`.mockClear()` en `beforeEach`.

---

## File Structure

**Se modifican (no se crea código de producción nuevo):**

| Área | Archivos de producción | Test (nuevo salvo indicado) |
|---|---|---|
| Task 1 | `app/(tabs)/rutas.tsx` | `app/(tabs)/__tests__/rutas.test.tsx` |
| Task 2 | `app/(tabs)/resumen.tsx` | `app/(tabs)/__tests__/resumen.test.tsx` |
| Task 3 | `app/(tabs)/cuadre.tsx` | `app/(tabs)/__tests__/cuadre.test.tsx` (extiende si existe) |
| Task 4 | `app/(tabs)/perfil.tsx` | `app/(tabs)/__tests__/perfil.test.tsx` |
| Task 5 | `app/admin/alertas.tsx` | `app/admin/__tests__/alertas.test.tsx` |
| Task 6 | `app/admin/permisos.tsx` | `app/admin/__tests__/permisos.test.tsx` |
| Task 7 | `app/admin/rutas.tsx`, `src/components/FormRuta.tsx` | `app/admin/__tests__/rutasAdmin.test.tsx` |
| Task 8 | `app/admin/usuarios.tsx`, `src/components/FormUsuario.tsx` | `app/admin/__tests__/usuarios.test.tsx` |
| Task 9 | `src/components/FormCliente.tsx`, `app/cliente/nuevo.tsx`, `app/cliente/[id].tsx` | `app/cliente/__tests__/clienteToast.test.tsx` |
| Task 10 | `src/components/FormCredito.tsx`, `src/components/FormRefinanciar.tsx`, `app/credito/nuevo.tsx` | `app/credito/__tests__/creditoNuevoToast.test.tsx` |
| Task 11 | `src/hooks/useRutas.ts`, `src/hooks/useResumenDia.ts`, `src/features/.../cuadresService.ts`, `src/hooks/useAlertas.ts`, `src/hooks/useUsuariosNegocio.ts` (rutas exactas a confirmar en el paso 1) | `src/hooks/__tests__/realtimeError.test.ts` |

Cada archivo aparece en **una sola** tarea (los padres de FormRuta/FormUsuario se editan dentro de las tareas admin 7/8; los de FormCliente/FormCredito en 9/10).

---

### Task 1: `app/(tabs)/rutas.tsx` — Screen + ScreenHeader + CargandoPantalla + EmptyState

**Files:**
- Modify: `app/(tabs)/rutas.tsx` (45 líneas)
- Test: `app/(tabs)/__tests__/rutas.test.tsx` (nuevo)

**Estado actual:** raíz `<View style={s.caja}>` (l.20) pelada; título disperso `<Text style={s.titulo}>Rutas</Text>` (l.21); `useRutas()` (l.13) devuelve `{ rutas, cargando }` pero se usa solo `{ rutas }`; loading y empty como texto plano dentro de `ListEmptyComponent` (l.32: `{cargando ? 'Cargando…' : 'Sin rutas asignadas'}`). Pantalla read-only (solo navega). **No** necesita toast ni P1.

**Interfaces:**
- Consumes: `useRutas()` → `{ rutas: Ruta[]; cargando: boolean }`; `Screen`, `ScreenHeader`, `CargandoPantalla`, `EmptyState`.
- Produces: nada que otras tareas consuman.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/(tabs)/__tests__/rutas.test.tsx
import Rutas from '../rutas';
// (mirror render/fireEvent imports desde ../__tests__/caja.test.tsx)

const mockUseRutas = jest.fn();
jest.mock('../../../src/hooks/useRutas', () => ({ useRutas: () => mockUseRutas() }));
// stores de sesión/ruta: setState en beforeEach como en caja.test.tsx

describe('Rutas (tab)', () => {
  beforeEach(() => { mockUseRutas.mockReset(); /* setState sesión/ruta */ });

  it('muestra CargandoPantalla mientras carga el primer snapshot', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: true });
    const { getByTestId, queryByTestId } = await render(<Rutas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
    expect(queryByTestId('empty-state')).toBeNull();
  });

  it('muestra EmptyState cuando no hay rutas', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByTestId } = await render(<Rutas />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });

  it('muestra el header "Rutas"', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByText } = await render(<Rutas />);
    expect(getByText('Rutas')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run: `npm test -- app/\(tabs\)/__tests__/rutas.test.tsx`
Expected: FAIL (no existe `cargando-pantalla`/`empty-state`; hoy es texto plano).

- [ ] **Step 3: Implementar los cambios mínimos**

Imports a añadir arriba de `rutas.tsx`:
```tsx
import { Screen } from '../../src/components/ui/Screen';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
```
Usar `cargando` del hook (l.13): `const { rutas, cargando } = useRutas();`. Guard de loading (P2) antes del return principal:
```tsx
if (cargando) return <CargandoPantalla />;
```
Reemplazar la raíz `<View style={s.caja}>` + `<Text style={s.titulo}>Rutas</Text>` por:
```tsx
return (
  <Screen>
    <ScreenHeader titulo="Rutas" />
    <FlatList
      data={rutas}
      /* ...keyExtractor / renderItem existentes sin cambios... */
      ListEmptyComponent={
        <EmptyState icono="ruta" titulo="Sin rutas asignadas"
          descripcion="Cuando tengas rutas asignadas aparecerán aquí." />
      }
    />
  </Screen>
);
```
Eliminar el `s.titulo` y el manejo inline de `cargando` en `ListEmptyComponent`. Quitar de `s.caja` el `flex:1`/fondo si `Screen` ya lo aporta (dejar solo estilos de contenido que sigan usándose).

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: `npm test -- app/\(tabs\)/__tests__/rutas.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add app/\(tabs\)/rutas.tsx app/\(tabs\)/__tests__/rutas.test.tsx
git commit -m "feat(ux): Screen+header+loading+empty en tab rutas"
```

---

### Task 2: `app/(tabs)/resumen.tsx` — Screen + ScreenHeader + CargandoPantalla + EmptyState + Icono

**Files:**
- Modify: `app/(tabs)/resumen.tsx` (64 líneas)
- Test: `app/(tabs)/__tests__/resumen.test.tsx` (nuevo)

**Estado actual:** raíz `<ScrollView>` pelada (l.32); early-returns con `<View style={s.centro}><Text>…</Text></View>` para "sin permiso" (l.27) y "Selecciona una ruta" (l.29); `useResumenDia(ruta?.id, fecha)` (l.24) expone `cargando` pero se ignora; navegación de fecha con `Button` cuyos títulos son `←` (l.34) y `→` (l.36) crudos. Read-only, sin toast.

**Interfaces:**
- Consumes: `useResumenDia(rutaId, fecha)` → `{ resumen; cargando: boolean }`; `Screen`, `ScreenHeader`, `CargandoPantalla`, `EmptyState`, `Icono`.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/(tabs)/__tests__/resumen.test.tsx
import Resumen from '../resumen';
const mockUseResumenDia = jest.fn();
jest.mock('../../../src/hooks/useResumenDia', () => ({ useResumenDia: (...a: unknown[]) => mockUseResumenDia(...a) }));
// setState sesión (con permiso) + ruta seleccionada en beforeEach

describe('Resumen (tab)', () => {
  beforeEach(() => { mockUseResumenDia.mockReset(); /* setState sesión+ruta */ });

  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseResumenDia.mockReturnValue({ resumen: null, cargando: true });
    const { getByTestId } = await render(<Resumen />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin ruta seleccionada muestra EmptyState', async () => {
    // setState ruta = null en este test
    mockUseResumenDia.mockReturnValue({ resumen: null, cargando: false });
    const { getByTestId } = await render(<Resumen />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });

  it('muestra header "Resumen"', async () => {
    mockUseResumenDia.mockReturnValue({ resumen: {/* mínimo válido */}, cargando: false });
    const { getByText } = await render(<Resumen />);
    expect(getByText('Resumen')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/\(tabs\)/__tests__/resumen.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Imports (Screen, ScreenHeader, CargandoPantalla, EmptyState, Icono) como en Task 1. Usar `cargando`: `const { resumen, cargando } = useResumenDia(ruta?.id, fecha);`.
Envolver todo en `<Screen>` con `<ScreenHeader titulo="Resumen" />`. Guards con P2/EmptyState:
```tsx
if (cargando) return <CargandoPantalla />;
if (!tienePermiso) return <Screen><ScreenHeader titulo="Resumen" /><EmptyState icono="alerta" titulo="Sin permiso" descripcion="No tienes permiso para ver el resumen." /></Screen>;
if (!ruta) return <Screen><ScreenHeader titulo="Resumen" /><EmptyState icono="ruta" titulo="Selecciona una ruta" descripcion="Elige una ruta en la pestaña Rutas." /></Screen>;
```
Sustituir los `Button titulo="←"`/`"→"` (l.34/36) por botones con icono. Como `Button.icono` se dibuja a la izquierda del título, para flechas puras usar `Icono` dentro de un `Pressable`, o `Button` con `titulo=""` + `icono`:
```tsx
<Button titulo="" icono="atras" variante="secundario" onPress={diaAnterior} />
{/* ... */}
<Button titulo="" icono="adelante" variante="secundario" onPress={diaSiguiente} />
```
Mantener el `ScrollView` como hijo de `Screen` para el contenido de filas.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/\(tabs\)/__tests__/resumen.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/\(tabs\)/resumen.tsx app/\(tabs\)/__tests__/resumen.test.tsx
git commit -m "feat(ux): Screen+header+loading+empty+iconos en tab resumen"
```

---

### Task 3: `app/(tabs)/cuadre.tsx` — Screen + ScreenHeader + EmptyState + Icono + feedback inline→toast

**Files:**
- Modify: `app/(tabs)/cuadre.tsx` (118 líneas)
- Test: `app/(tabs)/__tests__/cuadre.test.tsx` (nuevo o extender si existe)

**Estado actual:** raíz `<ScrollView>` pelada (l.59); guards texto plano (l.35 sin permiso, l.37 "Selecciona una ruta"); `←`/`→` crudos (l.61/63) y `✓` crudo dentro del texto de diferencia (l.83); **feedback por estado local `mensaje`** (declarado l.29; éxito `setMensaje(...)` l.49; error `setMensaje("Error: ...")` l.52; render l.86). La acción `cerrar()` (l.43-56) YA tiene estado `cerrando` + `try/catch` y el `Button` YA usa `cargando={cerrando}` (l.88). **Solo** falta: envolver en Screen/header, EmptyState en guards, iconos, y migrar `mensaje` → `toast`.

**Interfaces:**
- Consumes: `toast` (`src/stores/toastStore`); `Screen`, `ScreenHeader`, `EmptyState`, `Icono`.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/(tabs)/__tests__/cuadre.test.tsx
import CuadreScreen from '../cuadre';
// P3 harness: mockToastExito/mockToastError + jest.mock('../../../src/stores/toastStore', ...)
const mockCerrarCuadre = jest.fn();
// jest.mock del servicio que usa cerrar() para controlar éxito/rechazo

describe('Cuadre — feedback por toast', () => {
  it('en éxito llama toast.exito y NO deja mensaje inline', async () => {
    mockCerrarCuadre.mockResolvedValue(undefined);
    const { getByText, queryByText } = await render(<CuadreScreen />);
    await fireEvent.changeText(getByTestId('money-input'), '1000');
    await fireEvent.press(getByText('Cerrar caja')); // usar el título real del botón
    await waitFor(() => expect(mockToastExito).toHaveBeenCalled());
    expect(queryByText(/^Error:/)).toBeNull();
  });

  it('en error llama toast.error', async () => {
    const rechazado = Promise.reject(new Error('no se pudo cerrar'));
    rechazado.catch(() => {});
    mockCerrarCuadre.mockReturnValue(rechazado);
    const { getByText } = await render(<CuadreScreen />);
    await fireEvent.changeText(getByTestId('money-input'), '1000');
    await fireEvent.press(getByText('Cerrar caja'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('no se pudo cerrar'));
  });
});
```
(Ajustar el título exacto del botón de cierre y el servicio mockeado leyendo `cuadre.tsx:43-56` y `88`.)

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/\(tabs\)/__tests__/cuadre.test.tsx`
Expected: FAIL (hoy usa `setMensaje`, no toast).

- [ ] **Step 3: Implementar**

Imports: `toast` + Screen/ScreenHeader/EmptyState/Icono. En `cerrar()` (l.43-56): sustituir `setMensaje("...")` de éxito (l.49) por `toast.exito('Caja cerrada')` y el `setMensaje("Error: "+...)` (l.52) por `toast.error((e as Error).message)`. Eliminar el estado `mensaje` (l.29) y su render (l.86). NO tocar `cerrando`/`cargando` (ya correctos). Envolver el contenido en `<Screen><ScreenHeader titulo="Cuadre" accionDerecha={...fecha...} /> ... </Screen>` (mover el `<Text style={s.fecha}>` a `accionDerecha` o dejarlo como subtítulo). Guards con `EmptyState` (icono `alerta` / `ruta`). Reemplazar `←`/`→` (l.61/63) por `<Button titulo="" icono="atras"/adelante" .../>` y el `✓` (l.83) por `<Icono nombre="ok" tamaño={theme.iconSize.sm} color={theme.colors.exito} />`.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/\(tabs\)/__tests__/cuadre.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/\(tabs\)/cuadre.tsx app/\(tabs\)/__tests__/cuadre.test.tsx
git commit -m "feat(ux): Screen+header+iconos+toast en tab cuadre"
```

---

### Task 4: `app/(tabs)/perfil.tsx` — Screen + ScreenHeader + Icono + "Cerrar sesión" anti doble-tap

**Files:**
- Modify: `app/(tabs)/perfil.tsx` (59 líneas)
- Test: `app/(tabs)/__tests__/perfil.test.tsx` (nuevo)

**Estado actual:** raíz `<View style={s.caja}>` (l.22); sin header; `if (!usuario) return null;` (l.20); chevron crudo `›` (`<Text style={s.chevron}>›</Text>`, l.39); **"Cerrar sesión" fire-and-forget:** `<Button titulo="Cerrar sesión" variante="peligro" onPress={() => { void logout(); }} />` (l.45) — sin `enviando`, sin `try/catch`, sin `cargando`, sin feedback de error. Este es el punto más frágil.

**Interfaces:**
- Consumes: `logout` (del store/servicio de sesión que ya se usa en l.45), `toast`; `Screen`, `ScreenHeader`, `Icono`.

- [ ] **Step 1: Escribir el test que falla (robustez)**

```tsx
// app/(tabs)/__tests__/perfil.test.tsx
import Perfil from '../perfil';
// P3 harness (toast). Mockear logout:
const mockLogout = jest.fn();
// jest.mock del módulo que exporta logout (mismo que importa perfil.tsx:45)

describe('Perfil — Cerrar sesión', () => {
  beforeEach(() => { mockLogout.mockReset(); /* setState usuario/negocio */ });

  it('un segundo tap mientras cierra NO dispara un segundo logout', async () => {
    let resolver!: () => void;
    mockLogout.mockReturnValue(new Promise<void>((r) => { resolver = r; }));
    const { getByText } = await render(<Perfil />);
    await fireEvent.press(getByText('Cerrar sesión'));
    // durante el await el título fue reemplazado por spinner → getByText ya no lo encuentra;
    // forzamos un segundo intento sobre el mismo handler no debe re-disparar:
    expect(mockLogout).toHaveBeenCalledTimes(1);
    resolver();
  });

  it('si logout falla, muestra toast.error y rehabilita el botón', async () => {
    const rechazado = Promise.reject(new Error('fallo de red'));
    rechazado.catch(() => {});
    mockLogout.mockReturnValue(rechazado);
    const { getByText } = await render(<Perfil />);
    await fireEvent.press(getByText('Cerrar sesión'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('fallo de red'));
    await waitFor(() => expect(getByText('Cerrar sesión')).toBeTruthy()); // rehabilitado
  });
});
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/\(tabs\)/__tests__/perfil.test.tsx`
Expected: FAIL (hoy `void logout()`, sin estado ni toast).

- [ ] **Step 3: Implementar (aplicar P1)**

Imports: `useState`, `toast`, Screen/ScreenHeader/Icono. Añadir estado y handler:
```tsx
const [cerrandoSesion, setCerrandoSesion] = useState(false);

async function cerrarSesion() {
  if (cerrandoSesion) return;
  setCerrandoSesion(true);
  try {
    await logout();
    // en éxito la navegación la maneja el guard de auth del root; no hace falta toast
  } catch (e) {
    toast.error((e as Error).message);
  } finally {
    setCerrandoSesion(false);
  }
}
```
Botón (l.45):
```tsx
<Button titulo="Cerrar sesión" variante="peligro" icono="cerrar"
  onPress={cerrarSesion} cargando={cerrandoSesion} deshabilitado={cerrandoSesion} />
```
Envolver en `<Screen><ScreenHeader titulo="Perfil" /> ... </Screen>`. Reemplazar `if (!usuario) return null;` (l.20) por `if (!usuario) return <CargandoPantalla />;` (import CargandoPantalla). Sustituir el chevron `›` (l.39) por `<Icono nombre="chevron" tamaño={theme.iconSize.md} color={theme.colors.textoSuave} />`.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/\(tabs\)/__tests__/perfil.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/\(tabs\)/perfil.tsx app/\(tabs\)/__tests__/perfil.test.tsx
git commit -m "feat(ux): Screen+header+iconos y anti doble-tap en Cerrar sesión (perfil)"
```

---

### Task 5: `app/admin/alertas.tsx` — CargandoPantalla + EmptyState + "Marcar resuelta" robusto (CRÍTICO)

**Files:**
- Modify: `app/admin/alertas.tsx`
- Test: `app/admin/__tests__/alertas.test.tsx` (nuevo)

**Estado actual:** `FlatList` como root pelado (l.19); `if (!negocioId) return null;` (l.15); `useAlertas()` expone `cargando` (l.22 del hook) pero la pantalla usa solo `{ alertas }` (l.14) → muestra empty prematuro; empty como `<Text>Sin alertas. Todo en orden.</Text>` (l.34); **"Marcar resuelta" fire-and-forget:** `onPress={() => { void resolverAlerta(db, negocioId, item.id); }}` (l.28-31) — sin estado de carga, error silencioso, doble-tap abierto. Servicio: `resolverAlerta(db, negocioId, alertaId): Promise<void>` (`alertasService.ts:13-15`, `updateDoc { resuelta: true }`). Admin usa header nativo (`_layout.tsx` Stack `headerShown:true`, title "Alertas") → **NO** lleva `ScreenHeader`.

**Interfaces:**
- Consumes: `useAlertas()` → `{ alertas; cargando: boolean }`; `resolverAlerta`; `toast`; `CargandoPantalla`, `EmptyState`, `Icono`.

- [ ] **Step 1: Escribir el test que falla (robustez por-id)**

```tsx
// app/admin/__tests__/alertas.test.tsx
import AdminAlertas from '../alertas';
// P3 harness (ruta ../../../src/stores/toastStore)
const mockResolverAlerta = jest.fn();
jest.mock('../../../src/features/alertas/alertasService', () => ({  // confirmar ruta real del servicio
  resolverAlerta: (...a: unknown[]) => mockResolverAlerta(...a),
}));
const mockUseAlertas = jest.fn();
jest.mock('../../../src/hooks/useAlertas', () => ({ useAlertas: () => mockUseAlertas() }));

const alerta = { id: 'a1', resuelta: false, /* campos mínimos para render */ };

describe('AdminAlertas — Marcar resuelta', () => {
  beforeEach(() => { mockResolverAlerta.mockReset(); mockToastExito.mockClear(); mockToastError.mockClear(); /* setState negocioId */ });

  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseAlertas.mockReturnValue({ alertas: [], cargando: true });
    const { getByTestId } = await render(<AdminAlertas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin alertas muestra EmptyState', async () => {
    mockUseAlertas.mockReturnValue({ alertas: [], cargando: false });
    const { getByTestId } = await render(<AdminAlertas />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });

  it('un segundo tap mientras resuelve NO dispara una segunda escritura', async () => {
    let resolver!: () => void;
    mockResolverAlerta.mockReturnValue(new Promise<void>((r) => { resolver = r; }));
    mockUseAlertas.mockReturnValue({ alertas: [alerta], cargando: false });
    const { getByText } = await render(<AdminAlertas />);
    await fireEvent.press(getByText('Marcar resuelta'));
    expect(mockResolverAlerta).toHaveBeenCalledTimes(1); // botón en spinner, no re-disparable
    resolver();
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Alerta resuelta'));
  });

  it('si falla, muestra toast.error y no lanza', async () => {
    const rechazado = Promise.reject(new Error('sin permisos'));
    rechazado.catch(() => {});
    mockResolverAlerta.mockReturnValue(rechazado);
    mockUseAlertas.mockReturnValue({ alertas: [alerta], cargando: false });
    const { getByText } = await render(<AdminAlertas />);
    await fireEvent.press(getByText('Marcar resuelta'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('sin permisos'));
  });
});
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/admin/__tests__/alertas.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar (P1 por-id con Set)**

Imports: `useState`, `toast`, `CargandoPantalla`, `EmptyState`, `Icono`. Usar `cargando`: `const { alertas, cargando } = useAlertas();`. Estado de resolución por-id y handler:
```tsx
const [resolviendo, setResolviendo] = useState<Set<string>>(new Set());

async function marcarResuelta(id: string) {
  if (resolviendo.has(id)) return;
  setResolviendo((prev) => new Set(prev).add(id));
  try {
    await resolverAlerta(db, negocioId, id);
    toast.exito('Alerta resuelta');
  } catch (e) {
    toast.error((e as Error).message);
  } finally {
    setResolviendo((prev) => { const s = new Set(prev); s.delete(id); return s; });
  }
}
```
Guard de loading: `if (cargando) return <CargandoPantalla />;` (mantener `if (!negocioId) return <CargandoPantalla />;`). Envolver el `FlatList` en un `<View style={{flex:1, backgroundColor: theme.colors.fondo}}>` (o `<Screen>` sin header — admin ya tiene header nativo). Botón "Marcar resuelta" (l.28-31):
```tsx
<Button titulo="Marcar resuelta" variante="secundario" icono="ok"
  onPress={() => { void marcarResuelta(item.id); }}
  cargando={resolviendo.has(item.id)} deshabilitado={resolviendo.has(item.id)} />
```
`ListEmptyComponent={<EmptyState icono="ok" titulo="Sin alertas" descripcion="Todo en orden." />}` reemplazando el `<Text>` (l.34).

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/admin/__tests__/alertas.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add app/admin/alertas.tsx app/admin/__tests__/alertas.test.tsx
git commit -m "fix(ux): anti doble-tap + toast + loading/empty en admin alertas (Marcar resuelta)"
```

---

### Task 6: `app/admin/permisos.tsx` — CargandoPantalla + Alert→toast

**Files:**
- Modify: `app/admin/permisos.tsx`
- Test: `app/admin/__tests__/permisos.test.tsx` (nuevo)

**Estado actual:** `ScrollView` pelado (l.42); `if (!negocioId || !matriz) return null;` (l.28) → pantalla en blanco al cargar; `guardar()` (l.34-39) YA tiene `guardando` + `try/catch/finally` y `Button cargando={guardando}` (l.58) → **anti doble-tap ya correcto**; feedback con `Alert.alert('Guardado', 'Permisos actualizados')` (l.36) y `Alert.alert('No se pudo guardar', msg)` (l.37). Header nativo → sin `ScreenHeader`.

**Interfaces:**
- Consumes: `toast`, `CargandoPantalla`.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/admin/__tests__/permisos.test.tsx
import AdminPermisos from '../permisos';
// P3 harness (toast). Mock del servicio que usa guardar() para éxito/rechazo.
const mockGuardarPermisos = jest.fn();

describe('AdminPermisos — feedback por toast', () => {
  it('en éxito llama toast.exito', async () => {
    mockGuardarPermisos.mockResolvedValue(undefined);
    const { getByText } = await render(<AdminPermisos />);
    await fireEvent.press(getByText('Guardar permisos'));
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Permisos actualizados'));
  });
  it('en error llama toast.error', async () => {
    const rechazado = Promise.reject(new Error('sin permiso'));
    rechazado.catch(() => {});
    mockGuardarPermisos.mockReturnValue(rechazado);
    const { getByText } = await render(<AdminPermisos />);
    await fireEvent.press(getByText('Guardar permisos'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('sin permiso'));
  });
});
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/admin/__tests__/permisos.test.tsx`
Expected: FAIL (hoy usa `Alert.alert`).

- [ ] **Step 3: Implementar**

Import `toast` y `CargandoPantalla`; quitar el import de `Alert` si queda sin uso. En `guardar()` (l.36-37): `Alert.alert('Guardado', 'Permisos actualizados')` → `toast.exito('Permisos actualizados')`; `Alert.alert('No se pudo guardar', msg)` → `toast.error(msg)`. Reemplazar `return null` (l.28) por: `if (!negocioId || !matriz) return <CargandoPantalla />;`. No tocar `guardando`/`cargando` (ya correctos).

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/admin/__tests__/permisos.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/permisos.tsx app/admin/__tests__/permisos.test.tsx
git commit -m "feat(ux): toast + loading en admin permisos"
```

---

### Task 7: `app/admin/rutas.tsx` + `src/components/FormRuta.tsx` — loading/empty/icono/toast

**Files:**
- Modify: `app/admin/rutas.tsx`, `src/components/FormRuta.tsx`
- Test: `app/admin/__tests__/rutasAdmin.test.tsx` (nuevo)

**Estado actual (`admin/rutas.tsx`):** `<View style={s.caja}>` (l.42) + `FlatList` (l.43); modo edición retorna `<FormRuta guardando=... />` (l.37); `if (!usuario?.negocioId) return null;` (l.20); `useRutas()` expone `cargando` pero usa solo `{ rutas }` (l.16); empty `<Text>Sin rutas. Crea la primera.</Text>` (l.50); "+ Nueva ruta" con `+` crudo en el título (l.52); `guardar()` (l.22-34) tiene `guardando`+try/catch; error `Alert.alert('No se pudo guardar', msg)` (l.32); éxito solo `setEditando(null)` (l.30, **sin feedback**). Header nativo → sin `ScreenHeader`.
**Estado actual (`FormRuta.tsx`):** `Button titulo="Guardar" onPress={guardar} cargando={p.guardando}` (l.45) — sin `icono`.

**Interfaces:**
- Consumes: `useRutas()` → `{ rutas; cargando }`; `toast`; `CargandoPantalla`, `EmptyState`.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/admin/__tests__/rutasAdmin.test.tsx
import AdminRutas from '../rutas';
const mockUseRutas = jest.fn();
jest.mock('../../../src/hooks/useRutas', () => ({ useRutas: () => mockUseRutas() }));
// P3 harness (toast). Mock del servicio de guardado usado por guardar().

describe('AdminRutas', () => {
  beforeEach(() => { mockUseRutas.mockReset(); /* setState usuario.negocioId */ });
  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: true });
    const { getByTestId } = await render(<AdminRutas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });
  it('sin rutas muestra EmptyState', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByTestId } = await render(<AdminRutas />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });
  it('al guardar con éxito llama toast.exito', async () => {
    // abrir form, completar, guardar → mock servicio resuelve
    // await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Ruta guardada'));
  });
});
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/admin/__tests__/rutasAdmin.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`admin/rutas.tsx`: import `toast`, `CargandoPantalla`, `EmptyState`. `const { rutas, cargando } = useRutas();`. Guards: `if (!usuario?.negocioId || cargando) return <CargandoPantalla />;`. En `guardar()` (l.30/32): añadir `toast.exito('Ruta guardada')` tras `setEditando(null)` en éxito; `Alert.alert('No se pudo guardar', msg)` → `toast.error(msg)`. Empty (l.50) → `<EmptyState icono="ruta" titulo="Sin rutas" descripcion="Crea la primera." accion={{ titulo: 'Nueva ruta', onPress: () => setEditando('nuevo') }} />`. Botón "+ Nueva ruta" (l.52) → `<Button titulo="Nueva ruta" icono="agregar" onPress={() => setEditando('nuevo')} />` (quitar el `+` crudo).
`FormRuta.tsx` (l.45): `<Button titulo="Guardar" icono="ruta" onPress={guardar} cargando={p.guardando} />`.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/admin/__tests__/rutasAdmin.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/rutas.tsx src/components/FormRuta.tsx app/admin/__tests__/rutasAdmin.test.tsx
git commit -m "feat(ux): loading/empty/icono/toast en admin rutas + icono en FormRuta"
```

---

### Task 8: `app/admin/usuarios.tsx` + `src/components/FormUsuario.tsx` — loading/empty/icono/toast

**Files:**
- Modify: `app/admin/usuarios.tsx`, `src/components/FormUsuario.tsx`
- Test: `app/admin/__tests__/usuarios.test.tsx` (nuevo)

**Estado actual (`admin/usuarios.tsx`):** misma forma que rutas: `<View style={s.caja}>` (l.45) + `FlatList` (l.46); `<FormUsuario guardando=... />` (l.39); `if (!usuario?.negocioId) return null;` (l.20); `useUsuariosNegocio()` expone `cargando` pero usa solo `{ usuarios }` (l.17); empty `<Text>Sin usuarios.</Text>` (l.56); "+ Nuevo usuario" con `+` crudo (l.58); `crear()` (l.22-30) y `editar()` (l.31-36) con `guardando`+try/catch; errores `Alert.alert('No se pudo crear/guardar', msg)` (l.28/34); éxito solo `setEditando(null)` (l.27/33, **sin feedback**). Header nativo.
**Estado actual (`FormUsuario.tsx`, l.63):** `Button titulo={editar ? 'Guardar cambios' : 'Crear usuario'} cargando={p.guardando}` — sin `icono`.

**Interfaces:**
- Consumes: `useUsuariosNegocio()` → `{ usuarios; cargando }`; `toast`; `CargandoPantalla`, `EmptyState`.

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/admin/__tests__/usuarios.test.tsx  (análogo a rutasAdmin.test.tsx)
import AdminUsuarios from '../usuarios';
const mockUseUsuarios = jest.fn();
jest.mock('../../../src/hooks/useUsuariosNegocio', () => ({ useUsuariosNegocio: () => mockUseUsuarios() }));
// tests: CargandoPantalla con cargando:true; EmptyState con usuarios:[]; toast.exito al crear/editar.
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/admin/__tests__/usuarios.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`admin/usuarios.tsx`: import `toast`, `CargandoPantalla`, `EmptyState`. `const { usuarios, cargando } = useUsuariosNegocio();`. `if (!usuario?.negocioId || cargando) return <CargandoPantalla />;`. En `crear()`/`editar()`: añadir `toast.exito('Usuario creado')` / `toast.exito('Usuario actualizado')` en éxito; `Alert.alert(...)` de error → `toast.error(msg)` (l.28/34). Empty (l.56) → `<EmptyState icono="cliente" titulo="Sin usuarios" accion={{ titulo: 'Nuevo usuario', onPress: () => setEditando('nuevo') }} />`. "+ Nuevo usuario" (l.58) → `<Button titulo="Nuevo usuario" icono="agregar" onPress={() => setEditando('nuevo')} />`.
`FormUsuario.tsx` (l.63): añadir `icono="cliente"` al `Button` de submit.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/admin/__tests__/usuarios.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/usuarios.tsx src/components/FormUsuario.tsx app/admin/__tests__/usuarios.test.tsx
git commit -m "feat(ux): loading/empty/icono/toast en admin usuarios + icono en FormUsuario"
```

---

### Task 9: `FormCliente` (icono) + padres `cliente/nuevo` y `cliente/[id]` (toast)

**Files:**
- Modify: `src/components/FormCliente.tsx`, `app/cliente/nuevo.tsx`, `app/cliente/[id].tsx`
- Test: `app/cliente/__tests__/clienteToast.test.tsx` (nuevo)

**Estado actual:** `FormCliente` (l.54): `Button titulo="Guardar" cargando={p.guardando} deshabilitado={!p.conectado}` — sin `icono`. Padres: `cliente/nuevo.tsx` error `Alert.alert('No se pudo guardar', …)` (l.26), éxito `router.back()` (l.24, **sin feedback**); `cliente/[id].tsx` error `Alert.alert` (l.47), éxito `router.back()` (l.45, **sin feedback**).

**Interfaces:**
- Consumes: `toast` (en los padres); `Button.icono` (en el form).

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/cliente/__tests__/clienteToast.test.tsx
import NuevoCliente from '../nuevo';
// P3 harness (ruta ../../../src/stores/toastStore). Mock del servicio de guardado.
// tests:
//  - éxito → toast.exito('Cliente guardado') y router.back()
//  - error → toast.error(msg), NO router.back()
```
(Escribir 2 tests concretos siguiendo el harness de `caja.test.tsx`: uno resuelve el servicio, otro lo rechaza con `.catch(() => {})`.)

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/cliente/__tests__/clienteToast.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`FormCliente.tsx` (l.54): añadir `icono="cliente"` al `Button`.
`cliente/nuevo.tsx`: import `toast`; en éxito (antes de `router.back()`, l.24) añadir `toast.exito('Cliente guardado')`; error (l.26) `Alert.alert(...)` → `toast.error(msg)`.
`cliente/[id].tsx`: import `toast`; en éxito (l.45) añadir `toast.exito('Cliente actualizado')`; error (l.47) `Alert.alert(...)` → `toast.error(msg)`. (Estos padres ya tienen su estado `guardando`; no cambia P1.)

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/cliente/__tests__/clienteToast.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/FormCliente.tsx app/cliente/nuevo.tsx app/cliente/\[id\].tsx app/cliente/__tests__/clienteToast.test.tsx
git commit -m "feat(ux): icono en FormCliente + toast en pantallas de cliente"
```

---

### Task 10: `FormCredito` + `FormRefinanciar` (icono) + padre `credito/nuevo` (toast)

**Files:**
- Modify: `src/components/FormCredito.tsx`, `src/components/FormRefinanciar.tsx`, `app/credito/nuevo.tsx`
- Test: `app/credito/__tests__/creditoNuevoToast.test.tsx` (nuevo)

**Estado actual:** `FormCredito` (l.68): `Button titulo="Crear crédito" cargando={p.guardando} deshabilitado={!p.conectado}` — sin `icono`. `FormRefinanciar` (l.61): `Button titulo="Refinanciar" cargando={p.guardando} deshabilitado={!p.conectado}` — sin `icono`; su padre `credito/[id].tsx` **YA emite toast** (Fase 1) → NO tocar ese padre. Padre de FormCredito `credito/nuevo.tsx`: error `Alert.alert('No se pudo crear', …)` (l.29), éxito `router.back()` (l.27, **sin feedback**).

**Interfaces:**
- Consumes: `toast` (en `credito/nuevo`); `Button.icono` (en ambos forms).

- [ ] **Step 1: Escribir el test que falla**

```tsx
// app/credito/__tests__/creditoNuevoToast.test.tsx
import NuevoCredito from '../nuevo';
// P3 harness. tests:
//  - éxito → toast.exito('Crédito creado') + router.back()
//  - error → toast.error(msg), NO router.back()
```

- [ ] **Step 2: Correr y verificar fallo**

Run: `npm test -- app/credito/__tests__/creditoNuevoToast.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`FormCredito.tsx` (l.68): añadir `icono="cobrar"` al `Button` de "Crear crédito".
`FormRefinanciar.tsx` (l.61): añadir `icono="refinanciar"` al `Button` de "Refinanciar".
`credito/nuevo.tsx`: import `toast`; éxito (l.27) añadir `toast.exito('Crédito creado')`; error (l.29) `Alert.alert(...)` → `toast.error(msg)`. **No** tocar `credito/[id].tsx` (ya migrado en Fase 1).

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npm test -- app/credito/__tests__/creditoNuevoToast.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/FormCredito.tsx src/components/FormRefinanciar.tsx app/credito/nuevo.tsx app/credito/__tests__/creditoNuevoToast.test.tsx
git commit -m "feat(ux): iconos en FormCredito/FormRefinanciar + toast en crédito nuevo"
```

---

### Task 11: Error en suscripciones realtime → `toast.error` discreto (diseño §4.4)

**Files:**
- Modify (confirmar rutas exactas en el Step 1): `src/hooks/useRutas.ts`, `src/hooks/useResumenDia.ts`, el servicio de cuadre (`observarCuadreVigente`, referido como `cuadresService.ts:30`), `src/hooks/useAlertas.ts`, `src/hooks/useUsuariosNegocio.ts`
- Test: `src/hooks/__tests__/realtimeError.test.ts` (nuevo)

**Estado actual:** TODOS los `onSnapshot` del repo pasan solo el callback de éxito, SIN callback de error (confirmado: `useRutas.ts:17`, `useResumenDia.ts:19`, `cuadresService.ts:30`, `useAlertas.ts:17`, `useUsuariosNegocio.ts`). En Fase 1 se dejó fuera de alcance; aquí se completa la convención §4.4: **fallo de suscripción → `toast.error` discreto sin romper la pantalla** (se mantiene `cargando=false` y datos vacíos/últimos conocidos).

**Interfaces:**
- Consumes: `toast` (`src/stores/toastStore`).
- Produces: cada hook sigue devolviendo la misma forma (`{ …, cargando }`); no cambia su API pública.

- [ ] **Step 1: Localizar las firmas exactas**

Run: `grep -rn "onSnapshot(" src/`
Expected: lista de las llamadas `onSnapshot(query, onNext)` sin `onError`. Anotar la ruta/línea real de cada una (la tabla de arriba usa nombres del diseño; confirmar).

- [ ] **Step 2: Escribir el test que falla (un hook representativo: `useRutas`)**

```ts
// src/hooks/__tests__/realtimeError.test.ts
import { renderHook } from '@testing-library/react-native'; // o el helper usado en el repo
const mockToastError = jest.fn();
jest.mock('../../stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: jest.fn(), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));
let capturedOnError: (e: Error) => void;
jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  onSnapshot: (_q: unknown, _onNext: unknown, onError: (e: Error) => void) => {
    capturedOnError = onError; return () => {};
  },
  collection: jest.fn(), query: jest.fn(), where: jest.fn(), doc: jest.fn(),
}));

it('useRutas: si la suscripción falla, emite toast.error y no crashea', () => {
  const { result } = renderHook(() => useRutas());
  capturedOnError(new Error('permiso denegado'));
  expect(mockToastError).toHaveBeenCalledWith('No se pudieron cargar los datos en tiempo real');
  expect(result.current.cargando).toBe(false);
});
```
(Ajustar mocks de firestore a los símbolos que realmente importa `useRutas.ts`.)

- [ ] **Step 3: Correr y verificar fallo**

Run: `npm test -- src/hooks/__tests__/realtimeError.test.ts`
Expected: FAIL (hoy `onSnapshot` no recibe tercer arg).

- [ ] **Step 4: Implementar en los 5 sitios**

Patrón único a añadir como tercer argumento de cada `onSnapshot(query, onNext, onError)`:
```ts
import { toast } from '../stores/toastStore'; // ajustar ruta relativa por archivo
// ...
onSnapshot(
  q,
  (snap) => { /* callback existente sin cambios */ setCargando(false); },
  (_e) => {
    setCargando(false);
    toast.error('No se pudieron cargar los datos en tiempo real');
  },
);
```
Aplicarlo en los 5 archivos localizados en el Step 1. Mensaje idéntico en todos (discreto y genérico, §4.4).

- [ ] **Step 5: Correr y verificar que pasa**

Run: `npm test -- src/hooks/__tests__/realtimeError.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/useRutas.ts src/hooks/useResumenDia.ts src/hooks/useAlertas.ts src/hooks/useUsuariosNegocio.ts src/**/cuadresService.ts src/hooks/__tests__/realtimeError.test.ts
git commit -m "feat(ux): toast.error discreto ante fallo de suscripción realtime (diseño §4.4)"
```

---

## Cierre de fase

- [ ] **Verificación completa:** `npm run typecheck && npm test` → toda la suite verde (los 98 tests previos + los nuevos de Fase 2).
- [ ] Actualizar `.superpowers/sdd/progress.md` con el resultado de cada tarea.
- [ ] (Opcional, riesgo §9) Confirmar que `@expo/vector-icons` resuelve la fuente en un build local: `npm run build:apk`.

## Self-Review (hecho por el autor del plan)

**1. Cobertura del diseño §5 Fase 2:**
- "Tab bar con iconos + colores activos" → ya hecho en Fase 0 (verificación, sin tarea). ✔
- "`rutas`, `resumen`, `cuadre`, `perfil` → Screen/SafeArea, ScreenHeader, EmptyState, iconos, loadings, toast" → Tasks 1-4. ✔
- "`admin/*` (rutas, usuarios, permisos, alertas) → iconos, toast, loadings, robustez en Marcar resuelta" → Tasks 5-8. ✔ (admin usa header nativo → sin ScreenHeader, decisión documentada).
- "Forms → icono al botón + toast de éxito" → Tasks 7-10 (FormRuta/FormUsuario en 7/8; FormCliente/FormCredito/FormRefinanciar en 9/10). ✔
- §4.4 error realtime → Task 11 (incluido por decisión del usuario). ✔

**2. Placeholders:** los bloques marcados con comentarios `// ...` en tests se refieren a completar aserciones siguiendo el harness ya definido (P3) y el archivo de referencia `caja.test.tsx`; los pasos de implementación llevan código concreto. Rutas de servicios en Tasks 5-11 se confirman en su Step 1 con `grep` antes de mockear (algunas rutas del repo se documentan por nombre del diseño, no verificadas al 100%).

**3. Consistencia de tipos/nombres:** `cargando` es el nombre real del flag en `useRutas`/`useResumenDia`/`useAlertas`/`useUsuariosNegocio`; `useCuadreVigente` no lo expone (cuadre usa el de `useResumenDia`). `NombreIcono` usados existen todos en `MAPA_ICONOS`. `toast.exito`/`toast.error` firmas correctas. Cada archivo aparece en una sola tarea.

**4. Ambigüedad:** admin NO lleva `Screen`/`ScreenHeader` (header nativo del Stack); las tabs SÍ. Los mensajes de toast quedan fijados por tarea. El icono de cada submit queda elegido (no hay icono "guardar": se usa el de dominio).
