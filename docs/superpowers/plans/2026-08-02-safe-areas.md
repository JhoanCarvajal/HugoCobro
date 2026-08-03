# Sistema unificado de safe areas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que ninguna pantalla de la app cliente se superponga con la status bar/notch (arriba) ni con el home indicator/nav bar (abajo), centralizando la compensación de safe areas en el componente `Screen`.

**Architecture:** El componente `Screen` (`src/components/ui/Screen.tsx`) pasa a aceptar una prop `edges` que decide qué bordes compensar, calculada por una función pura `paddingSafe`. Cada pantalla declara sus `edges` según su contexto de navegación: `['top']` en tabs (el tab bar nativo cubre el bottom), `['bottom']` en admin (el header nativo cubre el top), y ambos (default) en las pantallas sueltas sin navegación nativa. Todas las envolturas de pantallas existentes usan `sinPadding` para NO alterar el padding horizontal actual — el plan solo añade el safe area vertical.

**Tech Stack:** Expo Router ~57, React Native 0.86, `react-native-safe-area-context` ~5.7 (`useSafeAreaInsets`), Jest + `@testing-library/react-native`.

## Global Constraints

- **Sin paddings hardcodeados:** todo el espaciado usa `theme.spacing(n)` o los insets reales vía `Screen`. No introducir números mágicos ni `StatusBar.currentHeight`.
- **No duplicar lo que la navegación nativa ya cubre:** el tab bar nativo maneja su propio borde inferior; el header nativo del Stack de admin maneja su propio borde superior. `Screen` solo compensa lo que la navegación no cubre.
- **`sinPadding` en toda envoltura de pantalla existente:** al envolver una pantalla ya existente, usar `<Screen ... sinPadding>` para preservar exactamente su padding horizontal actual. El objetivo es únicamente el safe area vertical.
- **No scope creep:** no se agregan headers, botones de "volver" ni navegación a ninguna pantalla. Solo safe areas.
- **`SafeAreaProvider` ya está montado** en `app/_layout.tsx` — no tocarlo.
- Comandos: typecheck `npm run typecheck`; tests `npm test` (los tests de UI no requieren emulador de Firebase).

---

## File Structure

- `src/components/ui/Screen.tsx` — **modificar.** Añade `paddingSafe` (función pura exportada) y la prop `edges` al componente `Screen`. Única fuente de verdad del safe area de contenido.
- `src/components/ui/__tests__/Screen.test.tsx` — **modificar.** Tests unitarios de `paddingSafe` + el test de render existente.
- Pantallas de tabs con `Screen`: `app/(tabs)/rutas.tsx`, `resumen.tsx`, `cuadre.tsx`, `perfil.tsx` — **modificar** (cambiar `edges`).
- Pantallas de tabs sin `Screen`: `app/(tabs)/index.tsx`, `caja.tsx` — **modificar** (envolver).
- Pantallas sueltas: `app/(auth)/login.tsx`, `app/suspendido.tsx`, `app/cliente/[id].tsx`, `app/cliente/nuevo.tsx`, `app/credito/[id].tsx`, `app/credito/nuevo.tsx` — **modificar** (envolver).
- Pantallas admin: `app/admin/rutas.tsx`, `usuarios.tsx`, `permisos.tsx`, `alertas.tsx` — **modificar** (envolver con inset inferior). `app/admin/_layout.tsx` **no se toca**.

---

## Task 1: Refactor de `Screen` con prop `edges`

**Files:**
- Modify: `src/components/ui/Screen.tsx`
- Test: `src/components/ui/__tests__/Screen.test.tsx`

**Interfaces:**
- Produces:
  - `type BordeSeguro = 'top' | 'bottom'`
  - `paddingSafe(insets: { top: number; bottom: number }, edges?: BordeSeguro[]): { paddingTop: number; paddingBottom: number }` — default `edges = ['top', 'bottom']`.
  - `Screen(p: { children: ReactNode; sinPadding?: boolean; edges?: BordeSeguro[] })` — todas las tasks siguientes consumen esta firma.

- [ ] **Step 1: Reescribir el test para cubrir `paddingSafe`**

Reemplazar el contenido completo de `src/components/ui/__tests__/Screen.test.tsx` por:

```tsx
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Screen, paddingSafe } from '../Screen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));

describe('paddingSafe', () => {
  const insets = { top: 20, bottom: 10 };

  it('sin edges compensa arriba y abajo', () => {
    expect(paddingSafe(insets)).toEqual({ paddingTop: 20, paddingBottom: 10 });
  });

  it("edges=['top'] solo compensa arriba", () => {
    expect(paddingSafe(insets, ['top'])).toEqual({ paddingTop: 20, paddingBottom: 0 });
  });

  it("edges=['bottom'] solo compensa abajo", () => {
    expect(paddingSafe(insets, ['bottom'])).toEqual({ paddingTop: 0, paddingBottom: 10 });
  });
});

it('renderiza sus children', async () => {
  const { getByText } = await render(<Screen><Text>Hola</Text></Screen>);
  expect(getByText('Hola')).toBeTruthy();
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run: `npm test -- src/components/ui/__tests__/Screen.test.tsx`
Expected: FAIL — `paddingSafe` no existe todavía (`paddingSafe is not a function` / import undefined).

- [ ] **Step 3: Implementar `paddingSafe` + `edges` en `Screen`**

Reemplazar el contenido completo de `src/components/ui/Screen.tsx` por:

```tsx
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';

export type BordeSeguro = 'top' | 'bottom';

export function paddingSafe(
  insets: { top: number; bottom: number },
  edges: BordeSeguro[] = ['top', 'bottom'],
) {
  return {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
  };
}

export function Screen(p: { children: ReactNode; sinPadding?: boolean; edges?: BordeSeguro[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.base, paddingSafe(insets, p.edges), !p.sinPadding && s.padding]}>
      {p.children}
    </View>
  );
}

const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: theme.colors.fondo },
  padding: { paddingHorizontal: theme.spacing(4) },
});
```

- [ ] **Step 4: Correr el test y verificar que pasa**

Run: `npm test -- src/components/ui/__tests__/Screen.test.tsx`
Expected: PASS (4 tests: 3 de `paddingSafe` + 1 de render).

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/Screen.tsx src/components/ui/__tests__/Screen.test.tsx
git commit -m "feat(ui): Screen acepta prop edges para safe areas selectivas"
```

---

## Task 2: Tabs con `Screen` → solo borde superior

Las 4 tabs ya usan `<Screen>` (que hoy aplica top+bottom). El tab bar nativo ya reserva el home indicator → cambiar a `edges={['top']}` elimina el doble espacio inferior.

**Files:**
- Modify: `app/(tabs)/rutas.tsx` (1 uso, L26)
- Modify: `app/(tabs)/resumen.tsx` (3 usos, L33/41/49)
- Modify: `app/(tabs)/cuadre.tsx` (3 usos, L40/48/75)
- Modify: `app/(tabs)/perfil.tsx` (1 uso, L43)
- Test (existentes): `app/(tabs)/__tests__/{rutas,resumen,cuadre,perfil}.test.tsx`

**Interfaces:**
- Consumes: `Screen` de Task 1 (prop `edges`).

En los 4 archivos, cada apertura es literalmente `<Screen>` (sin props). El cambio es idéntico y todas las ocurrencias del archivo deben pasar a top-only.

- [ ] **Step 1: Aplicar `edges={['top']}` (replace_all en cada archivo)**

En `app/(tabs)/rutas.tsx`, `app/(tabs)/resumen.tsx`, `app/(tabs)/cuadre.tsx` y `app/(tabs)/perfil.tsx`, reemplazar todas las ocurrencias de:

```tsx
<Screen>
```
por:
```tsx
<Screen edges={['top']}>
```

(En `resumen.tsx` y `cuadre.tsx` hay 3 ocurrencias cada uno; en `rutas.tsx` y `perfil.tsx` hay 1. Usar reemplazo global por archivo. Las etiquetas de cierre `</Screen>` no cambian.)

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 3: Correr los tests de las 4 tabs y verificar que siguen pasando**

Run: `npm test -- app/\(tabs\)/__tests__`
Expected: PASS (los tests ya mockean `react-native-safe-area-context`; el cambio de `edges` no altera el contenido renderizado que verifican).

