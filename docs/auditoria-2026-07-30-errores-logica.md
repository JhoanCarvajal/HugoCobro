# Auditoría HugoCobro — Informe 1: Errores de lógica de negocio

**Fecha:** 2026-07-30
**Alcance auditado:** Cloud Functions (`functions/src/**`), `firestore.rules`, servicios financieros (`src/features/**`, `src/utils/**`), estado/hooks/auth (`src/stores/**`, `src/features/{auth,conexion}/**`) y pantallas/forms (`app/**`, `src/components/**`).
**Método:** consolidación de 5 auditorías paralelas (A-backend, B-reglas, C-servicios, D-estado, E-pantallas) + **verificación** de cada hallazgo Crítico/Alto leyendo el código real citado (archivo:línea). Trabajo solo-lectura sobre el código; no se modificó ningún fuente.

Este informe cubre los defectos cuya naturaleza **primaria** es de **lógica de negocio / autorización** (cálculos, invariantes de datos, reglas de acceso). Los defectos de implementación (fugas de refresco, guards de UI, races, validación de entrada) están en el informe hermano `auditoria-2026-07-30-bugs.md`.

---

## Tabla resumen

| Severidad | Cantidad | CONFIRMADO | PLAUSIBLE | ya_documentado (sí/parcial) |
|---|---|---|---|---|
| Crítico | 0 | 0 | 0 | 0 |
| Alto | 5 | 5 | 0 | 2 |
| Medio | 5 | (tomados como reportados) | — | 2 |
| Bajo | 5 | 1 verif. | 1 | 4 |
| **Total** | **15** | — | — | **8** |

Los 5 hallazgos Alto fueron verificados **CONFIRMADO** contra el código. `ya_documentado`: sí → LOG-01, LOG-04, LOG-06, LOG-11, LOG-13; parcial → LOG-10, LOG-14.

> **Seguimiento (2026-07-30):** de los 5 hallazgos Alto, **LOG-02, LOG-03 y LOG-05 fueron corregidos, verificados con TDD y desplegados** a producción (`hugocobro-42dce`) el mismo día — ver el detalle en cada uno. **LOG-01 también fue corregido y verificado con TDD**, en la rama `fix/grupo-alto-critico` (pendiente de merge/deploy) — ver el detalle en el hallazgo. LOG-04 se mantiene como decisión de diseño ya documentada.

---

## Hallazgos Alto

### LOG-01 — El "efectivo esperado / diferencia" del cuadre usa el saldo EN VIVO de la ruta, no el saldo de cierre del día que se cuadra
- **Severidad:** Alto
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fix `b8829e4`, TDD, en rama fix/grupo-alto-critico (pendiente merge/deploy); plan docs/superpowers/plans/2026-07-30-grupo-alto-critico.md
- **ya_documentado:** sí (`docs/PENDIENTES-FASE-2.md:10` y `:58` — "un re-cuadre de día pasado con movimientos posteriores daría diferencia falsa"). *Nota: el auditor E lo marcó como no-documentado; es incorrecto, sí está documentado.*
- **Ubicaciones:** `functions/src/handlers/cuadres.ts:30-31` (servidor), `app/(tabs)/cuadre.tsx:39-40,60-62,72,76-80` (UI), contrastado con `app/(tabs)/resumen.tsx` (que sí usa `resumen.saldoFinDia`, el dato correcto por día).
- **Descripción:** Tanto el servidor (`const saldoEsperado = ruta.data()!.saldoActual;`) como la pantalla (`const saldoEsperado = ruta.saldoActual; // válido para el cuadre del día en curso`) toman el saldo acumulado en vivo de la ruta. Ese contador refleja TODOS los movimientos hasta hoy, no el saldo de cierre del `fechaDia` que se está cuadrando. La UI permite navegar libremente a cualquier fecha pasada con `←`/`→` (`setFecha(agregarDias(fecha, ±1))`) sin restricción ni aviso, mientras las demás cifras (Cobrado/Gastado/…) SÍ están escaladas por día vía `useResumenDia(ruta.id, fecha)`. El dato correcto (`resumen.saldoFinDia`) existe y ya lo consume `resumen.tsx`, pero aquí no se usa.
- **Escenario de fallo concreto:** Han pasado varios días; `ruta.saldoActual` = $500.000 (hoy). El supervisor pulsa "←" tres veces para cerrar retroactivamente el cuadre del 27-jul. La tarjeta muestra "Efectivo esperado: $500.000" (el de hoy) y, tras contar el efectivo real de ese día ($410.700, que en realidad cuadra), la UI muestra "Diferencia: -$89.300 (falta)" — alarma de faltante falsa. Si de todos modos cierra, el servidor calcula `dif = efectivoContado - saldoActual(hoy)` y persiste esa diferencia falsa en el documento de cuadre. El flujo del día en curso (normal) sí es correcto.
- **Fix sugerido:** Derivar `saldoEsperado` de `resumenesDiarios/{ruta}_{fechaDia}.saldoFinDia` en el servidor y exponer el mismo valor en la UI; o bloquear la navegación a fechas pasadas hasta implementar el cálculo por día.
- **Nota de severidad:** El auditor E lo clasificó Crítico por la alarma falsa en la función central de conciliación; se consolida en **Alto** porque solo afecta al flujo de re-cuadre histórico (no el del día en curso) y es una limitación ya documentada y aceptada. Relacionado con LOG-07 (misma causa raíz: los agregados por día no se re-derivan retroactivamente).

