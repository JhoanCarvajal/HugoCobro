# Pulido de UX — Fase 0 (Fundamentos) — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear los componentes base de UI (iconos, toast, empty state, loading, SafeArea, header) que las Fases 1 y 2 aplicarán pantalla por pantalla.

**Architecture:** Se añaden componentes puros y aislados en `src/components/ui/`, cada uno con una sola responsabilidad y su test unitario. El feedback (toast) vive en un store zustand puro + un host montado una vez en el layout raíz. Nada de esto cambia todavía el comportamiento de las pantallas existentes; solo `app/_layout.tsx` (monta SafeAreaProvider + ToastHost) y `app/(tabs)/_layout.tsx` (iconos de tabs) se tocan al final.

**Tech Stack:** Expo ~57, React 19.2, React Native 0.86, TypeScript, zustand ^5, react-native-safe-area-context ~5.7, @expo/vector-icons (nueva), Jest + jest-expo + @testing-library/react-native.

## Global Constraints

- **Única dependencia nueva permitida:** `@expo/vector-icons` (instalar con `npx expo install @expo/vector-icons`). Ninguna otra.
- **Colores, spacing, radius y fontSize SOLO desde `src/theme.ts`.** Nunca hardcodear valores. `theme.spacing(n) = n*4`.
- **Stores con zustand ^5** (patrón existente en `src/stores/`).
- **Iconos por nombre semántico**, nunca strings crudos de Ionicons dentro de pantallas.
- **Tests de UI sin emulador:** nombre `*.test.tsx` (NO `*.emulator.test.tsx`). Corren con `npm test`.
- **Patrón de test:** `@testing-library/react-native` con `render`, `fireEvent.press`, `getByText`/`getByTestId`; envolver interacciones en `await` (como en `src/components/ui/__tests__/Button.test.tsx`).
- **App en modo solo-online** (no hay que considerar rutas offline en estos componentes).
- Un componente por archivo, con una sola responsabilidad.

## Paleta del theme (referencia, ya existe en `src/theme.ts`)

```
colors: fondo #F6F7F9, tarjeta #FFFFFF, texto #1B1E23, textoSuave #6B7280,
        primario #2563EB, exito #16A34A, alerta #D97706, peligro #DC2626,
        borde #E5E7EB, deshabilitado #9CA3AF
radius: { sm: 8, md: 12, lg: 16 }
fontSize: { xs: 12, sm: 14, md: 16, lg: 20, xl: 26 }
```

---

### Task 1: Componente `Icono` + instalación de `@expo/vector-icons`

**Files:**
- Modify: `package.json` (agrega dependencia vía comando)
- Create: `src/components/ui/Icono.tsx`
- Test: `src/components/ui/__tests__/Icono.test.tsx`

**Interfaces:**
- Consumes: `@expo/vector-icons` (`Ionicons`), `src/theme.ts`.
- Produces:
  - `export const MAPA_ICONOS` (objeto `as const`, nombre semántico → nombre Ionicons)
  - `export type NombreIcono = keyof typeof MAPA_ICONOS`
  - `export function Icono(p: { nombre: NombreIcono; tamaño?: number; color?: string; testID?: string })`

- [ ] **Step 1: Instalar la dependencia**

Run: `npx expo install @expo/vector-icons`
Expected: `package.json` queda con `@expo/vector-icons` en dependencies; sin errores.

- [ ] **Step 2: Escribir el test que falla**

Create `src/components/ui/__tests__/Icono.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { Icono, MAPA_ICONOS } from '../Icono';

it('mapea nombres semánticos a iconos de Ionicons', () => {
  expect(MAPA_ICONOS.cobrar).toBe('cash');
  expect(MAPA_ICONOS.ok).toBe('checkmark-circle');
  expect(MAPA_ICONOS.error).toBe('close-circle');
  expect(MAPA_ICONOS.ruta).toBe('map');
});

it('renderiza sin crash y respeta testID', async () => {
  const { getByTestId } = await render(<Icono nombre="cobrar" testID="ic" />);
  expect(getByTestId('ic')).toBeTruthy();
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/Icono.test.tsx`
Expected: FAIL con "Cannot find module '../Icono'".

