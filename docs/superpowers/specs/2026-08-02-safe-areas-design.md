# Diseño: Sistema unificado de safe areas

**Fecha:** 2026-08-02
**Estado:** Aprobado (diseño)
**Alcance:** App cliente (Expo Router) — `app/` y `src/components/ui/`

## Problema

El contenido de varias pantallas se **superpone** con las zonas del sistema operativo:

- **Arriba:** status bar / notch / Dynamic Island / cámara.
- **Abajo:** home indicator (iPhone) o barra de navegación (Android).

Esto ocurre porque el manejo de *safe area insets* es **parcial e inconsistente**. La base existe (`SafeAreaProvider` en el layout raíz y un componente `Screen`), pero:

1. **Contenido pegado arriba.** `app/(tabs)/index.tsx` y `app/(tabs)/caja.tsx` usan un `<View>` plano sin insets. Las pantallas sueltas `app/cliente/[id].tsx`, `app/cliente/nuevo.tsx`, `app/credito/[id].tsx`, `app/credito/nuevo.tsx` tampoco tienen header ni `Screen`. (`login` y `suspendido` lo disimulan porque centran su contenido verticalmente.)
2. **Doble espacio abajo.** Las 4 tabs que usan `Screen` (`rutas`, `resumen`, `cuadre`, `perfil`) aplican `paddingBottom: insets.bottom`, pero el tab bar nativo **ya** reserva el home indicator → doble margen inferior.
3. **Sin sistema unificado.** Solo 4 de 6 tabs usan `Screen`; el resto y las pantallas fuera de tabs no comparten patrón. `Screen` aplica siempre top+bottom, sin poder elegir bordes.

Nota positiva: **no hay paddings hardcodeados** — todo el espaciado usa `theme.spacing(n)`. La corrección es centralizada y limpia.

## Objetivo

Que **ninguna** pantalla se superponga con las zonas del sistema, arriba ni abajo, mediante un único componente de pantalla (`Screen`) responsable de compensar las safe areas según el contexto de navegación de cada pantalla.

## No-objetivos (fuera de alcance)

- No se agregan headers ni botones de "volver" a las pantallas sueltas (cliente/credito). Eso es una tarea de navegación aparte.
- No se cambia de librería de safe areas (se mantiene `react-native-safe-area-context` con `useSafeAreaInsets`).
- No se toca la configuración de `StatusBar` / `app.config.js` (hoy no se usa `expo-status-bar` y el comportamiento por defecto es aceptable).

## Diseño

### Componente central: `Screen` con prop `edges`

Refactorizar `src/components/ui/Screen.tsx` para aceptar una prop `edges` que decida qué bordes compensar. Se mantiene `useSafeAreaInsets` y el `<View>` actual (no se introduce `SafeAreaView`).

```tsx
type Borde = 'top' | 'bottom';

interface PropsScreen {
  children: React.ReactNode;
  sinPadding?: boolean;
  edges?: Borde[]; // por defecto: ['top', 'bottom']
}

function Screen({ children, sinPadding, edges = ['top', 'bottom'] }: PropsScreen) {
  const insets = useSafeAreaInsets();
  const padSafe = {
    paddingTop:    edges.includes('top')    ? insets.top    : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
  };
  // resto igual: base { flex:1, backgroundColor: theme.colors.fondo },
  // paddingHorizontal: theme.spacing(4) cuando !sinPadding
}
```

**Contrato del componente:**
- *Qué hace:* envuelve el contenido de una pantalla, aplica el fondo del tema y compensa las safe areas de los bordes indicados en `edges`.
- *Cómo se usa:* `<Screen edges={['top']}>…</Screen>`. Sin `edges` compensa arriba y abajo.
- *De qué depende:* `useSafeAreaInsets` (requiere `SafeAreaProvider`, ya montado en el raíz) y `theme`.

### Regla de asignación de `edges` por contexto de navegación