- [ ] **Step 4: Commit**

```bash
git add app/\(tabs\)/rutas.tsx app/\(tabs\)/resumen.tsx app/\(tabs\)/cuadre.tsx app/\(tabs\)/perfil.tsx
git commit -m "fix(tabs): Screen solo compensa el borde superior (el tab bar cubre el bottom)"
```

---

## Task 3: Tabs sin `Screen` (`index`, `caja`) → envolver con borde superior

`index.tsx` y `caja.tsx` usan un `<View style={s.caja}>` plano → el contenido queda pegado al notch. Envolver en `Screen edges={['top']} sinPadding` (ambas manejan su propio padding horizontal en los hijos). `s.caja` (`{ flex: 1, backgroundColor: theme.colors.fondo }`) es equivalente a `Screen.base`, así que se reemplaza y se elimina la key sobrante.

**Files:**
- Modify: `app/(tabs)/index.tsx`
- Modify: `app/(tabs)/caja.tsx`

**Interfaces:**
- Consumes: `Screen` de Task 1.

- [ ] **Step 1: `index.tsx` — añadir import**

Añadir junto a los imports existentes de `app/(tabs)/index.tsx`:

```tsx
import { Screen } from '../../src/components/ui/Screen';
```

- [ ] **Step 2: `index.tsx` — envolver los dos returns**

El componente `Cobros` tiene dos returns cuyo raíz es `<View style={s.caja}>`:

- Early return `!ruta` (L28-33): cambiar el `<View style={s.caja}>` de apertura (L29) por `<Screen edges={['top']} sinPadding>`, y su `</View>` de cierre (L32, el que está inmediatamente antes del `);`) por `</Screen>`.
- Return principal (L40-88): cambiar el `<View style={s.caja}>` de apertura (L41) por `<Screen edges={['top']} sinPadding>`, y su `</View>` de cierre (L87) por `</Screen>`.

No tocar los `</View>` de los hijos internos. Resultado del early (referencia):

```tsx
  if (!ruta) return (
    <Screen edges={['top']} sinPadding>
      {/* ...contenido sin cambios... */}
    </Screen>
  );
```

- [ ] **Step 3: `index.tsx` — eliminar la key `caja` sobrante**

En el `StyleSheet.create` de `index.tsx`, eliminar la línea (L92):

```tsx
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
```

(Ya no se referencia. Si por error se referenciara en otro punto, el typecheck del Step 6 lo detectará.)

- [ ] **Step 4: `caja.tsx` — añadir import**

Añadir junto a los imports existentes de `app/(tabs)/caja.tsx`:

```tsx
import { Screen } from '../../src/components/ui/Screen';
```

- [ ] **Step 5: `caja.tsx` — envolver ambos usos y limpiar `s.caja`**

El componente `Caja` usa `s.caja` en dos returns:

- Early return auto-cerrado (L51): reemplazar
  ```tsx
  if (!ruta || !usuario || !negocio) return <View style={s.caja} />;
  ```
  por
  ```tsx
  if (!ruta || !usuario || !negocio) return <Screen edges={['top']} sinPadding />;
  ```
- Return principal (L125-176): cambiar el `<View style={s.caja}>` de apertura (L126) por `<Screen edges={['top']} sinPadding>`, y su `</View>` de cierre (L175) por `</Screen>`. No tocar los `</View>` internos.
- Eliminar en el `StyleSheet.create` la línea (L180):
  ```tsx
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  ```

- [ ] **Step 6: Typecheck**

Run: `npm run typecheck`
Expected: sin errores (confirma que `s.caja` ya no se usa y que `View` sigue importado/usado por los hijos).

- [ ] **Step 7: Correr la suite completa**

Run: `npm test`
Expected: PASS (sin regresiones).

- [ ] **Step 8: Commit**

```bash
git add app/\(tabs\)/index.tsx app/\(tabs\)/caja.tsx
git commit -m "fix(tabs): index y caja respetan el borde superior con Screen"
```

---

## Task 4: Pantallas sueltas centradas (`login`, `suspendido`) → envolver top+bottom

