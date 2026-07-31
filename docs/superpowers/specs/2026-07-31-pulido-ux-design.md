# Pulido de UX — HugoCobro

**Fecha:** 2026-07-31
**Estado:** Diseño aprobado
**Alcance:** Pulido de UX sobre el diseño actual (bajo riesgo, consistente, pantalla por pantalla). NO es un rediseño visual ni un cambio de identidad.

## 1. Objetivo

Elevar la calidad percibida y la robustez de la interfaz de HugoCobro sin cambiar la identidad visual. Se apoya en lo que ya existe y funciona bien: el `theme` centralizado (`src/theme.ts`), el `Button` (que ya soporta `cargando`/`deshabilitado`) y el diseño minimalista de bordes.

Los siete frentes de mejora acordados:

1. **Iconos** — adoptar `@expo/vector-icons` (Ionicons); hoy no hay ninguna librería, solo emojis/caracteres.
2. **Loadings consistentes** — unificar el estado de carga (hoy: unas pantallas con spinner, otras con texto "Cargando…", `credito/[id]` en blanco).
3. **Toast propio ligero** — unificar el feedback de éxito/error (hoy: `Alert` nativo, inline o nada).
4. **Robustez anti doble-tap** — deshabilitar + spinner en modales y acciones async; corregir los casos donde la operación corre tras cerrar el modal (riesgo de doble cobro/registro/anulación).
5. **SafeArea** — usar `react-native-safe-area-context` (ya instalado, sin usar) para que el contenido no quede bajo el notch.
6. **Empty states con icono** — reemplazar los "Sin datos" de texto plano.
7. **Header consistente** — header uniforme en las tabs (hoy `headerShown:false` y títulos dispares).

## 2. Estado actual (línea base)

Stack: expo-router, firebase, zustand, zod. Modo solo-online.

- **No hay librería de iconos** ni de toasts (confirmado en `package.json`/`node_modules`).
- `Button` ya soporta `cargando` (con `ActivityIndicator`) y `deshabilitado`, pero **su uso es inconsistente**.
- Tab bar de 6 pestañas **solo texto**, sin `tabBarIcon`.
- Loadings inconsistentes; `credito/[id]` hace `return null` → **pantalla en blanco**.
- Modales sin estado de carga → **riesgo de doble-tap**. `ModalAnular` es el peor: queda abierto durante el `await`. En `caja.tsx` la operación corre tras cerrar el modal.
- Feedback de éxito disperso (a veces `Alert`, a veces silencioso, a veces inline).
- Sin manejo visual de error en listas realtime.
- `react-native-safe-area-context` instalado pero **ninguna** pantalla lo usa.
- Empty states existen pero son solo texto plano.

## 3. Arquitectura — componentes base (`src/components/ui/`)

Principio rector: **ningún componente de pantalla dibuja iconos, spinners o toasts a mano**; todo pasa por estas piezas. Esto garantiza consistencia y facilita testear.

### 3.1 `Icono.tsx` — envoltura de `@expo/vector-icons` (Ionicons)
Componente con **nombres semánticos** del dominio, no strings crudos de Ionicons:
```
<Icono nombre="cobrar" tamaño={20} color={theme.colors.primario} />
```
Mapa interno nombre semántico → nombre Ionicons, p. ej.: `cobrar→cash`, `gasto→arrow-up`, `ingreso→arrow-down`, `inversion→trending-up`, `retiro→trending-down`, `cliente→person`, `ruta→map`, `caja→wallet`, `resumen→bar-chart`, `cuadre→checkmark-done`, `perfil→person-circle`, `alerta→warning`, `ok→checkmark-circle`, `error→close-circle`, `buscar→search`, `agregar→add`, `cerrar→close`, `atras→chevron-back`, `adelante→chevron-forward`, `chevron→chevron-forward`, `anular→close-circle`, `refinanciar→refresh`. Cambiar de set de iconos = tocar un solo archivo.

### 3.2 `Button.tsx` — extender sin romper
Agregar prop opcional `icono?: NombreIcono`. Se dibuja a la izquierda del título, con el color del texto de la variante. La API actual (`titulo/onPress/variante/cargando/deshabilitado`) queda intacta.