### LOG-02 — Al anular el abono que había marcado un crédito como PAGADO, no se restaura `clientes.creditosActivos`
- **Severidad:** Alto
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fix `7192d30` (TDD en `operaciones.emulator.test.ts`), merge `19d9e6c`, desplegado a `hugocobro-42dce`; plan `docs/superpowers/plans/2026-07-30-log02-restaurar-creditosactivos.md`.
- **ya_documentado:** no.
- **Ubicaciones:** `functions/src/handlers/movimientos.ts:61-72` (`anularMovimientoImpl`) vs `functions/src/handlers/derivados.ts:33-38` (`procesarMovimientoImpl`).
- **Descripción:** Cuando un ABONO deja `saldoPendiente == 0`, el trigger pone el crédito en `PAGADO` y hace `clientes.creditosActivos -= 1` (derivados.ts:34-38). Si ese abono se anula después, `anularMovimientoImpl` revierte `totalAbonado`/`saldoPendiente` y regresa el crédito a `ACTIVO` (`estado: c.estado === 'PAGADO' && saldoPendiente > 0 ? 'ACTIVO' : c.estado`, línea 70), pero **no vuelve a incrementar `clientes.creditosActivos`**. El contador del cliente queda subestimado en 1 de forma permanente.
- **Escenario de fallo concreto:** Cliente con 1 crédito activo (`creditosActivos = 1`). Se cobra la última cuota → trigger: crédito PAGADO y `creditosActivos = 0`. El admin anula ese abono (registro equivocado) → crédito vuelve a ACTIVO con saldo pendiente, pero `creditosActivos` sigue en `0`. El cliente aparece como "sin créditos activos": desaparece del filtro `useClientesRuta(..., 'conCredito')` (`where creditosActivos > 0`) y puede recibir un desembolso nuevo mientras el crédito "revivido" sigue pendiente — doble exposición de cartera. Además desincroniza los `hasOnly(['creditosActivos'])` incrementales ±1 de las reglas.
- **Fix sugerido:** En `anularMovimientoImpl`, cuando `credito.estado === 'PAGADO' && saldoPendiente > 0`, incrementar `clientes.creditosActivos` en +1 en la misma transacción (usando `m.clienteId`, ya disponible).