- [ ] **Step 4: Implementar `Icono.tsx`**

Create `src/components/ui/Icono.tsx`:

```tsx
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../theme';

export const MAPA_ICONOS = {
  cobrar: 'cash',
  gasto: 'arrow-up',
  ingreso: 'arrow-down',
  inversion: 'trending-up',
  retiro: 'trending-down',
  cliente: 'person',
  ruta: 'map',
  caja: 'wallet',
  resumen: 'bar-chart',
  cuadre: 'checkmark-done',
  perfil: 'person-circle',
  alerta: 'warning',
  ok: 'checkmark-circle',
  error: 'close-circle',
  info: 'information-circle',
  buscar: 'search',
  agregar: 'add',
  cerrar: 'close',
  atras: 'chevron-back',
  adelante: 'chevron-forward',
  chevron: 'chevron-forward',
  anular: 'close-circle',
  refinanciar: 'refresh',
} as const;

export type NombreIcono = keyof typeof MAPA_ICONOS;

export function Icono(p: { nombre: NombreIcono; tamaño?: number; color?: string; testID?: string }) {
  return (
    <Ionicons
      name={MAPA_ICONOS[p.nombre]}
      size={p.tamaño ?? 20}
      color={p.color ?? theme.colors.texto}
      testID={p.testID}
    />
  );
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/Icono.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json src/components/ui/Icono.tsx src/components/ui/__tests__/Icono.test.tsx
git commit -m "feat(ui): componente Icono con @expo/vector-icons y mapa semántico"
```

---

### Task 2: Extender `Button` con prop `icono`

**Files:**
- Modify: `src/components/ui/Button.tsx`
- Test: `src/components/ui/__tests__/Button.test.tsx` (agregar caso)

**Interfaces:**
- Consumes: `Icono`, `NombreIcono` de `./Icono`.
- Produces: `Button` gana prop opcional `icono?: NombreIcono`. Cuando se pasa, renderiza `<Icono>` a la izquierda del título con `testID="btn-icono"` y el color del texto de la variante.

Contexto — `Button.tsx` actual:
```tsx
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../../theme';

const FONDOS = { primario: theme.colors.primario, secundario: theme.colors.tarjeta, peligro: theme.colors.peligro };

export function Button(p: {
  titulo: string; onPress: () => void;
  variante?: 'primario' | 'secundario' | 'peligro';
  deshabilitado?: boolean; cargando?: boolean;
}) {
  const variante = p.variante ?? 'primario';
  const inactivo = p.deshabilitado || p.cargando;
  return (
    <Pressable
      onPress={p.onPress}
      disabled={inactivo}
      style={[s.base, { backgroundColor: inactivo ? theme.colors.deshabilitado : FONDOS[variante] },
        variante === 'secundario' && s.secundario]}
    >
      {p.cargando ? <ActivityIndicator color="#fff" /> : (
        <Text style={[s.texto, variante === 'secundario' && { color: theme.colors.texto }]}>{p.titulo}</Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { padding: theme.spacing(3), borderRadius: theme.radius.md, alignItems: 'center' },
  secundario: { borderWidth: 1, borderColor: theme.colors.borde },
  texto: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: '600' },
});
```

- [ ] **Step 1: Escribir el test que falla**

Add to `src/components/ui/__tests__/Button.test.tsx` (los imports `render`/`fireEvent` y `Button` ya están al inicio del archivo; no agregar imports nuevos):