Ni tab bar ni header → necesitan ambos bordes (default). Ambas centran su contenido con su propio contenedor estilizado; se **envuelven** (sin reemplazar el contenedor) con `<Screen sinPadding>` para preservar su layout.

**Files:**
- Modify: `app/(auth)/login.tsx`
- Modify: `app/suspendido.tsx`

**Interfaces:**
- Consumes: `Screen` de Task 1.

- [ ] **Step 1: `login.tsx` — añadir import**

Añadir a `app/(auth)/login.tsx`:

```tsx
import { Screen } from '../../src/components/ui/Screen';
```

- [ ] **Step 2: `login.tsx` — envolver el return (L33-44)**

Reemplazar el bloque del return:

```tsx
  return (
    <KeyboardAvoidingView style={s.caja} behavior="padding">
      <Text style={s.titulo}>HugoCobro</Text>
      <TextField etiqueta="Correo" testID="email" autoCapitalize="none"
        keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextField etiqueta="Contraseña" testID="clave" secureTextEntry
        value={clave} onChangeText={setClave} />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo="Entrar" onPress={entrar} cargando={cargando}
        deshabilitado={!email.trim() || !clave} />
    </KeyboardAvoidingView>
  );
```

por:

```tsx
  return (
    <Screen sinPadding>
      <KeyboardAvoidingView style={s.caja} behavior="padding">
        <Text style={s.titulo}>HugoCobro</Text>
        <TextField etiqueta="Correo" testID="email" autoCapitalize="none"
          keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextField etiqueta="Contraseña" testID="clave" secureTextEntry
          value={clave} onChangeText={setClave} />
        {!!error && <Text style={s.error}>{error}</Text>}
        <Button titulo="Entrar" onPress={entrar} cargando={cargando}
          deshabilitado={!email.trim() || !clave} />
      </KeyboardAvoidingView>
    </Screen>
  );
```

- [ ] **Step 3: `suspendido.tsx` — añadir import**

Añadir a `app/suspendido.tsx`:

```tsx
import { Screen } from '../src/components/ui/Screen';
```

- [ ] **Step 4: `suspendido.tsx` — envolver el return (L7-13)**

Envolver el `<View style={s.caja}>` existente (L8-12) con `<Screen sinPadding>`:

```tsx
  return (
    <Screen sinPadding>
      <View style={s.caja}>
        {/* ...contenido sin cambios... */}
      </View>
    </Screen>
  );
```

Es decir: insertar `<Screen sinPadding>` justo después de `return (` y `</Screen>` justo antes del `);`, e indentar el bloque intermedio.

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Correr los tests relacionados (si existen) y la suite**

Run: `npm test`
Expected: PASS (el test de `login` — si existe — sigue verde porque el árbol solo gana un contenedor `Screen`; los `testID` de los campos no cambian).

- [ ] **Step 7: Commit**

```bash
git add app/\(auth\)/login.tsx app/suspendido.tsx
git commit -m "fix(auth): login y suspendido respetan safe areas arriba y abajo"
```

---

## Task 5: Pantallas de cliente y crédito → envolver top+bottom

Se montan bajo el `<Slot>` raíz sin header ni tab bar → necesitan ambos bordes (default). Se envuelven con `<Screen sinPadding>` para no alterar el padding horizontal actual de sus formularios/contenidos.

**Files:**
- Modify: `app/cliente/[id].tsx`
- Modify: `app/cliente/nuevo.tsx`
- Modify: `app/credito/[id].tsx`
- Modify: `app/credito/nuevo.tsx`

**Interfaces:**
- Consumes: `Screen` de Task 1.

- [ ] **Step 1: `cliente/[id].tsx` — import + envolver los 3 returns con contenido**

Añadir import:
```tsx
import { Screen } from '../../src/components/ui/Screen';
```
El early `if (!usuario?.negocioId) return null;` (L23) **no se toca** (retorna `null`). Envolver cada uno de los otros 3 returns con `<Screen sinPadding>`:

- Return `cargando` (L25-29): envolver el `<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo }}>` con `<Screen sinPadding>` … `</Screen>`.
- Return `!cliente` (L32-39): envolver el `<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing(4), backgroundColor: theme.colors.fondo }}>` con `<Screen sinPadding>` … `</Screen>`.
- Return principal (L55-64): envolver el `<View style={{ flex: 1 }}>` con `<Screen sinPadding>` … `</Screen>`.