### LOG-03 — La creación de un movimiento `DESEMBOLSO` no exige que el crédito referenciado sea nuevo: permite desembolsos falsos contra un crédito ya existente
- **Severidad:** Alto
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fix `064a952` (TDD en `rules.emulator.test.ts`), merge `b93dd74`, desplegado a `hugocobro-42dce`; plan `docs/superpowers/plans/2026-07-30-log03-desembolso-credito-nuevo.md`.
- **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:145-148` (validación), `firestore.rules:44-46` (helper `creditoDespues` = `getAfter`).
- **Descripción:** La regla valida el crédito con `creditoDespues()` (verificado: usa `getAfter`, estado **después** de la escritura) exigiendo `estado == 'ACTIVO' && rutaId == data.rutaId && montoPrestado == data.monto`, pero **nunca comprueba que el crédito no existiera antes** (no hay `!exists(...)`). El flujo legítimo crea crédito+desembolso en la misma transacción, así que `creditoDespues` coincide; pero la regla también se satisface si el crédito **ya existía**, sigue ACTIVO, con misma `rutaId` y mismo `montoPrestado` — sin crear ningún crédito nuevo.
- **Escenario de fallo concreto:** Un trabajador con `crearCreditos = true`, usando el SDK directamente (fuera de la app), hace `setDoc` de un único movimiento `DESEMBOLSO` con `creditoId` = un crédito C1 ya existente y ACTIVO en su ruta y `monto = montoPrestado de C1`. La regla pasa. Combinado con LOG-04 (escritura libre de `saldoActual`/`resumenesDiarios`), puede decrementar `saldoActual` y aumentar `resumenesDiarios.prestado` "a juego", quedando la contabilidad interna consistente mientras se queda con el efectivo — el cuadre diario no lo detecta porque ambos lados fueron manipulados. Único rastro: C1 tendría dos DESEMBOLSO, algo que hoy nada alerta.
- **Fix sugerido:** Exigir `!exists(.../creditos/$(data.creditoId))` para DESEMBOLSO (forzar que el crédito se cree en la misma escritura), o mover crédito+desembolso a una Cloud Function y bloquear `DESEMBOLSO` de los tipos creables por el cliente.

### LOG-04 — `rutas.saldoActual` y los agregados de `resumenesDiarios` se pueden escribir con cualquier valor, sin fórmula que los ate a los movimientos reales
- **Severidad:** Alto
- **Estado:** CONFIRMADO
- **ya_documentado:** sí (`docs/PENDIENTES-FASE-2.md:21`; confirmado por `src/__tests__/rules.emulator.test.ts:174-177`, que espera éxito con `updateDoc(..., { saldoActual: 999 })`).
- **Ubicaciones:** `firestore.rules:77-79` (rutas), `firestore.rules:155-156` (resumenesDiarios).
- **Descripción:** La regla de `rutas` solo exige que el único campo tocado sea `saldoActual` (`...affectedKeys().hasOnly(['saldoActual'])`), sin validar `>= 0` ni coherencia con un delta de movimiento. La de `resumenesDiarios` no valida ningún campo numérico (`cobrado`, `gastado`, `prestado`, `saldoFinDia`, contadores) más allá del formato del ID.
- **Escenario de fallo concreto:** Cualquier operador con acceso de escritura a su ruta hace `updateDoc(rutaRef, { saldoActual: <cualquier número> })` sin ningún movimiento que lo respalde (verificado y aceptado en el test citado). Es el mecanismo que hace explotable LOG-03.
- **Fix sugerido:** Ninguno forzable en reglas sin romper el patrón de transacciones cliente (decisión de diseño ya documentada). Control compensatorio: el cuadre diario. Refuerzo opcional: una Cloud Function periódica que recalcule `saldoActual` desde la suma de movimientos vigentes y alerte si diverge.
- **Nota:** También es la causa raíz de LOG-06 (GASTO/RETIRO sin tope de saldo en servicio/reglas).

### LOG-05 — Oráculo de existencia cross-tenant: las CFs leen el documento (Admin SDK) y lanzan "no existe" ANTES de autorizar la pertenencia al negocio
- **Severidad:** Alto (con salvedad de explotabilidad práctica limitada, ver abajo)
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fixes `cca1b86` (anular/refinanciar) + `dd30610` (editarUsuario), merge `a93aa3d`, desplegado a `hugocobro-42dce`; plan `docs/superpowers/plans/2026-07-30-log05-oraculo-existencia-cross-tenant.md`.
- **ya_documentado:** no.
- **Ubicaciones:** `functions/src/handlers/creditos.ts:16-18` (`refinanciarCreditoImpl`), `functions/src/handlers/movimientos.ts:29-31` (`anularMovimientoImpl`), `functions/src/handlers/usuarios.ts:54-59` (`editarUsuarioImpl`).
- **Descripción:** En los tres handlers, el código hace `ref.get()` con Admin SDK (que ignora `firestore.rules`) y lanza `'... no existe'` **antes** de comprobar `caller.negocioId === data.negocioId` (que vive dentro de `puedeOperar`, movimientos.ts:10, o en el chequeo de `objetivo.negocioId` en editarUsuario). Esto produce dos mensajes distintos y observables según el caso: `"El crédito/movimiento/usuario no existe"` vs `"No perteneces a este negocio"` / `"El usuario no pertenece a tu negocio"`.
- **Escenario de fallo concreto:** Un admin/supervisor del Negocio A llama `refinanciarCredito({ negocioId: 'NEGOCIO_B', creditoId: X })`. Si X existe en B recibe "No perteneces a este negocio"; si no existe recibe "El crédito no existe" — confirma la existencia de un documento de otro tenant sin acceso a él. El mismo patrón se repite en 3 handlers (es un patrón de diseño, no un despiste).
- **Fix sugerido:** Invertir el orden — validar `caller.negocioId === data.negocioId` (para no-superadmin) como primer chequeo síncrono, antes de cualquier `get()`; o devolver el mismo mensaje genérico ("No autorizado") tanto si no existe como si es de otro negocio.
- **Salvedad de severidad:** La explotación práctica requiere conocer/adivinar el ID exacto (los IDs de Firestore son opacos y auto-generados), por lo que el oráculo solo confirma existencia de IDs que el atacante ya conoce. Es una violación real de "autorizar antes de revelar" en un sistema multi-tenant y el fix es trivial, pero el impacto práctico es acotado — puede argumentarse Medio.

---

## Hallazgos Medio (tomados como reportados; revisados a nivel superficial)

### LOG-06 — GASTO/RETIRO no tienen tope de saldo de caja en el servicio ni en las reglas; el único freno está en la UI
- **Severidad:** Medio · **Estado:** reportado (coherente con código leído) · **ya_documentado:** sí (`PENDIENTES:21` y `:46`).
- **Ubicaciones:** `src/features/movimientos/movimientosService.ts:77-84` (`encolarMovimientoCaja`, solo valida entero>0 + descripción), `firestore.rules` (rutas/movimientos, no compara `monto` vs `saldoActual`), único freno en `app/(tabs)/caja.tsx:55`.
- **Descripción:** A diferencia de `crearCredito` (que valida fondos dentro de `runTransaction`), `encolarMovimientoCaja` usa `writeBatch` + `increment()` ciego sin leer el saldo fresco. Todo el tope depende de un `if` en la pantalla de Caja.
- **Escenario:** `saldoActual = 30.000`; una llamada a `encolarMovimientoCaja({tipo:'RETIRO', monto:100000})` desde un segundo dispositivo con saldo cacheado desactualizado deja `saldoActual = -70.000` sin error inmediato.
- **Fix sugerido:** Mover el tope al servicio con lectura fresca en `runTransaction` (patrón de `crearCredito`), o documentar que esta ruta no tiene defensa de backend. Relacionado con LOG-04.

### LOG-07 — Anular un movimiento de un día pasado no recalcula el `saldoFinDia`/`saldoInicioDia` de los días intermedios
- **Severidad:** Medio · **Estado:** reportado (coherente con código) · **ya_documentado:** no.
- **Ubicaciones:** `functions/src/handlers/movimientos.ts:39-40,55-60`.
- **Descripción:** `anularMovimientoImpl` corrige `rutas.saldoActual` (global) y el `resumenesDiarios` del día **original** del movimiento, pero no los resúmenes de los días **entre** esa fecha y hoy. Como nadie crea movimientos nuevos en días pasados, sus saldos quedan reflejando el movimiento ya revertido, permanentemente.
- **Escenario:** Un ABONO del lunes se anula el viernes. `saldoActual` de hoy y el resumen del lunes quedan correctos, pero los resúmenes martes–jueves siguen mostrando el saldo "viejo".
- **Fix sugerido:** Si se soporta anulación de días pasados como flujo real, recalcular (o marcar "requiere recuadre") los resúmenes intermedios. Misma causa raíz que LOG-01.

### LOG-08 — `sessionStore.negocio` (permisos y `suspendido`) no se revalida en vivo durante una sesión activa
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `src/features/auth/useAuth.ts:14-30` (única fuente de sesión), `src/stores/sessionStore.ts`, `app/_layout.tsx:15-21`, `app/suspendido.tsx`.
- **Descripción:** `cargarPerfil` solo corre en el callback de `onAuthStateChanged` (login/logout). No hay `onSnapshot` sobre `negocios/{id}` ni listener de `AppState` que refresque permisos/`suspendido` mientras la sesión sigue abierta. `onAuthStateChanged` no se re-dispara por la renovación del ID token.
- **Escenario:** Vence la mensualidad (o el admin edita permisos desde otro dispositivo) durante una sesión activa; la app sigue con `suspendido=false` y permisos viejos hasta que el usuario intenta una escritura y el backend la rechaza con error genérico. La única salida es cerrar y reabrir sesión.
- **Fix sugerido:** Suscribir `negocios/{negocioId}` con `onSnapshot` mientras haya sesión, recalculando `suspendido`/`permisos`; o al menos revalidar con listener de `AppState`.

### LOG-09 — La creación de `clientes` no valida el estado inicial (`creditosActivos == 0`, `activo == true`)
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:86-87`.
- **Descripción:** A diferencia de `creditos` (que valida `totalAbonado == 0`, `saldoPendiente == totalAPagar`), la regla de `clientes` no restringe `creditosActivos`/`activo` iniciales.
- **Escenario:** Un trabajador crea (vía SDK) un cliente con `creditosActivos: 5` desde el arranque, corrompiendo el contador que alimenta filtros y desincronizando los `hasOnly` incrementales ±1.
- **Fix sugerido:** Añadir `&& request.resource.data.creditosActivos == 0 && request.resource.data.activo == true` a la creación de `clientes`.