### 3.3 Toast — `toastStore.ts` (zustand) + `ToastHost.tsx`
- **Store**: estado `{ visible, mensaje, tono }` con helpers `toast.exito(msg)` / `toast.error(msg)` / `toast.info(msg)`.
- **`ToastHost`**: montado **una sola vez** en el `_layout` raíz. Anima entrada/salida (`Animated`), se auto-oculta ~3s, respeta SafeArea, colorea según tono con colores del theme (`exito`/`peligro`/`primario`) + icono acorde.

### 3.4 `EmptyState.tsx`
Props `{ icono, titulo, descripcion?, accion? }`. Centrado, icono grande en `textoSuave`. Reemplaza los "Sin créditos"/"Sin clientes" de texto plano.

### 3.5 `Screen.tsx` — wrapper con SafeArea
Envuelve cada pantalla con `SafeAreaView`/insets + fondo del theme. Elimina el contenido pegado al notch y evita repetir el mismo `View` raíz en 18 pantallas.

### 3.6 `ScreenHeader.tsx`
Props `{ titulo, accionDerecha? }`. Header uniforme para las tabs (que hoy pintan títulos dispares o ninguno).

### 3.7 `CargandoPantalla.tsx`
Spinner centrado. Reemplaza los `return null` (pantalla en blanco de `credito/[id]`) y los textos "Cargando…". **Decisión: spinner simple, no skeleton** (bajo riesgo, encaja con "pulido").

### 3.8 Tab bar con iconos
En `app/(tabs)/_layout.tsx`: `tabBarIcon` por pestaña (Ionicons) + `tabBarActiveTintColor: theme.colors.primario` / `tabBarInactiveTintColor: theme.colors.textoSuave`.

## 4. Robustez anti doble-tap, loadings y errores

### 4.1 Patrón único para toda acción async
```
1. estado local `enviando` (useState).
2. onPress:  if (enviando) return;  setEnviando(true)
3. await operación()            // ← ANTES de cerrar el modal / navegar
4. éxito → toast.exito(...), luego cerrar modal / router.back()
5. error → toast.error(mensajeLegible), NO cerrar (permite reintentar)
6. finally → setEnviando(false)
7. Button recibe: cargando={enviando}  deshabilitado={enviando || <validación>}
```
Ataca el bug real: hoy en `caja.tsx` y `ModalAnular` la operación corre **después** de cerrar el modal, dejando el botón presionable → doble operación. El fix mueve el `await` antes del cierre y bloquea el botón mientras corre.

### 4.2 Casos concretos a corregir
- `src/components/ModalCobrar.tsx` → "Cobrar": hoy solo valida, sin `cargando`. Riesgo de doble cobro.
- `src/components/ModalMovimiento.tsx` → "Registrar": sin `cargando` ni `deshabilitado`.
- `src/components/ModalAnular.tsx` → "Anular": queda abierto durante el `await` (el peor caso).
- `app/(tabs)/caja.tsx` → Gasto/Ingreso/Inversión/Retiro y `confirmarAnular`: mover el `await` antes de cerrar.
- `app/credito/[id].tsx` → "Cobrar": agregar `cargando`.
- `app/(tabs)/perfil.tsx` → "Cerrar sesión" y `app/admin/alertas.tsx` → "Marcar resuelta": hoy fire-and-forget, agregar estado.

### 4.3 Loadings a nivel de pantalla
- `app/credito/[id].tsx` deja de retornar `null` → `<CargandoPantalla/>`.
- `app/(tabs)/rutas.tsx` (texto "Cargando…"), `app/(tabs)/index.tsx` (Cobros) y demás listas realtime: mientras no llega el primer snapshot → `<CargandoPantalla/>`; si llega vacío → `<EmptyState/>`. Así se distingue "cargando" de "no hay datos" (hoy se confunden).