Patrón (return principal, referencia):
```tsx
  return (
    <Screen sinPadding>
      <View style={{ flex: 1 }}>
        {/* ...contenido sin cambios... */}
      </View>
    </Screen>
  );
```

- [ ] **Step 2: `cliente/nuevo.tsx` — import + envolver el return de una línea (L33)**

Añadir import:
```tsx
import { Screen } from '../../src/components/ui/Screen';
```
Reemplazar (L33):
```tsx
  return <FormCliente conectado={conectado} guardando={guardando} onGuardar={(d) => { void guardar(d); }} />;
```
por:
```tsx
  return (
    <Screen sinPadding>
      <FormCliente conectado={conectado} guardando={guardando} onGuardar={(d) => { void guardar(d); }} />
    </Screen>
  );
```

- [ ] **Step 3: `credito/[id].tsx` — import + envolver los 2 returns con contenido**

Añadir import:
```tsx
import { Screen } from '../../src/components/ui/Screen';
```
El early `if (!credito || ...) return <CargandoPantalla />;` (L51) **no se toca**. Envolver:

- Return `refinanciando` (L132-135): reemplazar
  ```tsx
    if (refinanciando && credito) {
      return <FormRefinanciar credito={credito} conectado={conectado} guardando={guardandoRef}
        onRefinanciar={(d) => { void hacerRefinanciar(d); }} onCancelar={() => setRefinanciando(false)} />;
    }
  ```
  por
  ```tsx
    if (refinanciando && credito) {
      return (
        <Screen sinPadding>
          <FormRefinanciar credito={credito} conectado={conectado} guardando={guardandoRef}
            onRefinanciar={(d) => { void hacerRefinanciar(d); }} onCancelar={() => setRefinanciando(false)} />
        </Screen>
      );
    }
  ```
- Return principal (L137-179): envolver el `<View style={s.caja}>` (L138-178) con `<Screen sinPadding>` … `</Screen>` (insertar tras `return (` y antes del `);`; no tocar el `</View>` interno). `s.caja` se mantiene intacto.

- [ ] **Step 4: `credito/nuevo.tsx` — import + envolver el return de una línea (L36)**

Añadir import:
```tsx
import { Screen } from '../../src/components/ui/Screen';
```
Reemplazar (L36):
```tsx
  return <FormCredito conectado={conectado} guardando={guardando} onCrear={(d) => { void crear(d); }} />;
```
por:
```tsx
  return (
    <Screen sinPadding>
      <FormCredito conectado={conectado} guardando={guardando} onCrear={(d) => { void crear(d); }} />
    </Screen>
  );
```

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Correr la suite completa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/cliente/\[id\].tsx app/cliente/nuevo.tsx app/credito/\[id\].tsx app/credito/nuevo.tsx
git commit -m "fix(cliente,credito): pantallas de detalle y alta respetan safe areas"
```

---

## Task 6: Pantallas de admin → envolver con borde inferior

El Stack de admin (`app/admin/_layout.tsx`) tiene header nativo (cubre el top) pero **no** tab bar → el home indicator queda sin proteger. Envolver el cuerpo de cada pantalla con `<Screen edges={['bottom']} sinPadding>`. `app/admin/_layout.tsx` **no se toca** (es un `<Stack>`, no una pantalla con contenido).

**Files:**
- Modify: `app/admin/rutas.tsx`
- Modify: `app/admin/usuarios.tsx`
- Modify: `app/admin/permisos.tsx`
- Modify: `app/admin/alertas.tsx`
- Test (existentes, si aplica): `app/(tabs)/__tests__/perfil.test.tsx` no cubre admin; verificar suite global.

**Interfaces:**
- Consumes: `Screen` de Task 1.

En los 4 archivos, añadir el import:
```tsx
import { Screen } from '../../src/components/ui/Screen';
```

- [ ] **Step 1: `admin/rutas.tsx` — envolver los 2 returns con contenido**

El early `if (!usuario?.negocioId || cargando) return <CargandoPantalla />;` (L23) **no se toca**. Envolver:
- Return `editando` (L40-43): envolver el `<FormRuta ... />` con `<Screen edges={['bottom']} sinPadding>` … `</Screen>`.
- Return principal (L45-62): envolver el `<View style={s.caja}>` (L46-61) con `<Screen edges={['bottom']} sinPadding>` … `</Screen>` (insertar tras `return (` y antes del `);`; no tocar el `</View>` interno). El `<FlatList contentContainerStyle={{ padding: theme.spacing(3) }}>` y el pie con Button se preservan.

Patrón (return principal, referencia):
```tsx
  return (
    <Screen edges={['bottom']} sinPadding>
      <View style={s.caja}>
        {/* FlatList + pie sin cambios */}
      </View>
    </Screen>
  );