### LOG-10 — El permiso de matriz `verSaldoCaja` no se aplica en la lectura de `rutas`
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** parcial (el mismo patrón está documentado para `verResumenDiario` en `PENDIENTES:11`, pero no explícitamente para `verSaldoCaja`/`rutas`).
- **Ubicaciones:** `firestore.rules:72-75`.
- **Descripción:** Cualquier operador asignado a la ruta lee el doc completo (incluido `saldoActual`) sin comprobar `verSaldoCaja`. Mismo patrón arquitectónico que `verResumenDiario` (gate de UI, no de regla).
- **Escenario:** Un trabajador con `verSaldoCaja = false` lee `rutas/{suRuta}` con un `getDoc` directo y ve `saldoActual`.
- **Fix sugerido:** Ninguno forzable en regla (la transacción de crédito/abono necesita leer `saldoActual`). Documentarlo como se hizo con `verResumenDiario` y reforzar el gate en la UI.

---

## Hallazgos Bajo

### LOG-11 — La 3ª rama de `permiso()` no valida `vigente()` por sí misma
- **Severidad:** Bajo · **Estado:** reportado (no explotable hoy) · **ya_documentado:** sí (`PENDIENTES:74`).
- **Ubicaciones:** `firestore.rules:21-24`.
- **Descripción/escenario:** La 3ª rama concede el permiso a cualquier miembro con el flag de matriz en `true` sin comprobar `vigente()`. Hoy no es explotable porque todos los call-sites la combinan con `operaEscritura` (que sí exige vigencia). Riesgo de diseño frágil si se añade un call-site futuro sin ese respaldo.
- **Fix sugerido:** Añadir `&& vigente(negocioId)` dentro de la 3ª rama para que sea auto-suficiente.