### 4.4 Convención unificada de errores/feedback
- **Éxito** → siempre `toast.exito` (deja de ser silencioso).
- **Error async** (guardar, cobrar, registrar) → `toast.error(mensajeLegible)`; reemplaza los `Alert.alert` de error de las 8 pantallas. Los mensajes de Firebase se siguen mapeando a español como ya hace login.
- **Confirmación destructiva** (anular abono/movimiento) → se **mantiene** el `Alert` de confirmación nativo (sí/no); solo el resultado va a toast.
- **Fallo de suscripción realtime** → `toast.error` discreto sin romper la pantalla.
- **Errores inline** que ya funcionan (login, forms dentro de modales) → se conservan; el toast complementa, no reemplaza la validación de campos.

## 5. Plan de rollout (Enfoque A: fundamentos → dinero → resto)

### Fase 0 — Fundamentos
Los 8 componentes de la sección 3. Se monta `ToastHost` y el `Screen`/SafeArea de raíz. Nada visible aún, pero todo depende de esto.

### Fase 1 — Pantallas de dinero (riesgo de doble-tap)
- `ModalCobrar`, `ModalMovimiento`, `ModalAnular` → patrón anti doble-tap + toast.
- `app/(tabs)/caja.tsx` → mover `await` antes de cerrar modal, iconos en Gasto/Ingreso/Inversión/Retiro, toast.
- `app/credito/[id].tsx` → `CargandoPantalla`, "Cobrar" con `cargando`, toast.
- `app/(tabs)/index.tsx` (Cobros) → loading vs empty, icono en buscador y "Nuevo cliente".

### Fase 2 — Resto
- Tab bar con iconos + colores activos (`app/(tabs)/_layout.tsx`).
- `rutas`, `resumen`, `cuadre`, `perfil` → `Screen`/SafeArea, `ScreenHeader`, `EmptyState`, iconos, loadings, toast.
- `admin/*` (rutas, usuarios, permisos, alertas) → iconos, toast, loadings, robustez en "Marcar resuelta".
- Forms (`FormCliente`, `FormCredito`, etc.) → ya usan `guardando`; se les agrega icono al botón y toast de éxito.

## 6. Testing

TDD, siguiendo la skill del proyecto y los gotchas de Jest conocidos (emulador puerto 8085, prefijo `mock` en variables de mocks, sin dynamic import, seed cross-negocio).

- **Componentes base:** `toastStore` (mostrar/ocultar/auto-hide), `Button` con icono y estado `cargando`/`deshabilitado`, `EmptyState`.
- **Robustez (lo crítico):** por cada acción de dinero, un test que verifique que un **segundo tap mientras `enviando` está activo NO dispara una segunda operación**, y que el modal **no se cierra si la operación falla**.
- Los tests existentes de forms (`guardando`) se conservan y se extienden a los modales.

## 7. Entregables

1. 8 componentes base nuevos/extendidos en `src/components/ui/`.
2. 18 pantallas/modales actualizados con el patrón consistente.
3. `@expo/vector-icons` como única dependencia nueva.
4. Suite de tests de robustez anti doble-tap.

## 8. Fuera de alcance

- Rediseño de paleta/marca o identidad visual.
- Skeletons animados (se usa spinner simple).
- Migrar confirmaciones destructivas a modal propio (se mantiene `Alert` nativo).
- Cambios de navegación más allá de iconos + header consistente.
- Adopción de `react-hook-form` (instalado pero los forms seguirán con `useState` como hoy).

## 9. Riesgos y mitigaciones

- **`@expo/vector-icons` en build local EAS:** viene con Expo, sin config nativa extra; riesgo bajo. Verificar que el build local (`build:apk`) resuelve la fuente de iconos.
- **Mover `await` antes de cerrar modal cambia el flujo:** cubierto por los tests de robustez de la sección 6 antes de tocar cada pantalla (TDD).
- **`ToastHost` global:** montarlo en el `_layout` raíz por encima del guard de auth para que funcione en login/suspendido también.

---

## Nota de ejecución (Fase 0)

Durante la Fase 0, `src/theme.ts` se extendió con `colors.textoInverso` e `iconSize { sm, md, lg, xl }` para cumplir la regla "todo desde el theme". `@expo/vector-icons` quedó como única dependencia nueva en `package.json`; `expo-asset` (transitiva real de `expo`) se resolvió hoisteándola en el lockfile. Usar `npm ci` (no `npm install` pelado) para preservar ese estado.
