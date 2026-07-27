# Diseño — Fase 2A: la app de campo (HugoCobro)

**Fecha:** 2026-07-27
**Estado:** Aprobado en brainstorming, pendiente de revisión final del spec
**Base:** fundación de Fase 1 fusionada a main (spec `2026-07-23-esquema-bd-cobros-design.md`, backlog `docs/PENDIENTES-FASE-2.md`)

## 1. Contexto y alcance

La Fase 1 dejó el backend completo (Firestore multi-tenant, reglas endurecidas, Cloud Functions, servicios transaccionales, 60 tests). La Fase 2A construye **la app visible para operar en la calle**: login, navegación por rol, cobro con soporte offline, clientes y créditos, caja, resumen diario y cuadre. La administración (rutas/usuarios/permisos, refinanciar/anular desde la app, historiales, pagos de suscripción) queda para la **Fase 2B**; mientras tanto el superadmin/admin opera con `scripts/superadmin.mjs`.

## 2. Decisiones (del brainstorming)

| Decisión | Elección |
|---|---|
| Offline | Abonos, gastos e ingresos funcionan SIN señal. Crear clientes/créditos, refinanciar, anular y cuadrar requieren conexión |
| Arquitectura offline | **Cola nativa de Firestore + verificación de entrega**: escrituras encolables (`writeBatch` + `increment`), trigger de CF para derivados, y registro local de IDs para alertar cualquier escritura descartada — nada se pierde en silencio |
| Día contable offline | `fechaDia` = día de **captura** en el teléfono (zona del negocio); campo informativo `capturadoEn` |
| Diseño visual | Tokens propios en `src/theme.ts` + componentes UI propios, directo a código (pulido visual con mockups en fase posterior) |
| Entregas | 2A = campo (este spec); 2B = administración |

## 3. Arquitectura offline

### 3.1 Camino de escritura encolable

`abonarCredito` y `registrarMovimientoCaja` se reescriben de `runTransaction` → **`writeBatch` + `FieldValue.increment()`** (el SDK encola batches sin señal y los aplica al reconectar, en orden):

- Movimiento: `set` con **ID pre-generado en el dispositivo** (`doc(collection(...))`), `fecha: serverTimestamp()` (satisface la regla `fecha == request.time` al commit), `fechaDia` del día de captura, campo nuevo `capturadoEn: number` (epoch del dispositivo).
- `rutas.saldoActual`: `increment(±monto)` (la regla `hasOnly(['saldoActual'])` se mantiene).
- `resumenesDiarios/{rutaId_fechaDia}`: `set(..., { merge: true })` con `increment` en el campo y contador del tipo. El cliente **deja de escribir** `saldoInicioDia`/`saldoFinDia`.
- Abono: `increment(+monto)` en `totalAbonado` e `increment(-monto)` en `saldoPendiente`. El cliente **deja de escribir** `estado`.

Validación al capturar (contra la caché local): monto entero > 0, abono ≤ `saldoPendiente` cacheado (menos pendientes locales del mismo crédito), gasto/retiro ≤ saldo cacheado. La regla del servidor re-valida al sincronizar.

### 3.2 Reglas: cambios mínimos

Las reglas endurecidas de Fase 1 quedan **casi intactas** (los increments producen valores finales que satisfacen las validaciones aritméticas existentes). Cambios exactos:

1. `creditos` update (rama abono): `hasOnly(['totalAbonado', 'saldoPendiente'])` — se retira `estado` del set (ya no lo escribe el cliente) y con él la ternaria `PAGADO ⟺ 0`. Se conservan: monotonicidad (`totalAbonado` estrictamente creciente, `≤ totalAPagar`), la identidad `saldoPendiente == totalAPagar − totalAbonado`, y `resource.data.estado == 'ACTIVO'`.
2. Sin más cambios: `fecha == request.time`, ABONO ≤ saldo vía `get()`, DESEMBOLSO vía `getAfter()`, resumen anclado al ID, `saldoActual` hasOnly — todo se mantiene. Un abono encolado que viole una regla al sincronizar (p. ej. crédito saldado entre captura y sync) es **rechazado por el servidor** y detectado por la verificación de entrega (§3.4).