```tsx
it('muestra el icono cuando se pasa la prop icono', async () => {
  const { getByTestId, getByText } = await render(
    <Button titulo="Cobrar" onPress={() => {}} icono="cobrar" />,
  );
  expect(getByTestId('btn-icono')).toBeTruthy();
  expect(getByText('Cobrar')).toBeTruthy();
});

it('oculta título e icono mientras carga', async () => {
  const { queryByText, queryByTestId } = await render(
    <Button titulo="Cobrar" onPress={() => {}} icono="cobrar" cargando />,
  );
  expect(queryByText('Cobrar')).toBeNull();
  expect(queryByTestId('btn-icono')).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/Button.test.tsx`
Expected: FAIL en el nuevo caso ("Unable to find element with testID: btn-icono").

- [ ] **Step 3: Implementar el cambio en `Button.tsx`**

Reemplazar el archivo por:

```tsx
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { Icono, NombreIcono } from './Icono';

const FONDOS = { primario: theme.colors.primario, secundario: theme.colors.tarjeta, peligro: theme.colors.peligro };

export function Button(p: {
  titulo: string; onPress: () => void;
  variante?: 'primario' | 'secundario' | 'peligro';
  deshabilitado?: boolean; cargando?: boolean;
  icono?: NombreIcono;
}) {
  const variante = p.variante ?? 'primario';
  const inactivo = p.deshabilitado || p.cargando;
  const colorTexto = variante === 'secundario' ? theme.colors.texto : '#fff';
  return (
    <Pressable
      onPress={p.onPress}
      disabled={inactivo}
      style={[s.base, { backgroundColor: inactivo ? theme.colors.deshabilitado : FONDOS[variante] },
        variante === 'secundario' && s.secundario]}
    >
      {p.cargando ? <ActivityIndicator color="#fff" /> : (
        <View style={s.fila}>
          {p.icono && <Icono nombre={p.icono} tamaño={18} color={colorTexto} testID="btn-icono" />}
          <Text style={[s.texto, { color: colorTexto }]}>{p.titulo}</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { padding: theme.spacing(3), borderRadius: theme.radius.md, alignItems: 'center' },
  secundario: { borderWidth: 1, borderColor: theme.colors.borde },
  fila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) },
  texto: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: '600' },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/Button.test.tsx`
Expected: PASS (los 3 tests: el original + los 2 nuevos).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/Button.tsx src/components/ui/__tests__/Button.test.tsx
git commit -m "feat(ui): Button acepta icono opcional a la izquierda del título"
```

---

### Task 3: Store de toast (`toastStore`)

**Files:**
- Create: `src/stores/toastStore.ts`
- Test: `src/stores/__tests__/toastStore.test.ts`

**Interfaces:**
- Consumes: `zustand`.
- Produces:
  - `export type Tono = 'exito' | 'error' | 'info'`
  - `export const useToastStore` — estado `{ visible: boolean; mensaje: string; tono: Tono; mostrar: (mensaje: string, tono: Tono) => void; ocultar: () => void }`
  - `export const toast = { exito(mensaje: string), error(mensaje: string), info(mensaje: string) }`

Nota: el store es **puro** (sin timers). El auto-hide lo maneja `ToastHost` (Task 4).

- [ ] **Step 1: Escribir el test que falla**

Create `src/stores/__tests__/toastStore.test.ts`:

```ts
import { useToastStore, toast } from '../toastStore';

beforeEach(() => useToastStore.getState().ocultar());

it('inicia oculto', () => {
  expect(useToastStore.getState().visible).toBe(false);
});

it('toast.exito muestra mensaje con tono exito', () => {
  toast.exito('Cobro registrado');
  const st = useToastStore.getState();
  expect(st.visible).toBe(true);
  expect(st.mensaje).toBe('Cobro registrado');
  expect(st.tono).toBe('exito');
});