### LOG-12 — La rama `hasOnly(['observacion'])` de `creditos.update` no exige ningún permiso de matriz
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:111-112`.
- **Descripción/escenario:** Cualquier operador con escritura a la ruta puede editar `observacion` de cualquier crédito (incluso PAGADO/REFINANCIADO/ANULADO — esta rama no chequea `estado`), sin ningún permiso específico. Inconsistente con `clientes.update` (que exige `editarClientes`).
- **Fix sugerido:** Añadir un permiso `editarCreditos` y exigirlo, o documentar que la nota es libre.

### LOG-13 — Desactivar un usuario (`editarUsuario`, `activo:false`) no revoca los tokens ya emitidos
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** sí (trade-off descrito en el spec de Fase 2B-1; no en `PENDIENTES-FASE-2.md`).
- **Ubicaciones:** `functions/src/handlers/usuarios.ts:71-74`.
- **Descripción/escenario:** `auth.updateUser(uid, { disabled: true })` impide nuevos logins pero no invalida un ID token vivo (~1h); las reglas solo miran custom claims, nunca `usuarios/{uid}.activo`. Un trabajador recién desactivado con sesión abierta sigue operando hasta que su token expire.
- **Fix sugerido:** Llamar también `auth.revokeRefreshTokens(uid)` al desactivar, o aceptar el trade-off explícitamente.

### LOG-14 — El menú "Administración" en Perfil excluye al rol `superadmin`
- **Severidad:** Bajo · **Estado:** PLAUSIBLE (probablemente intencional) · **ya_documentado:** parcial (`PENDIENTES:76` + decisión de alcance 2B-3, líneas 99-103).
- **Ubicaciones:** `app/(tabs)/perfil.tsx:28` (`usuario.rol === 'admin'`) vs `src/features/auth/permisos.ts:7` y `app/admin/_layout.tsx:6` (ambos tratan admin==superadmin).
- **Descripción:** Hay una inconsistencia real: `permisos.ts` y `admin/_layout.tsx` admiten `superadmin`, pero `perfil.tsx` solo muestra la tarjeta a `admin`, dejando al superadmin sin punto de entrada a las pantallas admin desde el móvil.
- **Por qué es PLAUSIBLE y no un bug claro:** `PENDIENTES:76` documenta que el superadmin, al entrar a pantallas admin, ve **pantallas en blanco** porque su `negocioId` es null; y la decisión de alcance (líneas 99-103) dice que el superadmin gestiona todo **fuera de la app** (scripts/Firestore). Por tanto, ocultar el menú al superadmin es muy probablemente el comportamiento **deseado**.
- **Fix sugerido:** NO añadir `superadmin` a la condición sin antes darle un contexto de negocio; hoy solo expondría pantallas admin en blanco. Confirmar con producto la intención.

### LOG-15 — `useSincronizacion`: un pendiente nuevo que llega durante una ronda de verificación no dispara su propio re-chequeo (código dormido)
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no (código dormido tras `MODO_OFFLINE_HABILITADO=false`).
- **Ubicaciones:** `src/features/conexion/useSincronizacion.ts:17-41`.
- **Descripción/escenario:** El guard de reentrancia usa `verificando.current` (un ref). Si llega un pendiente nuevo mientras una ronda sigue en curso, el efecto retorna temprano; mutar el ref en el `finally` no re-ejecuta el efecto, dejando ese pendiente sin verificar hasta un cambio no relacionado. Solo aplica si se reactiva el flag offline; sin pérdida de datos, solo demora visual.
- **Fix sugerido:** Tras el `finally`, si quedan pendientes sin verificar (recalculando sobre `usePendientesStore.getState()`), re-invocar la verificación.

---

## Falsos positivos descartados / correcciones

- **LOG-01 marcado "ya_documentado: no" por el auditor E — corregido a "sí".** La divergencia del `saldoEsperado` del cuadre está documentada en `PENDIENTES:10` y `:58`. El defecto es real, pero no es un hallazgo nuevo.
- **LOG-05 severidad "Alto" — matizada.** El defecto de orden (revelar antes de autorizar) es real y CONFIRMADO, pero la explotación exige conocer el ID opaco exacto del otro tenant, por lo que el impacto práctico es acotado (candidato a Medio).
- **LOG-14 (superadmin) — no es un bug claro.** La evidencia documental apunta a que es comportamiento intencional; el "fix" ingenuo expondría pantallas en blanco. Se deja como PLAUSIBLE Bajo, pendiente de confirmación de producto.
- Ningún hallazgo grave (Crítico/Alto) resultó ser un falso positivo total al leer el código.

## Dudas para revisión humana

- **¿"1 trabajador = 1 ruta" es una invariante de negocio?** De ello depende la severidad de BUG-04 (informe de bugs). No hay chequeo de unicidad de `trabajadorId` entre rutas en ningún lado revisado.
- **¿El `superadmin` debe operar administración desde la app?** (LOG-14). Hoy su `negocioId` es null y las pantallas admin salen en blanco.
- **`EstadoCredito` incluye `'ANULADO'`** (`src/types/models.ts:3`) pero ningún camino lo produce — ¿valor muerto o para fase futura?
- **`interesPct` sin tope superior** en `nuevoCreditoSchema` (`z.number().min(0)` sin `.max()`) — ¿intencional (flexibilidad comercial) o falta un tope?
- **`cuotasEsperadas`/`fechaFinEstimada` cuentan el día de desembolso como vencimiento de la cuota 1** — verificado como contrato intencional y probado (`src/utils/__tests__/credito.test.ts`); confirmar con negocio que se espera cobro el mismo día del desembolso.