### 3.3 Trigger `onMovimientoCreado` (Cloud Function v2, idempotente)

Al crearse un movimiento en el servidor:
- Si es ABONO: transacción que lee el crédito; si `estado == 'ACTIVO' && saldoPendiente == 0` → `estado: 'PAGADO'` + `clientes.creditosActivos: increment(-1)`. Idempotente (la segunda ejecución ve PAGADO y no hace nada).
- Mantiene `saldoInicioDia` (primer movimiento del día: saldo previo al movimiento) y `saldoFinDia` (tras cada movimiento) del resumen del `fechaDia` del movimiento.
- Anomalías (p. ej. `saldoPendiente < 0` por carrera imprevista) → documento en **`negocios/{id}/alertas`** `{tipo, movimientoId, creditoId, detalle, creadoEn, resuelta: false}` — visible para admin (UI en 2B; en 2A solo se generan).
- Reglas de `alertas`: lectura admin/superadmin; escritura solo CF.

### 3.4 Verificación de entrega (nada se pierde en silencio)

- Store local persistente **`pendientesStore`** (zustand + AsyncStorage): al capturar, se anota `{movId, tipo, monto, etiqueta (p. ej. "Abono Ana Diaz"), creditoId?, capturadoEn}`.
- Hook **`useSincronizacion`**: observa conectividad; al reconectar espera `waitForPendingWrites(db)` y luego confirma cada pendiente con `getDocFromServer(movRef)`:
  - existe → se retira del registro local (sincronizado ✓);
  - no existe (rechazado por reglas) → estado `fallido` con motivo probable; **alerta visible** en Caja/Cobros con acción «re-registrar» (pre-carga el formulario con los datos capturados).
- UI permanente de estado: banner «📴 Sin conexión — N por sincronizar» / «🔄 Sincronizando…» / silencio cuando todo está al día.

## 4. Navegación y pantallas

expo-router: `app/(auth)/login.tsx`, `app/suspendido.tsx`, `app/(tabs)/…` con tabs según rol (guard en `app/_layout.tsx` con `useAuth` + `useSegments`: sin sesión → login; `suspendido` → pantalla de suspendido con «Su servicio está suspendido. Comuníquese con los administradores de la plataforma.»; superadmin → pantalla informativa que remite al script).

| Rol | Tabs |
|---|---|
| trabajador | Cobros · Caja · Resumen · Perfil |
| supervisor | Rutas → (drill-down a Cobros/Caja/Resumen de cada ruta) · Cuadre · Perfil |
| admin | Igual que supervisor, sobre todas las rutas del negocio |

Pantallas:

1. **Login**: email/contraseña, errores en español, sin registro.
2. **Cobros** (por ruta): lista de créditos ACTIVOS (`useCreditosRuta` con `onSnapshot` → funciona con caché offline) mostrando cliente, saldo, valor cuota, atraso (`calcularAtraso`) y badge VENCIDO (`esVencido`); búsqueda por nombre/documento. Detalle de crédito: datos, historial de abonos (query `movimientos` por `creditoId`), botón **COBRAR** → modal `MoneyInput` (sugerido = `valorCuota`, tope = saldo − pendientes locales) → `abonarCredito` (encolable).
3. **Clientes** (sección dentro del tab Cobros, con control segmentado «Créditos | Clientes»): lista con filtros todos/activos/con crédito, crear/editar (`nuevoClienteSchema.parse` antes de llamar al servicio — pendiente de Fase 1 resuelto aquí), y **Nuevo crédito** desde el cliente (online: deshabilitado sin conexión; `nuevoCreditoSchema.parse`; muestra total/cuota calculados antes de confirmar).
4. **Caja**: saldo (`verSaldoCaja`), botones GASTO/INGRESO (modal descripción+monto, encolables) — INVERSIÓN/RETIRO visibles solo con permiso; movimientos del día (query `rutaId+fechaDia`, incluye pendientes locales marcados 🕓); banner de conectividad.
5. **Resumen** (`verResumenDiario`): tarjetas del día (cobrado/gastado/ingresado/invertido/retirado/prestado + contadores), selector de fecha.
6. **Cuadre** (supervisor/admin, online): ruta + día → totales y `saldoEsperado`, input efectivo contado, diferencia en vivo con color, confirmar → CF `cerrarCuadre`; muestra el cuadre vigente del día y si hubo re-cuadres (versión).
7. **Perfil**: datos del usuario, negocio, rol, cerrar sesión.