it('toast.error usa tono error y ocultar cierra', () => {
  toast.error('Falló el cobro');
  expect(useToastStore.getState().tono).toBe('error');
  useToastStore.getState().ocultar();
  expect(useToastStore.getState().visible).toBe(false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/stores/__tests__/toastStore.test.ts`
Expected: FAIL con "Cannot find module '../toastStore'".

- [ ] **Step 3: Implementar `toastStore.ts`**

Create `src/stores/toastStore.ts`:

```ts
import { create } from 'zustand';

export type Tono = 'exito' | 'error' | 'info';

type Estado = {
  visible: boolean;
  mensaje: string;
  tono: Tono;
  mostrar: (mensaje: string, tono: Tono) => void;
  ocultar: () => void;
};

export const useToastStore = create<Estado>((set) => ({
  visible: false,
  mensaje: '',
  tono: 'info',
  mostrar: (mensaje, tono) => set({ visible: true, mensaje, tono }),
  ocultar: () => set({ visible: false }),
}));

export const toast = {
  exito: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'exito'),
  error: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'error'),
  info: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'info'),
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/stores/__tests__/toastStore.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/stores/toastStore.ts src/stores/__tests__/toastStore.test.ts
git commit -m "feat(ui): toastStore (zustand) con helpers exito/error/info"
```

---

### Task 4: `ToastHost` (overlay + auto-hide)

**Files:**
- Create: `src/components/ui/ToastHost.tsx`
- Test: `src/components/ui/__tests__/ToastHost.test.tsx`

**Interfaces:**
- Consumes: `useToastStore`, `Tono` de `../../stores/toastStore`; `Icono` de `./Icono`; `useSafeAreaInsets` de `react-native-safe-area-context`; `theme`.
- Produces: `export function ToastHost()`. Se auto-oculta a los 3000 ms. Debe montarse una vez en el layout raíz.

- [ ] **Step 1: Escribir el test que falla**

Create `src/components/ui/__tests__/ToastHost.test.tsx`:

```tsx
import { act, render } from '@testing-library/react-native';
import { ToastHost } from '../ToastHost';
import { toast, useToastStore } from '../../../stores/toastStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  useToastStore.getState().ocultar();
});
afterEach(() => jest.useRealTimers());

it('muestra el mensaje y se auto-oculta a los 3s', async () => {
  const { queryByText } = await render(<ToastHost />);
  expect(queryByText('Cobro registrado')).toBeNull();

  await act(async () => { toast.exito('Cobro registrado'); });
  expect(queryByText('Cobro registrado')).toBeTruthy();

  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(queryByText('Cobro registrado')).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/ToastHost.test.tsx`
Expected: FAIL con "Cannot find module '../ToastHost'".

- [ ] **Step 3: Implementar `ToastHost.tsx`**

Create `src/components/ui/ToastHost.tsx`:

```tsx
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { Tono, useToastStore } from '../../stores/toastStore';
import { Icono, NombreIcono } from './Icono';

const COLOR: Record<Tono, string> = {
  exito: theme.colors.exito,
  error: theme.colors.peligro,
  info: theme.colors.primario,
};
const ICONO: Record<Tono, NombreIcono> = { exito: 'ok', error: 'error', info: 'info' };

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const visible = useToastStore((s) => s.visible);
  const mensaje = useToastStore((s) => s.mensaje);
  const tono = useToastStore((s) => s.tono);
  const ocultar = useToastStore((s) => s.ocultar);

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(ocultar, 3000);
    return () => clearTimeout(id);
  }, [visible, mensaje, ocultar]);

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={[s.contenedor, { bottom: insets.bottom + theme.spacing(4) }]}>
      <View style={[s.toast, { backgroundColor: COLOR[tono] }]}>
        <Icono nombre={ICONO[tono]} tamaño={18} color="#fff" />
        <Text style={s.texto}>{mensaje}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { position: 'absolute', left: theme.spacing(4), right: theme.spacing(4), alignItems: 'center' },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    paddingVertical: theme.spacing(3), paddingHorizontal: theme.spacing(4),
    borderRadius: theme.radius.md, maxWidth: '100%',
  },
  texto: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: '600', flexShrink: 1 },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/ToastHost.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/ToastHost.tsx src/components/ui/__tests__/ToastHost.test.tsx
