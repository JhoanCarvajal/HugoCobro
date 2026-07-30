# Modo solo-online (offline preservado tras flag) — Diseño

**Fecha:** 2026-07-23
**Estado:** aprobado (pendiente de plan de implementación)

## Objetivo

Que HugoCobro opere **solo con internet** por ahora, para evitar los inconvenientes del modo offline (cola de escritura + verificación diferida + estados FALLIDO/PENDIENTE). El código offline **no se elimina**: queda preservado, tipado y reversible en una línea, tras un feature flag. Revivir el offline = poner el flag en `true`.

## Decisiones cerradas (con el usuario)

1. **Feature flag**, no comentar ni borrar: `MODO_OFFLINE_HABILITADO = false`. El código offline sigue compilando y con sus tests verdes; los call-sites se ramifican según el flag.
2. **Alcance = solo escrituras.** Toda operación que escribe exige conexión (fail-fast). Las **lecturas** (`onSnapshot`) se quedan como están: ante un microcorte muestran el último estado, no se caen. No hay bloqueo global de la app.

## Principio de corrección: de dónde sale el *fail-fast*

Con la caché en memoria del SDK web (no persistente; ver `src/lib/firebase.ts:29`), estando offline `batch.commit()` **no rechaza**: el SDK encola la escritura y la promesa queda pendiente hasta reconectar. Por lo tanto:

- El *fail-fast* proviene del **gate de conectividad** (`src/features/conexion/useConectividad.ts`, sobre NetInfo), **no** de `await commit()`.
- Se `await`ea el commit **solo** cuando la conectividad está confirmada; si las reglas de Firestore lo rechazan (p.ej. saldo cambió), se muestra el motivo.
- **No** se usa un timeout que marque "fallido": evita el riesgo de doble escritura (un commit reportado como fallido que luego sí aplica en el servidor). En el caso raro de "NetInfo dice conectado pero la red está caída", el `await` queda en spinner («Guardando…») hasta reconectar — comportamiento seguro (nunca un falso "fallido").

## Arquitectura del cambio

### Unidad nueva: el flag

`src/config/modo.ts`:

```ts
/**
 * Modo offline (cola de escritura + verificación diferida).
 * Deshabilitado (false): la app opera SOLO con internet; las escrituras exigen conexión.
 * Para revivir el offline: poner en true. Ver docs/PENDIENTES-FASE-2.md y
 * docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
 */
export const MODO_OFFLINE_HABILITADO = false;
```

- **Qué hace:** única fuente de verdad del modo.
- **Cómo se usa:** los call-sites de escritura y `useSincronizacion`/`BannerConexion` se ramifican sobre esta constante.
- **De qué depende:** nada.

### Servicio de movimientos (sin duplicar código)

`src/features/movimientos/movimientosService.ts` **no cambia su construcción del batch**. `encolar()`/`encolarMovimientoCaja()`/`encolarAbono()` (`:57-103`) siguen devolviendo `{ movId, confirmado }`. La diferencia está en **cómo el call-site consume `confirmado`**: en modo solo-online se hace `await confirmado` (bloqueante) en vez de disparar-y-verificar. Así, el mismo batch (con los `increment()` de ruta, resumen y crédito) se reutiliza en ambos modos.

### Call-sites (el cambio real)

**`app/(tabs)/caja.tsx` → `registrar()` (`:57-71`)** y **`app/credito/[id].tsx` → `cobrar()` (`:49-63`)** se ramifican:

- `if (MODO_OFFLINE_HABILITADO)` → comportamiento actual intacto: `encolar…()` + `usePendientesStore.getState().agregar(...)` + `confirmado.then(retirar).catch(marcarFallido)`.
- `else` (activo) → verificar `conectado`; si `!conectado`, mostrar error y abortar; si hay conexión, `const { confirmado } = encolar…(...); await confirmado;` con manejo de éxito/rechazo. **No** se toca `pendientesStore`.

**Gate de los botones:** extender `deshabilitado={!conectado}` a los botones de **GASTO, INGRESO y ABONO** (INVERSION/RETIRO ya lo tienen en `caja.tsx:109,111`). El estado `conectado` viene de `useConectividad()` (ya usado en `caja.tsx:39` y `credito/[id].tsx:29`).

**Estado en vuelo:** mientras se `await`ea, el botón de envío queda deshabilitado/spinner (via el `isSubmitting` de react-hook-form donde aplique, o un estado local en Caja).

### UI de sincronización

`src/components/BannerConexion.tsx` se ramifica sobre el flag:

- `MODO_OFFLINE_HABILITADO === true` → comportamiento actual (rojo si `fallidos>0`, ámbar si `!conectado` con contador).
- `false` → indicador simple: si `!conectado`, **«📴 Sin conexión — las operaciones están deshabilitadas»**; si hay conexión, no muestra nada. Sin contadores de pendientes/fallidos (no existen en este modo).

En `app/(tabs)/caja.tsx`: el bloque de tarjetas de "fallidos" (`:113-118`) y el header "por sincronizar" (`:121`) quedan tras `if (MODO_OFFLINE_HABILITADO)`. En `app/credito/[id].tsx`: el header "🕓 N abono(s) sin sincronizar" (`:111-112`) igual.

### Código offline dormido (preservado)

- `src/stores/pendientesStore.ts` — íntegro; simplemente no se invoca `agregar`/`marcarFallido` en modo solo-online. Encabezado apuntando al flag.
- `src/features/conexion/useSincronizacion.ts` — íntegro; su `useEffect` hace **early-return** si `!MODO_OFFLINE_HABILITADO`. Sigue montado en `app/(tabs)/_layout.tsx:9` (montarlo no tiene costo si retorna temprano).
- El camino `encolar()` de `movimientosService.ts` — íntegro (lo reutiliza el modo online con `await`).

Cada archivo lleva un comentario de encabezado: «Parte del modo offline (deshabilitado por `MODO_OFFLINE_HABILITADO`). No se usa en producción hoy; ver el spec.»

### Operaciones ya-online — solo pulir

DESEMBOLSO (`runTransaction` en `creditosService.ts`), crear/editar cliente (`clientesService.ts` awaited), crear crédito, y refinanciar/anular/cuadre (Cloud Functions) ya requieren red de facto. Acción: asegurar que **todas** muestren el mismo mensaje claro sin conexión. Hoy `FormRefinanciar`/`cuadre` sí lo muestran; **crear/editar cliente** (`FormCliente.tsx`) recibe `conectado` pero conviene un mensaje explícito de "necesitas conexión" análogo. No se cambia su lógica, solo el mensaje/gate de UI si falta.

## Testing

- **Sin cambios (siguen verdes):** `src/stores/__tests__/pendientesStore.test.ts` y `src/features/conexion/__tests__/useSincronizacion.test.tsx` — el código existe tras el flag.
- **Base de invariantes:** `src/features/movimientos/__tests__/caja.emulator.test.ts` — ya es 100% online/`await`; valida caja/resumen/crédito. Sigue siendo la garantía de que el camino solo-online preserva invariantes.
- **Nuevos:**
  1. **Fail-fast sin conexión:** mockeando `useConectividad` → `false`, en Caja (GASTO/INGRESO) y en Cobro (ABONO): el botón queda deshabilitado / al intentar se muestra el mensaje y **no** se llama a `encolar…` ni se escribe. Patrón tomado de `FormRefinanciar.test.tsx` ("Necesitas conexión").
  2. **Solo-online no encola:** con `MODO_OFFLINE_HABILITADO === false`, una escritura online exitosa deja `pendientesStore` **vacío** (no se llamó `agregar`). Fija el comportamiento del modo.

## Qué NO cambia

- Lecturas/listeners `onSnapshot` (los 7: `useCredito`, `useCreditosRuta`, `useMovimientosDia`, `useResumenDia`, `useAlertas`, `useRutas`, `useCuadreVigente`).
- Reglas de Firestore, incluida la de `resource==null` (`firestore.rules:126-128`): es inocua sin el flujo offline; se documenta como «solo necesaria para el offline diferido», pero no se toca.
- Cloud Functions y el trigger `onMovimientoCreado`.
- Transporte `experimentalForceLongPolling` (es transporte, no offline).

## Cómo revivir el offline (futuro)

1. `MODO_OFFLINE_HABILITADO = true` en `src/config/modo.ts`.
2. (Opcional, para offline persistente real entre reinicios) migrar a `@react-native-firebase` con `persistentLocalCache`, según ya está anotado en `docs/PENDIENTES-FASE-2.md:53`.

## Documentación

- Actualizar `docs/PENDIENTES-FASE-2.md` con la decisión "solo-online por ahora" y el "cómo revivir".
- Comentario de rationale en `src/config/modo.ts` y encabezados en los archivos offline.

## Alcance de un solo plan

Es un cambio cohesivo (un flag + ramificación en 2 call-sites + banner + early-return + mensajes + tests + docs), apto para un único plan de implementación tarea-por-tarea.