## 5. UI y theme

`src/theme.ts`: tokens (colores — primario, éxito/cobro, alerta/atraso, error/vencido —, tipografía, spacing, radius). Componentes en `src/components/ui/`: `Button`, `TextField`, `MoneyInput` (formateo en vivo con `formatearMoneda`/`parsearMonto`), `Card`, `Badge`, `BannerConexion`, `Money` (texto monetario). Listas con `FlatList`; sin librería de UI externa.

## 6. Estado y datos

- `sessionStore` (existente) + `pendientesStore` (nuevo, persistente).
- Hooks por feature (patrón HugoBox: hook consume service + store, pantallas nunca tocan Firestore): `useCreditosRuta`, `useClientesRuta`, `useMovimientosDia`, `useResumenDia`, `useCuadre`, `useSincronizacion`, `useConectividad` (`@react-native-community/netinfo`).
- Servicios nuevos/ampliados: `movimientosService.listarMovimientosDia`, `movimientosService.listarAbonosDeCredito`, reescritura encolable de `abonarCredito`/`registrarMovimientoCaja` (§3.1).

## 7. Testing

- **Unit**: `pendientesStore` (agregar/confirmar/fallar), lógica de tope de abono con pendientes locales, `useSincronizacion` con mocks de red.
- **Componentes** (Testing Library): login (errores), modal de cobro (sugerido/tope/parse), fila de crédito (atraso/vencido).
- **Emulador**: servicios reescritos (increments cuadran igual que las transacciones: mismo test de invariante adaptado), y el **trigger** con `emulators:exec --only firestore,auth,functions` (PAGADO + creditosActivos + saldoInicio/FinDia + alerta de anomalía).
- **Manual en dispositivo** (cierre de fase): modo avión → cobrar 2 veces + 1 gasto → reconectar → verificar sync, resumen y ledger; y el caso de rechazo (saldar el crédito desde otro lado antes de reconectar) → alerta de re-registro.

## 8. Build

`app.config.js` (nombre HugoCobro, scheme, paquete Android `com.hugocobro.app`, `EXPO_PUBLIC_*`) + `eas.json` (perfiles development/preview APK/production AAB, patrón HugoBox) al cierre de la fase, para APK de prueba real.

## 9. Fuera de alcance (Fase 2B)

CRUD de rutas/usuarios y editor de matriz de permisos; refinanciar y anular desde la app; UI de alertas del admin; historiales completos (cuadres pasados, pagos de suscripción); `beforeSignIn` blocking function; pulido visual con mockups.

## 10. Checklist contra requisitos

- [x] Cobro offline con integridad: cola nativa + verificación de entrega + trigger (§3)
- [x] Gastos e ingresos offline (§3.1, §4.4)
- [x] Login sin registro + pantalla de suspendido con el mensaje del spec (§4.1)
- [x] Navegación por rol trabajador/supervisor/admin (§4)
- [x] Lista de cobro con atraso y vencidos, abonos con monto libre topado al saldo (§4.2)
- [x] CRUD clientes con filtros + crear crédito con cálculo visible (§4.3)
- [x] Caja con saldo/movimientos del día por permisos (§4.4)
- [x] Resumen diario (§4.5)
- [x] Cuadre formal supervisor/admin con diferencia y versionado (§4.6)
- [x] Pendientes de Fase 1 resueltos: validación Zod antes de servicios, tope de última cuota en UI, permiso `verResumenDiario` aplicado en UI (§4, §6)