git commit -m "feat(ui): ToastHost overlay con auto-hide a 3s"
```

---

### Task 5: `EmptyState`

**Files:**
- Create: `src/components/ui/EmptyState.tsx`
- Test: `src/components/ui/__tests__/EmptyState.test.tsx`

**Interfaces:**
- Consumes: `Icono`, `NombreIcono` de `./Icono`; `Button` de `./Button`; `theme`.
- Produces: `export function EmptyState(p: { icono: NombreIcono; titulo: string; descripcion?: string; accion?: { titulo: string; onPress: () => void } })`.

- [ ] **Step 1: Escribir el test que falla**

Create `src/components/ui/__tests__/EmptyState.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { EmptyState } from '../EmptyState';

it('muestra título y descripción', async () => {
  const { getByText } = await render(
    <EmptyState icono="cliente" titulo="Sin clientes" descripcion="Crea el primero" />,
  );
  expect(getByText('Sin clientes')).toBeTruthy();
  expect(getByText('Crea el primero')).toBeTruthy();
});

it('dispara la acción cuando se toca el CTA', async () => {
  const onPress = jest.fn();
  const { getByText } = await render(
    <EmptyState icono="cliente" titulo="Sin clientes" accion={{ titulo: 'Nuevo cliente', onPress }} />,
  );
  await fireEvent.press(getByText('Nuevo cliente'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/EmptyState.test.tsx`
Expected: FAIL con "Cannot find module '../EmptyState'".

- [ ] **Step 3: Implementar `EmptyState.tsx`**

Create `src/components/ui/EmptyState.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { Button } from './Button';
import { Icono, NombreIcono } from './Icono';

export function EmptyState(p: {
  icono: NombreIcono;
  titulo: string;
  descripcion?: string;
  accion?: { titulo: string; onPress: () => void };
}) {
  return (
    <View style={s.contenedor}>
      <Icono nombre={p.icono} tamaño={48} color={theme.colors.textoSuave} />
      <Text style={s.titulo}>{p.titulo}</Text>
      {p.descripcion ? <Text style={s.desc}>{p.descripcion}</Text> : null}
      {p.accion ? (
        <View style={s.accion}>
          <Button titulo={p.accion.titulo} onPress={p.accion.onPress} icono="agregar" />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing(6), gap: theme.spacing(2) },
  titulo: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto, marginTop: theme.spacing(2) },
  desc: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, textAlign: 'center' },
  accion: { marginTop: theme.spacing(3), alignSelf: 'stretch' },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/EmptyState.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/EmptyState.tsx src/components/ui/__tests__/EmptyState.test.tsx
git commit -m "feat(ui): EmptyState con icono, título, descripción y CTA opcional"
```

---

### Task 6: `CargandoPantalla`

**Files:**
- Create: `src/components/ui/CargandoPantalla.tsx`
- Test: `src/components/ui/__tests__/CargandoPantalla.test.tsx`

**Interfaces:**
- Consumes: `theme`.
- Produces: `export function CargandoPantalla()`. Spinner centrado con `testID="cargando-pantalla"`.

- [ ] **Step 1: Escribir el test que falla**

Create `src/components/ui/__tests__/CargandoPantalla.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { CargandoPantalla } from '../CargandoPantalla';

it('renderiza un indicador centrado', async () => {
  const { getByTestId } = await render(<CargandoPantalla />);
  expect(getByTestId('cargando-pantalla')).toBeTruthy();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/CargandoPantalla.test.tsx`
Expected: FAIL con "Cannot find module '../CargandoPantalla'".

- [ ] **Step 3: Implementar `CargandoPantalla.tsx`**

Create `src/components/ui/CargandoPantalla.tsx`:

```tsx
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { theme } from '../../theme';

export function CargandoPantalla() {
  return (
    <View style={s.contenedor} testID="cargando-pantalla">
      <ActivityIndicator size="large" color={theme.colors.primario} />
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/CargandoPantalla.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/CargandoPantalla.tsx src/components/ui/__tests__/CargandoPantalla.test.tsx
git commit -m "feat(ui): CargandoPantalla (spinner centrado)"
```

---

### Task 7: `Screen` (wrapper con SafeArea)

**Files:**
- Create: `src/components/ui/Screen.tsx`
- Test: `src/components/ui/__tests__/Screen.test.tsx`

**Interfaces:**
- Consumes: `useSafeAreaInsets` de `react-native-safe-area-context`; `theme`.
- Produces: `export function Screen(p: { children: React.ReactNode; sinPadding?: boolean })`. Aplica `paddingTop = insets.top` (y bottom) y fondo del theme. Con `sinPadding`, no agrega padding horizontal interno (para pantallas con listas a ancho completo).

- [ ] **Step 1: Escribir el test que falla**

Create `src/components/ui/__tests__/Screen.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Screen } from '../Screen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));

it('renderiza sus children', async () => {
  const { getByText } = await render(<Screen><Text>Hola</Text></Screen>);
  expect(getByText('Hola')).toBeTruthy();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/Screen.test.tsx`
Expected: FAIL con "Cannot find module '../Screen'".

- [ ] **Step 3: Implementar `Screen.tsx`**

Create `src/components/ui/Screen.tsx`:

```tsx
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';

export function Screen(p: { children: ReactNode; sinPadding?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        s.base,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
        !p.sinPadding && s.padding,
      ]}
    >
      {p.children}
    </View>
  );
}

const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: theme.colors.fondo },
  padding: { paddingHorizontal: theme.spacing(4) },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/Screen.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/Screen.tsx src/components/ui/__tests__/Screen.test.tsx
git commit -m "feat(ui): Screen wrapper con SafeArea y fondo del theme"
```

---

### Task 8: `ScreenHeader`

**Files:**
- Create: `src/components/ui/ScreenHeader.tsx`
- Test: `src/components/ui/__tests__/ScreenHeader.test.tsx`

**Interfaces:**
- Consumes: `theme`.
- Produces: `export function ScreenHeader(p: { titulo: string; accionDerecha?: React.ReactNode })`.

- [ ] **Step 1: Escribir el test que falla**

Create `src/components/ui/__tests__/ScreenHeader.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ScreenHeader } from '../ScreenHeader';

it('muestra el título y la acción derecha', async () => {
  const { getByText } = await render(
    <ScreenHeader titulo="Caja" accionDerecha={<Text>Editar</Text>} />,
  );
  expect(getByText('Caja')).toBeTruthy();
  expect(getByText('Editar')).toBeTruthy();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/ui/__tests__/ScreenHeader.test.tsx`
Expected: FAIL con "Cannot find module '../ScreenHeader'".

- [ ] **Step 3: Implementar `ScreenHeader.tsx`**

Create `src/components/ui/ScreenHeader.tsx`:

```tsx
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

export function ScreenHeader(p: { titulo: string; accionDerecha?: ReactNode }) {
  return (
    <View style={s.fila}>
      <Text style={s.titulo}>{p.titulo}</Text>
      {p.accionDerecha ? <View>{p.accionDerecha}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fila: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: theme.spacing(3),
  },
  titulo: { fontSize: theme.fontSize.xl, fontWeight: '700', color: theme.colors.texto },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/ui/__tests__/ScreenHeader.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/ScreenHeader.tsx src/components/ui/__tests__/ScreenHeader.test.tsx
git commit -m "feat(ui): ScreenHeader con título y acción derecha opcional"
```

---

### Task 9: Montar `SafeAreaProvider` + `ToastHost` en el layout raíz

**Files:**
- Modify: `app/_layout.tsx`

**Interfaces:**
- Consumes: `SafeAreaProvider` de `react-native-safe-area-context`; `ToastHost` de `../src/components/ui/ToastHost`.
- Produces: el árbol de la app queda envuelto en `SafeAreaProvider` con `ToastHost` montado una vez (sobre `Slot`, para overlay). Habilita `useSafeAreaInsets` en `Screen`/`ToastHost` en runtime.

Contexto — `app/_layout.tsx` actual retorna:
```tsx
if (cargando) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" /></View>;
return <Slot />;
```

- [ ] **Step 1: Modificar el `return` de `RootLayout`**

Agregar imports al inicio del archivo:
```tsx
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '../src/components/ui/ToastHost';
```

Reemplazar el bloque final (`if (cargando)…return <Slot />;`) por:
```tsx
  return (
    <SafeAreaProvider>
      {cargando ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <Slot />
      )}
      <ToastHost />
    </SafeAreaProvider>
  );
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 3: Correr toda la suite (no debe romper nada)**

Run: `npm test`
Expected: PASS (todos los tests, incluidos los nuevos de Tasks 1-8).

- [ ] **Step 4: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat(ui): montar SafeAreaProvider y ToastHost en el layout raíz"
```

---

### Task 10: Iconos y colores en el tab bar

**Files:**
- Modify: `app/(tabs)/_layout.tsx`

**Interfaces:**
- Consumes: `Icono` de `../../src/components/ui/Icono`; `theme`.
- Produces: cada `Tabs.Screen` gana `tabBarIcon`; el `Tabs` gana `tabBarActiveTintColor`/`tabBarInactiveTintColor`. Sin cambios de lógica de visibilidad (`href`).

Contexto — el `return` actual de `TabsLayout`:
```tsx
return (
  <Tabs screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: mostrarRutas ? undefined : null }} />
    <Tabs.Screen name="index" options={{ title: 'Cobros' }} />
    <Tabs.Screen name="caja" options={{ title: 'Caja' }} />
    <Tabs.Screen name="resumen" options={{ title: 'Resumen' }} />
    <Tabs.Screen name="cuadre" options={{ title: 'Cuadre', href: esTrabajador ? null : undefined }} />
    <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
  </Tabs>
);
```

- [ ] **Step 1: Agregar imports**

Al inicio del archivo:
```tsx
import { Icono, NombreIcono } from '../../src/components/ui/Icono';
import { theme } from '../../src/theme';
```

- [ ] **Step 2: Reemplazar el `return`**

```tsx
  const icono = (nombre: NombreIcono) => ({ color, size }: { color: string; size: number }) => (
    <Icono nombre={nombre} color={color} tamaño={size} />
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primario,
        tabBarInactiveTintColor: theme.colors.textoSuave,
      }}
    >
      <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: mostrarRutas ? undefined : null, tabBarIcon: icono('ruta') }} />
      <Tabs.Screen name="index" options={{ title: 'Cobros', tabBarIcon: icono('cobrar') }} />
      <Tabs.Screen name="caja" options={{ title: 'Caja', tabBarIcon: icono('caja') }} />
      <Tabs.Screen name="resumen" options={{ title: 'Resumen', tabBarIcon: icono('resumen') }} />
      <Tabs.Screen name="cuadre" options={{ title: 'Cuadre', href: esTrabajador ? null : undefined, tabBarIcon: icono('cuadre') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icono('perfil') }} />
    </Tabs>
  );
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 4: Verificación visual (smoke)**

Run: `npm start` y abrir la app (o el build local). Verificar que el tab bar muestra los 6 iconos y que la pestaña activa se pinta en azul primario. (Task declarativa sin test unitario: expo-router `Tabs` no es testeable de forma útil de forma aislada.)

- [ ] **Step 5: Commit**

```bash
git add "app/(tabs)/_layout.tsx"
git commit -m "feat(ui): iconos y color activo en el tab bar"
```

---

## Cierre de la Fase 0

Al terminar las 10 tareas:
- 8 componentes base nuevos/extendidos en `src/components/ui/` (+ `toastStore` en `src/stores/`), cada uno con test.
- `app/_layout.tsx` monta `SafeAreaProvider` + `ToastHost`.
- El tab bar tiene iconos y color activo.
- Ninguna pantalla de negocio cambió aún su comportamiento (eso es Fase 1 y 2).

**Verificación final:**
- Run: `npm test` → todos verdes.
- Run: `npm run typecheck` → sin errores.

**Siguiente:** escribir el plan de **Fase 1 (pantallas de dinero)**, que consumirá estas interfaces: `toast.exito/error/info`, `<Icono nombre>`, `Button icono`, `<CargandoPantalla/>`, `<EmptyState/>`, `<Screen/>`, `<ScreenHeader/>`.

## Self-Review (hecho)

- **Cobertura del spec (sección 3 del spec):** Icono ✓(T1), Button+icono ✓(T2), Toast store ✓(T3) + Host ✓(T4), EmptyState ✓(T5), CargandoPantalla ✓(T6), Screen/SafeArea ✓(T7), ScreenHeader ✓(T8), montaje raíz ✓(T9), tab bar iconos ✓(T10). Toda la sección 3 del spec queda cubierta por esta fase.
- **Placeholders:** ninguno; cada paso trae código y comando reales.
- **Consistencia de tipos:** `NombreIcono` y `MAPA_ICONOS` definidos en T1 y consumidos en T2/T4/T5/T10; `Tono` definido en T3 y consumido en T4; firmas de `toast.*`, `Icono`, `EmptyState`, `Screen`, `ScreenHeader` coherentes entre tareas.

---

## Notas de ejecución (divergencias reales vs el plan original)

Registradas tras completar la Fase 0 (commits `18497af..d011cc3`, suite 88/88, typecheck limpio, review final "Ready to merge").

- **Tokens del theme agregados:** `theme.colors.textoInverso: '#FFFFFF'` (Task 2) e `theme.iconSize: { sm: 16, md: 20, lg: 24, xl: 48 }` (Tasks 1 y 5). El default de `Icono` es `theme.iconSize.md` (no el literal `20` del snippet original). Todos los literales `'#fff'`/`18`/`48` de los snippets originales se reemplazaron por tokens del theme.
- **Instalación de `@expo/vector-icons`:** `package.json` gana **solo** `@expo/vector-icons`. `expo-asset` (dependencia transitiva real de `expo`) se **hoisteó** a top-level en `package-lock.json`, no se agregó a `package.json`. NO se usó `npx expo install` (perturbaba el peer graph bajo `legacy-peer-deps=true`). ⚠️ **Footgun:** un `npm install` pelado revierte el hoist y puede romper la suite — usar `npm ci`. (Pendiente follow-up: nota en `.npmrc`/README.)
- **Task 10 (tab bar):** el helper de `tabBarIcon` tipa `color` como `ColorValue` (no `string`, que causaba TS2322 con expo-router) y castea a `string` al pasarlo a `Icono`.
- **Corrección al plan:** Task 3 (toastStore) tiene **3** tests, no 4 (el "PASS (4 tests)" del Step 4 era un desliz de redacción).
- **Minor diferidos a follow-up** (review final los declaró no bloqueantes): reusar `CargandoPantalla` en `app/_layout.tsx` (+ centrar); hacer configurable el icono del CTA de `EmptyState`; nota del lockfile; endurecer aserciones de `Icono.test`; limpieza de `Badge.tsx '#fff'` (preexistente). El T2 (spinner del Button) resultó falso positivo: nunca es blanco-sobre-blanco.
