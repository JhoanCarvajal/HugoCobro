# Diseño — Fase 2B-2: Correcciones sobre el dinero

**Fecha:** 2026-07-29
**Estado:** Aprobado en brainstorming, pendiente de revisión final del spec
**Base:** Fases 1, 2A y 2B-1 en `main`; app en producción (`hugocobro-42dce`) con las 6 Cloud Functions + el trigger desplegados.

## 1. Contexto y alcance

Las correcciones sobre el dinero (refinanciar, anular) y la revisión de anomalías (alertas) hoy solo existen en el backend; falta llevarlas a la app. La 2B-2 las expone: **refinanciar un crédito**, **anular un movimiento**, y una **UI de alertas** para el admin. Es la segunda de tres sub-fases de administración; queda fuera (2B-3): historiales y superadmin.

Casi todo el backend ya existe y está desplegado (`refinanciarCredito`, `anularMovimiento`, trigger `onMovimientoCreado`). El único cambio de backend es una relajación mínima de reglas para marcar alertas como resueltas.

## 2. Decisiones (del brainstorming)

| Decisión | Elección |
|---|---|
| Anular — desde dónde | Caja (movimientos del día) **y** detalle del crédito (abonos) |
| Anular — alcance | Movimientos VIGENTES de **cualquier fecha**; motivo obligatorio |
| Refinanciar — dónde | Detalle del crédito (solo si ACTIVO con saldo) |
| Alertas | Ver **y** marcar resueltas (bandeja de trabajo del admin) |
| Backend de «marcar resuelta» | Relajar la regla de `alertas`: admin puede `update` con `hasOnly(['resuelta'])` (sin CF nueva) |
| Autorización | Matriz de permisos (`anularMovimientos`, `refinanciarCreditos`) + pertenencia a la ruta (ya impuesta por las CFs y las reglas) |

## 3. Backend — cambio de reglas (único)

En `firestore.rules`, colección `negocios/{negocioId}/alertas`:
- Se conserva `read` (admin/superadmin) y `create` sigue exclusivo de CF (`if false`).
- **Nuevo:** `allow update: if adminVigente(negocioId) && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['resuelta'])`. El admin solo puede cambiar `resuelta`; ningún otro campo, y solo con suscripción vigente.
- `delete` sigue prohibido.

No se tocan las CFs ni el trigger (ya desplegados). `refinanciarCredito` y `anularMovimiento` se consumen tal cual desde el cliente.

## 4. Servicios y hooks (nuevos)

- **`operacionesService`** (`src/features/operaciones/operacionesService.ts`) — wrappers `httpsCallable`:
  - `refinanciarCredito(fns, { negocioId, creditoId, interesPct, numCuotas, tipoCobro, fechaInicio, dineroAdicional, observacion? }): Promise<{ creditoNuevoId: string }>`
  - `anularMovimiento(fns, { negocioId, movimientoId, motivo }): Promise<{ anulacionId: string }>`
- **`useAlertas()`** (`src/features/alertas/useAlertas.ts`) — `onSnapshot` de `negocios/{id}/alertas`, `orderBy('creadoEn','desc')`; devuelve `{ alertas, cargando }` y un helper de conteo de pendientes (`resuelta === false`).
- **`resolverAlerta(db, negocioId, alertaId)`** (`src/features/alertas/alertasService.ts`) — `updateDoc(..., { resuelta: true })`.

## 5. Componentes y pantallas

**`ModalAnular`** (`src/components/ModalAnular.tsx`) — `{ visible, etiqueta, onAnular: (motivo) => void, onCerrar }`: pide motivo (obligatorio, no vacío), botón «Anular» deshabilitado sin motivo.

**`FormRefinanciar`** (`src/components/FormRefinanciar.tsx`) — `{ credito, conectado, guardando, onRefinanciar }`: campos interés %, número de cuotas, tipo de cobro (selector), fecha de inicio (default hoy), dinero adicional (`MoneyInput`, opcional). Preview en vivo del nuevo crédito con `calcularCredito(saldoPendiente + dineroAdicional, interesPct, numCuotas)` (montoPrestado nuevo = saldo transferido + adicional). Deshabilitado sin conexión.

**Detalle del crédito** (`app/credito/[id].tsx`, modificar):
- Botón «Refinanciar» (solo `estado === 'ACTIVO' && saldoPendiente > 0` y `tienePermiso('refinanciarCreditos')`) → abre `FormRefinanciar` → `refinanciarCredito(...)` → navega al crédito nuevo (`router.replace('/credito/<nuevo>')`).
- En cada abono VIGENTE, acción «Anular» (si `tienePermiso('anularMovimientos')`) → `ModalAnular` → `anularMovimiento(...)`.

**Caja** (`app/(tabs)/caja.tsx`, modificar):
- En cada movimiento VIGENTE de la lista, acción «Anular» (si `tienePermiso('anularMovimientos')`) → `ModalAnular` → `anularMovimiento(...)`. Los ANULADOS ya se muestran con su badge (existente).

**Alertas** (`app/admin/alertas.tsx`, nueva; entrada en Perfil → Administración con badge de pendientes):
- Lista (`useAlertas`), pendientes (`resuelta:false`) arriba; cada fila muestra tipo (etiqueta español: SOBREPAGO → «Sobrepago», CREDITO_INEXISTENTE → «Crédito inexistente»), detalle, fecha (de `creadoEn`), y botón «Marcar resuelta» (`resolverAlerta`) si está pendiente. La sección «Administración» de Perfil gana la 4ª entrada «Alertas» con el conteo.

## 6. Seguridad

- Refinanciar/anular: la autorización real la imponen las CFs (permiso de matriz + pertenencia a ruta, ya verificado en Fase 1). El `tienePermiso` de la UI solo oculta botones.
- Marcar resuelta: la regla nueva restringe a `adminVigente` + solo el campo `resuelta`; un no-admin o un cambio de otro campo se rechaza.
- Errores de las CFs se muestran con `Alert` (p. ej. «Solo se refinancian créditos activos con saldo», «El movimiento ya está anulado»).

## 7. Testing

- **Emulador (reglas):** admin marca `resuelta` de una alerta (assertSucceeds); admin cambiando otro campo (assertFails); no-admin (assertFails).
- **Componentes:** `ModalAnular` (exige motivo antes de anular); `FormRefinanciar` (valida, previsualiza total/cuota con `calcularCredito`, deshabilita sin conexión).
- **Servicios:** wrappers `refinanciarCredito`/`anularMovimiento`/`resolverAlerta` (mock de `httpsCallable`/`updateDoc`).
- **Verificación integral:** `npm test`, `npm run test:emulator`, `npm run test:functions:emulator`, `npm run test:triggers`, `npm run typecheck`, `npm --prefix functions run build`, `npx expo export --platform android`. Emulador en 8085.
- **Manual:** refinanciar un crédito y ver el nuevo; anular un abono (ver ANULADO + contra-asiento y saldos revertidos); provocar un sobrepago para generar una alerta y marcarla resuelta.

## 8. Checklist contra el alcance

- [x] Anular desde Caja y detalle de crédito, cualquier fecha, con motivo (§5)
- [x] Refinanciar desde el detalle del crédito con preview (§5)
- [x] Alertas: ver + marcar resuelta, con contador (§4, §5)
- [x] Cambio mínimo de reglas para `resuelta` (§3)
- [x] Autorización por matriz + ruta (CFs) y gates de UI (§6)