El principio es **no duplicar** lo que la navegación nativa ya cubre:
- El **tab bar nativo** reserva su propio borde inferior → en tabs, `Screen` **no** aplica bottom.
- El **header nativo** (Stack de admin) cubre el borde superior → en admin, `Screen` **no** aplica top.
- Sin tab bar ni header → `Screen` compensa **ambos** bordes.

| Grupo | Pantallas | Contexto | `edges` | Acción |
|---|---|---|---|---|
| Tabs con `Screen` | `rutas`, `resumen`, `cuadre`, `perfil` | Tab bar cubre bottom | `['top']` | Cambiar a `edges={['top']}` (elimina doble espacio inferior) |
| Tabs sin `Screen` | `index`, `caja` | Tab bar cubre bottom | `['top']` | Envolver en `Screen edges={['top']}`, usando `sinPadding` si la pantalla ya maneja su padding horizontal (preservar layout actual: fondo, flex, `BannerConexion`, segmento) |
| Sueltas sin header | `login`, `suspendido`, `cliente/[id]`, `cliente/nuevo`, `credito/[id]`, `credito/nuevo` | Ni tab bar ni header | `['top','bottom']` (default) | Envolver en `Screen`. Para `cliente/nuevo` y `credito/nuevo` (que hoy retornan el form directo) envolver el form. Para `login`/`suspendido` (centradas) mantener el centrado dentro de `Screen` |
| Admin | `rutas`, `usuarios`, `permisos`, `alertas` | Stack con header nativo, sin tab bar | `['bottom']` | Envolver el cuerpo en `Screen edges={['bottom']}` (protege el home indicator; el header cubre el top) |

### Interacción con `ScreenHeader`

`src/components/ui/ScreenHeader.tsx` asume que `Screen` ya aplicó el `paddingTop`. Con `edges={['top']}` en las tabs, ese supuesto se mantiene. No requiere cambios.

### `ToastHost`

`src/components/ui/ToastHost.tsx` seguirá usando `insets.bottom` directamente (es un overlay montado en el raíz, fuera del árbol de `Screen`). No se toca.

## Flujo de datos

`SafeAreaProvider` (raíz) → `useSafeAreaInsets()` dentro de `Screen` → `padSafe` filtrado por `edges` → `<View>` de la pantalla. Cada pantalla declara su `edges` según su grupo. Única fuente de verdad para el espaciado de safe area.

## Manejo de errores / casos borde

- **Android sin notch:** `insets.top`/`insets.bottom` valen 0 → `Screen` no agrega espacio de más. Correcto.
- **Pantallas centradas (`login`, `suspendido`):** al envolver en `Screen` con `flex:1`, el centrado (`justifyContent:'center'`) se preserva; los insets solo evitan que el contenido toque los bordes si crece.
- **Doble inset:** eliminado por diseño — en cada contexto solo una capa (tab bar / header / `Screen`) compensa cada borde.

## Testing

- Los tests existentes ya mockean `react-native-safe-area-context`.
- Añadir/actualizar tests de `Screen` (`src/components/ui/__tests__/Screen.test.tsx`) para verificar la prop `edges`:
  - `edges={['top']}` → aplica `paddingTop`, **no** `paddingBottom`.
  - `edges={['bottom']}` → aplica `paddingBottom`, **no** `paddingTop`.
  - sin `edges` (default) → aplica ambos.
- Verificar que los tests de las tab-screens que ya mockean la librería siguen pasando tras el cambio de `edges`.

## Riesgos

- **Regresión de layout en `index`/`caja`:** son las pantallas más sensibles al envolver (tienen fondo, flex y contenido propio). Validar visualmente que el segmento y el `BannerConexion` no cambian de posición salvo por el inset superior deseado.
- **Verificación en dispositivo físico:** confirmar en un iPhone con notch/Dynamic Island y en Android, arriba y abajo, en las 4 zonas de pantalla (tabs, sueltas, admin, centradas).