```

- [ ] **Step 2: `admin/usuarios.tsx` — envolver los 2 returns con contenido**

El early `... return <CargandoPantalla />;` (L23) **no se toca**. Envolver:
- Return `editando` (L49-53): envolver el `<FormUsuario ... />` con `<Screen edges={['bottom']} sinPadding>` … `</Screen>`.
- Return principal (L55-76): envolver el `<View style={s.caja}>` (L56-74) con `<Screen edges={['bottom']} sinPadding>` … `</Screen>` (no tocar el `</View>` interno).

- [ ] **Step 3: `admin/permisos.tsx` — envolver el return principal**

El early `if (!negocioId || !matriz) return <CargandoPantalla />;` (L30) **no se toca**. La raíz del return principal (L43-63) es directamente un `<ScrollView>`:
```tsx
  return (
    <ScrollView style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}>
      {/* ...contenido... */}
    </ScrollView>
  );
```
Envolver con `<Screen edges={['bottom']} sinPadding>`:
```tsx
  return (
    <Screen edges={['bottom']} sinPadding>
      <ScrollView style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}>
        {/* ...contenido... */}
      </ScrollView>
    </Screen>
  );
```

- [ ] **Step 4: `admin/alertas.tsx` — envolver el return principal**

Los early `if (!negocioId) return <CargandoPantalla />;` (L21) y `if (cargando) return <CargandoPantalla />;` (L22) **no se tocan**. Envolver el return principal (L43-63), cuya raíz es `<View style={{ flex: 1, backgroundColor: theme.colors.fondo }}>` (L44-62), con `<Screen edges={['bottom']} sinPadding>` … `</Screen>` (no tocar el `</View>` interno). El `<FlatList>` se preserva.

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 6: Correr la suite completa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add app/admin/rutas.tsx app/admin/usuarios.tsx app/admin/permisos.tsx app/admin/alertas.tsx
git commit -m "fix(admin): pantallas protegen el home indicator con Screen edges=bottom"
```

---

## Task 7: Verificación final y checklist visual

**Files:** ninguno (solo verificación).

- [ ] **Step 1: Typecheck global**

Run: `npm run typecheck`
Expected: sin errores.

- [ ] **Step 2: Suite completa**

Run: `npm test`
Expected: PASS, sin regresiones.

- [ ] **Step 3: Verificación visual en dispositivo**

Levantar la app (`npm start` / build de desarrollo) y confirmar, en un **iPhone con notch/Dynamic Island** y en **Android**, que arriba y abajo:

- Tabs: `inicio`, `caja`, `rutas`, `resumen`, `cuadre`, `perfil` — el contenido arranca bajo el notch (no pegado) y descansa sobre el tab bar **sin** doble espacio inferior.
- Sueltas: `login`, `suspendido`, `cliente/[id]`, `cliente/nuevo`, `credito/[id]`, `credito/nuevo` — el contenido no se superpone con status bar ni home indicator.
- Admin: `rutas`, `usuarios`, `permisos`, `alertas` — el header nativo cubre el top; el contenido/último ítem no queda bajo el home indicator.

Registrar cualquier pantalla que aún se superponga y corregir su `edges`/envoltura antes de dar por completada la tarea.

- [ ] **Step 4: Commit (si hubo ajustes en Step 3)**

```bash
git add -A
git commit -m "fix(ui): ajustes de safe area tras verificación en dispositivo"
```
