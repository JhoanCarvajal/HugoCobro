# Auditoría HugoCobro — Informe 2: Posibles bugs de implementación

**Fecha:** 2026-07-30
**Alcance auditado:** Cloud Functions (`functions/src/**`), `firestore.rules`, servicios financieros (`src/features/**`, `src/utils/**`), estado/hooks/auth (`src/stores/**`, `src/features/{auth,conexion}/**`) y pantallas/forms (`app/**`, `src/components/**`).
**Método:** consolidación de 5 auditorías paralelas (A-backend, B-reglas, C-servicios, D-estado, E-pantallas) + **verificación** de cada hallazgo Crítico/Alto leyendo el código real citado (archivo:línea). Trabajo solo-lectura sobre el código; no se modificó ningún fuente.

Este informe cubre los defectos cuya naturaleza **primaria** es de **implementación** (fugas de refresco, guards de UI/reentrancia, races, validación de entrada, dedup de escrituras). Los defectos de lógica de negocio/autorización están en el informe hermano `auditoria-2026-07-30-errores-logica.md`.

---

## Tabla resumen

| Severidad | Cantidad | CONFIRMADO | PLAUSIBLE | ya_documentado (sí) |
|---|---|---|---|---|
| Crítico | 1 | 1 | 0 | 0 |
| Alto | 3 | 3 | 0 (1 precondición plausible) | 0 |
| Medio | 11 | 3 verif. | — | 3 |
| Bajo | 6 | 1 verif. | — | 1 |
| **Total** | **21** | **8** | — | **4** |

Crítico/Alto verificados **CONFIRMADO**: BUG-01, BUG-02, BUG-03, BUG-04 (comportamiento de código confirmado; su precondición de negocio queda PLAUSIBLE). `ya_documentado`: sí → BUG-05, BUG-08, BUG-09, BUG-20.

---

## Hallazgo Crítico

### BUG-01 — `cliente/[id]` busca el cliente dentro de la ruta seleccionada, no por documento directo: pantalla en blanco permanente, sin botón para volver
- **Severidad:** Crítico
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fix `4eb90ef`, TDD, en rama fix/grupo-alto-critico (pendiente merge/deploy); plan docs/superpowers/plans/2026-07-30-grupo-alto-critico.md
- **ya_documentado:** no.
- **Ubicaciones:** `app/cliente/[id].tsx:19-24,38-47`, dependencia `src/features/clientes/useClientesRuta.ts:12-18`.
- **Descripción:** La pantalla hace `const { clientes } = useClientesRuta(ruta?.id ?? null, 'todos'); const cliente = clientes.find(c => c.id === id); if (!cliente || !usuario?.negocioId) return null;`. Verificado: `useClientesRuta` consulta `where('rutaId','==',rutaId)` sobre la ruta seleccionada en el store global, **no** busca `clientes/{id}` directo, y si `rutaId` es null devuelve `[]`. Por tanto, si `ruta` es null (arranque en frío / restauración de navegación antes de rehidratar la ruta) o si el cliente pertenece a otra ruta, `cliente` queda `undefined` para siempre y la pantalla renderiza `null`: fondo en blanco, sin header (esta ruta está fuera de `(tabs)`/`admin`, el layout raíz usa `<Slot/>`, sin `<Stack>` con flecha de volver), y el JSX de éxito (líneas 38-47) tampoco tiene botón "Cancelar"/"Volver". La pantalla ignora el `cargando` que el hook sí expone (no distingue "cargando" de "no encontrado").
- **Escenario de fallo concreto:** El SO restaura la app directamente sobre `/cliente/abc123` tras matar el proceso; `ruta` es null → `clientes: []` → `cliente` undefined → `return null`. El usuario queda en una pantalla en blanco sin ningún elemento interactivo; en iOS (sin navegador de stack) no hay salida salvo forzar cierre. Lo mismo si un supervisor con varias rutas abre un cliente de la Ruta B con la Ruta A seleccionada.
- **Fix sugerido:** Buscar el cliente por documento directo (`getDoc`/`onSnapshot` sobre `clientes/{id}`); usar `cargando` para mostrar spinner y, si de verdad no existe, un mensaje "Cliente no encontrado" + botón de volver; y en todo caso un botón "Volver" siempre visible.
- **Nota:** El déficit de "sin botón para volver" y el `return null` que oculta afordancias también afecta a `credito/[id]`/formularios `nuevo` — ver BUG-07.

---

## Hallazgos Alto

### BUG-02 — La lista de abonos de un crédito NO se refresca tras cobrar (modo solo-online, el modo de producción actual)
- **Severidad:** Alto
- **Estado:** CONFIRMADO (regresión del merge reciente de "modo solo-online") · **RESUELTO (2026-07-30)** — fix `13a2828` (+ `2ab4982` aislamiento del refetch, + `5ba18f9` observabilidad), TDD, en rama fix/grupo-alto-critico (pendiente merge/deploy); plan docs/superpowers/plans/2026-07-30-grupo-alto-critico.md
- **ya_documentado:** no.
- **Ubicaciones:** `app/credito/[id].tsx:42-45` (efecto) y `:68-86` (`cobrar()`, rama solo-online); `:100-107` (`anularAbono`, que sí re-consulta). Reportado de forma independiente por los auditores D (#1) y E (#6).
- **Descripción:** El historial de abonos se carga con `listarAbonosDeCredito` (un `getDocs` puntual, no un listener) dentro de un `useEffect` cuya única dependencia dinámica es `pendientes.length` (línea 45: `[usuario?.negocioId, id, pendientes.length]`). Ese mecanismo fue diseñado para el modo offline, donde `cobrar()` llamaba `usePendientesStore.getState().agregar(...)`/`.retirar(...)` cambiando `pendientes.length`. Con `MODO_OFFLINE_HABILITADO = false` (config vigente, `src/config/modo.ts:7`), la rama online de `cobrar()` (líneas 73-85) **nunca toca `pendientesStore`** — solo hace `await confirmado`. Por tanto `pendientes.length` permanece en 0 y el efecto no se re-ejecuta tras cobrar. El saldo (vía `useCredito` con `onSnapshot`) sí baja en vivo, pero el nuevo abono no aparece en la lista hasta remontar la pantalla.
- **Escenario de fallo concreto:** Usuario abre `/credito/[id]`, ve 2 abonos. Toca "Cobrar", confirma; el abono queda escrito y el saldo baja arriba, pero la lista "Abonos" sigue mostrando solo los 2 viejos hasta salir y volver, o anular un abono (lo cual sí fuerza un refetch en `anularAbono`, línea 105).
- **Fix sugerido (trivial):** Añadir `void listarAbonosDeCredito(db, usuario!.negocioId!, credito!.id).then(setAbonos);` tras `await confirmado` (igual que ya hace `anularAbono`). Mejor aún: convertir `listarAbonosDeCredito` en una suscripción `onSnapshot` (como `useMovimientosDia`) para que la lista sea reactiva.

### BUG-03 — En Caja, "+ Inversión"/"− Retiro" no se deshabilitan mientras una operación está en curso → doble registro de dinero real
- **Severidad:** Alto
- **Estado:** CONFIRMADO · **RESUELTO (2026-07-30)** — fix `f529d34`, TDD, en rama fix/grupo-alto-critico (pendiente merge/deploy); plan docs/superpowers/plans/2026-07-30-grupo-alto-critico.md
- **ya_documentado:** no.
- **Ubicaciones:** `app/(tabs)/caja.tsx:132,134` (botones) vs `:128,130` (Gasto/Ingreso, que sí llevan `|| enviando`) y `:81-91` (`registrar()`).
- **Descripción:** Verificado línea por línea: los botones de Gasto (128) e Ingreso (130) usan `deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando}`, pero Inversión (132) y Retiro (134) usan solo `deshabilitado={!conectado}` — **sin `|| enviando`**. `registrar()` cierra el modal de inmediato (`setModal(null)`) antes del `await confirmado`, poniendo `enviando=true`/`false` alrededor del await. Como Inversión/Retiro no consultan `enviando`, quedan activos durante toda la ventana de red. A diferencia de ABONO/anulación, no hay dedup server-side: cada tap crea un `writeBatch` con `increment(-monto)` distinto → dos movimientos reales.
- **Escenario de fallo concreto:** Un supervisor toca "− Retiro" $50.000 y confirma; el modal se cierra al instante sin indicador de "enviando"; sigue conectado, así que el botón sigue habilitado; creyendo que no pasó nada, lo vuelve a tocar antes de que el primero termine → **dos retiros de $50.000** descontados de la caja.
- **Fix sugerido:** Añadir `|| enviando` a la condición de `deshabilitado` de "+ Inversión" y "− Retiro", igual que Gasto/Ingreso.
- **Nota:** El auditor E lo clasificó LÓGICA por el impacto financiero; se ubica aquí por ser primariamente un guard de reentrancia de UI ausente (bug de implementación) con consecuencia de doble conteo de dinero.

### BUG-04 — Un `trabajador` asignado a más de una ruta queda atascado en una sola, sin forma de cambiar
- **Severidad:** Alto (condicionada a que "multi-ruta por trabajador" sea posible/deseado)
- **Estado:** CONFIRMADO (comportamiento de código); **precondición PLAUSIBLE** (ver dudas) · **RESUELTO (2026-07-30)** — fix `f9c3896`, TDD, en rama fix/grupo-alto-critico (pendiente merge/deploy); plan docs/superpowers/plans/2026-07-30-grupo-alto-critico.md
- **ya_documentado:** no.
- **Ubicaciones:** `app/(tabs)/_layout.tsx:16-18,22` (auto-selección + pestaña "Rutas" oculta para trabajador), `src/features/rutas/useRutas.ts:14-16` (query no-admin sin `orderBy`).
- **Descripción:** Verificado: para no-admin, `useRutas` consulta `or(where trabajadorId, where supervisorId)` **sin `orderBy`** (el admin sí tiene `orderBy('nombre')`), orden no determinista. El efecto `if (esTrabajador && rutas.length > 0 && !ruta) seleccionar(rutas[0]);` auto-selecciona la primera y nunca se re-ejecuta (guard `!ruta`). Para el rol `trabajador`, la pestaña "Rutas" (único lugar para elegir ruta manualmente) está oculta (`href: esTrabajador ? null : undefined`). No hay chequeo de unicidad de `trabajadorId` entre rutas en la UI de admin ni en reglas.
- **Escenario de fallo concreto:** Un admin asigna el mismo `trabajadorId` a 2 rutas. Ese trabajador inicia sesión; `useRutas` devuelve ambas en orden arbitrario; el efecto fija `rutas[0]`. El trabajador no tiene forma de ver ni operar la otra ruta (la pestaña de selección no existe para su rol), sin ningún aviso.
- **Fix sugerido:** (a) Imponer `trabajadorId` único entre rutas activas (UI admin + documentar la invariante), o (b) si se permite multi-ruta, mostrar el selector de ruta también para el trabajador.

---

## Hallazgos Medio

### BUG-05 — `useAuth`: un `cargarPerfil` en vuelo puede resolver después de un logout/cambio de usuario y resucitar una sesión ya cerrada
- **Severidad:** Medio (el auditor D lo marcó Alto) · **Estado:** CONFIRMADO · **ya_documentado:** sí, **con discrepancia doc-vs-código** (ver abajo).
- **Ubicaciones:** `src/features/auth/useAuth.ts` (callback de `onAuthStateChanged`, `await cargarPerfil` seguido de `setSesion` sin re-chequear `auth.currentUser?.uid`).
- **Descripción:** El callback async no re-verifica que `auth.currentUser?.uid` siga siendo el mismo tras el `await cargarPerfil`, ni usa un epoch de petición. El fix ya presente (`cambioDeUsuario`/`uidAnterior` para resetear `rutaStore`) resuelve una carrera distinta, no esta.
- **Escenario de fallo concreto:** Usuario A inicia sesión (red lenta, `cargarPerfil(A)` en vuelo); antes de resolver, A cierra sesión → `onAuthStateChanged(null)` corre `limpiar()`. Luego la promesa de A resuelve y hace `setSesion(perfilA)`, resucitando el estado de sesión aunque `auth.currentUser === null`. La UI navega a `/(tabs)` como si A siguiera logueado hasta el próximo evento de auth; cualquier escritura falla contra las reglas.
- **Fix sugerido:** Capturar `const uidPeticion = user.uid;` antes del `await` y, tras resolver, `if (auth.currentUser?.uid !== uidPeticion) return;` antes de `setSesion`/`limpiar`; o un `useRef` de epoch.
- **Discrepancia doc-vs-código:** `PENDIENTES-FASE-2.md:15` lista este fix exacto como pendiente ("re-chequear `auth.currentUser?.uid` tras el await o usar epoch"), pero la nota inicial del mismo documento (`:5`) afirma que "la carrera de `useAuth`" fue **RESUELTA por la Fase 2A**. El código actual **no contiene** el re-chequeo ni el epoch — solo el fix de la otra carrera. El defecto sigue presente pese a que el changelog lo da por cerrado.
- **Nota de severidad:** Se consolida en Medio: la ventana es estrecha (login en vuelo + logout antes de resolver) y el propio documento lo trió como "endurecimiento menor". Además, `auth.currentUser` queda null, así que no hay escalada real de privilegios (las escrituras se rechazan); es sobre todo un estado de UI confuso.

### BUG-06 — `ModalAnular` no tiene estado de conexión ni de carga: se puede confirmar sin conexión y con doble-tap
- **Severidad:** Medio (el auditor E lo marcó Alto) · **Estado:** CONFIRMADO · **ya_documentado:** no.
- **Ubicaciones:** `src/components/ModalAnular.tsx:7-10` (interfaz sin `conectado`/`guardando`) y `:28` (botón "Anular" sin `deshabilitado`/`cargando`), usado desde `app/credito/[id].tsx:100-107,151-153` y `app/(tabs)/caja.tsx:106-115,162-163`.
- **Descripción:** Verificado: la interfaz es `{ visible, etiqueta, onAnular, onCerrar }` — sin `conectado` ni `guardando`. El botón "Anular" no recibe `deshabilitado` ni `cargando`. Ni `anularAbono` ni `confirmarAnular` verifican `conectado` antes de invocar `anularMovimiento`, ni deshabilitan mientras la llamada está en vuelo. Contrasta con el fail-fast explícito de `cobrar()` (`credito/[id].tsx:69-72`).
- **Escenario de fallo concreto:** Sin conexión, "Anular" no avisa de inmediato (a diferencia de `cobrar()`): la llamada se cuelga hasta que el SDK detecte el error de red. Con conexión, un doble-tap dispara dos `anularMovimiento` concurrentes.
- **Mitigación verificada (falso positivo parcial):** El daño de "doble anulación" está **acotado server-side**: `anularMovimientoImpl` (movimientos.ts:37) hace `if (m.estado !== 'VIGENTE') throw 'El movimiento ya está anulado'` dentro de la transacción, así que el segundo tap falla en vez de anular dos veces. El problema real es la falta de fail-fast por conexión y de estado de carga (cuelgue e inconsistencia de UX), no una doble anulación efectiva.
- **Fix sugerido:** Añadir `conectado`/`guardando` a la interfaz (como en `FormRefinanciar`), pasar `deshabilitado={!conectado}`/`cargando={guardando}` al botón, y aplicar el fail-fast `if (!conectado) { Alert...; return; }` en `anularAbono`/`confirmarAnular`.

### BUG-07 — `credito/[id]`/`cliente/[id]` quedan en blanco sin botón para volver si el recurso no carga; `credito/nuevo`/`cliente/nuevo` no tienen "Cancelar"
- **Severidad:** Medio (el auditor E lo marcó Alto) · **Estado:** CONFIRMADO · **ya_documentado:** no.
- **Ubicaciones:** `app/credito/[id].tsx:47` (`if (!credito || !usuario?.negocioId || !negocio) return null;` — antes del botón "Volver" de la línea 155, que por tanto no se renderiza en el caso de fallo); ausencia de botón "Cancelar" en `src/components/FormCredito.tsx` (solo "Crear crédito", línea 68) y `src/components/FormCliente.tsx` (solo "Guardar", línea 54), usados por `app/credito/nuevo.tsx` y `app/cliente/nuevo.tsx`.
- **Descripción:** Verificado: `FormCredito` y `FormCliente` no exponen `onCancelar` ni botón "Cancelar" (a diferencia de `FormRefinanciar`, que sí lo tiene). Estas 4 pantallas están fuera de `(tabs)`/`admin` (layout raíz con `<Slot/>`, sin header con flecha). `credito/[id]` ignora el `cargando` de `useCredito` y hace `return null` antes de su propio botón "Volver".
- **Escenario de fallo concreto:** Un usuario entra a crear cliente/crédito, se arrepiente y no encuentra ningún "Cancelar"/flecha de volver. Para `credito/[id]` con `id` inválido (deep link viejo, doc borrado), la pantalla es un blanco total.
- **Fix sugerido:** Usar `cargando` de `useCredito` para distinguir "cargando" de "no encontrado" y mostrar mensaje + botón de volver en vez de `return null`; añadir un botón "Cancelar" visible en `FormCredito`/`FormCliente` (que llame a `router.back()`), como `FormRefinanciar`. Relacionado con BUG-01 (variante más grave, en `cliente/[id]`).

### BUG-08 — `activarNegocio`: `dias` no se valida (acepta 0, negativos o no-enteros)
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** sí (`PENDIENTES:19`).
- **Ubicaciones:** `functions/src/handlers/suscripcion.ts:12-13,22`.
- **Descripción/escenario:** `monto` se valida, pero `dias` solo tiene default (`data.dias ?? 30`) sin validar signo/tipo; como `??` no reemplaza `0`, `dias: 0` pasa intacto → se registra el pago pero `activoHasta` no se mueve; peor, `dias: -60` puede dejar `activoHasta` en el pasado, suspendiendo un negocio vigente con un pago registrado como activación exitosa.
- **Fix sugerido:** `if (!Number.isInteger(dias) || dias <= 0) throw ...` antes de calcular.

### BUG-09 — Alertas del trigger (`SOBREPAGO`/`CREDITO_INEXISTENTE`) sin id determinista → duplicables por reintento at-least-once
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** sí (`PENDIENTES:54`).
- **Ubicaciones:** `functions/src/handlers/derivados.ts:19-22,27-30`.
- **Descripción/escenario:** Cada alerta se crea con `db.collection('alertas').doc()` (ID aleatorio). Los triggers `onDocumentCreated` son at-least-once; un reproceso del mismo evento crea una segunda alerta idéntica para el mismo `movimientoId`.
- **Fix sugerido:** ID determinista `${mov.id}_${tipo}` con `set(..., {merge:true})` o precondición de no-existencia.

### BUG-10 — `admin/alertas.tsx`: promesa de `resolverAlerta` sin `.catch()` ni gating de conexión
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `app/admin/alertas.tsx` (botón "Resolver", `void resolverAlerta(...)` sin `.catch`), `src/features/alertas/alertasService.ts` (sin try/catch interno).
- **Descripción/escenario:** `onPress={() => { void resolverAlerta(db, negocioId, item.id); }}` descarta la promesa sin manejar errores, y no verifica `conectado`. Sin conexión, la escritura falla en silencio (promesa rechazada no manejada), sin `Alert`; la alerta sigue apareciendo sin que el admin sepa por qué. Impacto de doble-tap bajo (idempotente).
- **Fix sugerido:** Envolver en `try/catch` con `Alert` de error; opcionalmente deshabilitar por `!conectado`.

### BUG-11 — Las pantallas de administración (Rutas/Usuarios/Permisos) no verifican conectividad, inconsistente con el fail-fast del resto de la app
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `app/admin/permisos.tsx:34-39`, `app/admin/rutas.tsx:22-34`, `app/admin/usuarios.tsx:22-36`.
- **Descripción/escenario:** Ninguna verifica `useConectividad()` antes de escribir ni deshabilita "Guardar" por falta de conexión, ni muestra el aviso "Necesitas conexión" que sí usan `FormRefinanciar`/`FormCredito`/`FormCliente`/`cuadre.tsx`. Sí hay `try/catch` con `Alert` (no es un cuelgue silencioso), pero la señal preventiva falta.
- **Fix sugerido:** Añadir `deshabilitado={!conectado}` + aviso "Necesitas conexión" por consistencia.

### BUG-12 — `credito/nuevo.tsx`/`cliente/nuevo.tsx`: guard silencioso si `ruta` es `null` al enviar
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `app/credito/nuevo.tsx:22` (`if (!usuario?.negocioId || !negocio || !ruta || !clienteId) return;`), `app/cliente/nuevo.tsx:20` (`if (!usuario?.negocioId || !ruta) return;`).
- **Descripción/escenario:** Ambos guardados retornan en silencio (sin `Alert`, sin `setGuardando`) si `ruta` es null al enviar. El disparador es una carrera (la ruta se reasigna/desactiva mientras el formulario sigue abierto); cuando ocurre, el usuario toca "Crear"/"Guardar" y literalmente no pasa nada.
- **Fix sugerido:** Reemplazar el `return` silencioso por `Alert.alert('Sin ruta seleccionada', ...)`.

### BUG-13 — Carrera sin cancelación en el `useEffect` que carga abonos de un crédito
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `app/credito/[id].tsx:42-45`.
- **Descripción/escenario:** El efecto `listarAbonosDeCredito(...).then(setAbonos)` no tiene limpieza ni bandera de cancelación. Tras refinanciar (`router.replace('/credito/${creditoNuevoId}')`, línea 95) el `id` cambia y se reusa la instancia; si la promesa del crédito viejo resuelve después que la del nuevo, `setAbonos` sobrescribe la lista correcta con los abonos del crédito anterior.
- **Fix sugerido:** `let cancelado = false; ...then(d => { if (!cancelado) setAbonos(d); }); return () => { cancelado = true; };`. Relacionado con BUG-02 (mismo efecto).

### BUG-14 — `clientes` y `creditos` no exigen `creadoPor == request.auth.uid` al crear (inconsistente con `movimientos`)
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:86-87` (clientes create), `firestore.rules:104-109` (creditos create).
- **Descripción/escenario:** `movimientos` sí exige `registradoPor == request.auth.uid` (línea 134), pero `clientes`/`creditos` no imponen el equivalente sobre `creadoPor`. Un trabajador vía SDK puede crear un cliente/crédito con `creadoPor: 'otro-uid'`, falsificando el rastro de atribución de altas (relevante para investigar fraude/comisiones).
- **Fix sugerido:** Añadir `&& request.resource.data.creadoPor == request.auth.uid` a ambas creaciones.

### BUG-15 — La creación de `ABONO`/`DESEMBOLSO` no valida que `clienteId` corresponda al `clienteId` del crédito referenciado
- **Severidad:** Medio · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:139-144`.
- **Descripción/escenario:** Se valida `creditoId` contra el crédito real (estado/rutaId/saldoPendiente) pero nunca se compara `clienteId` contra `credito(...).clienteId` — solo que sea `string`. Hoy ningún feature filtra `movimientos` por `clienteId` (impacto bajo), pero es un campo de integridad sin validar que una futura pantalla "historial por cliente" heredaría corrupto.
- **Fix sugerido:** Añadir `&& request.resource.data.clienteId == credito(negocioId, request.resource.data.creditoId).clienteId` en ambas ramas.

---

## Hallazgos Bajo

### BUG-16 — `crearUsuario`: `data.contrasena` sin guardar antes de leer `.length`
- **Severidad:** Bajo · **Estado:** CONFIRMADO · **ya_documentado:** no.
- **Ubicaciones:** `functions/src/handlers/usuarios.ts:26`.
- **Descripción/escenario:** Verificado: `if (!data.email || data.contrasena.length < 8) throw ...`. Si `data.contrasena` es `undefined`, `.length` lanza un `TypeError` nativo en vez del mensaje validado; el `try/catch` de `ejecutar()` lo convierte en `HttpsError`, pero con mensaje interno feo.
- **Fix sugerido:** `if (!data.email || !data.contrasena || data.contrasena.length < 8) throw ...`.

### BUG-17 — `calcularCredito`/`crearCredito` no validan `numCuotas`/`montoPrestado`; división por cero si se invoca sin pasar por el schema Zod
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `src/utils/credito.ts:8-11`, `src/features/creditos/creditosService.ts:16-17`.
- **Descripción/escenario:** `calcularCredito` hace `Math.ceil(totalAPagar / numCuotas)` sin comprobar `numCuotas > 0`. Solo el `nuevoCreditoSchema` (en el formulario) impone entero positivo; el servicio no es defensivo. `calcularCredito(100000, 20, 0)` → `valorCuota = Infinity`; si llega a `tx.set`, Firestore rechaza el valor no serializable con un error críptico. Contraste: `calcularRefinanciacion` (functions) sí valida.
- **Fix sugerido:** Replicar las guardas de `calcularRefinanciacion` (`numCuotas>=1`, `montoPrestado>0`, `interesPct>=0`) en `calcularCredito`.

### BUG-18 — `useConectividad` asume `conectado=true` antes del primer evento de NetInfo
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `src/features/conexion/useConectividad.ts:5`.
- **Descripción/escenario:** Estado inicial `useState(true)`, corregido solo al primer evento asíncrono de `NetInfo`. En arranque en frío sin red, los botones que dependen de `conectado` lucen habilitados hasta el primer evento; un "Cobrar" en esa ventana no hace fail-fast y queda en spinner hasta reconectar. Sin pérdida de datos.
- **Fix sugerido:** Inicializar en `null` (desconocido) y tratarlo como deshabilitado, o consultar `NetInfo.fetch()` síncrono al montar.

### BUG-19 — `useCuadreVigente` no expone `cargando` (a diferencia de sus hooks hermanos)
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `src/features/cuadres/useCuadreVigente.ts:7-15`.
- **Descripción/escenario:** Devuelve solo `{ cuadre }` (init null), sin `cargando`. En un día con cuadre ya existente, antes del primer snapshot la UI puede mostrar brevemente "Cerrar cuadre" en vez de "Re-cuadrar" (parpadeo visual; el servidor revalida).
- **Fix sugerido:** Añadir `cargando` como en los demás hooks y usarlo en `cuadre.tsx`.

### BUG-20 — Fórmula de interés simple y aritmética de fechas duplicadas manualmente entre cliente y Cloud Functions
- **Severidad:** Bajo (mantenibilidad) · **Estado:** reportado · **ya_documentado:** sí (comentario explícito en el propio archivo).
- **Ubicaciones:** `functions/src/logic/calculos.ts:11-16` vs `src/utils/fecha.ts:5-9` y `src/utils/credito.ts:4-11`.
- **Descripción/escenario:** Copias hoy idénticas, pero lógica financiera mantenida a mano en dos sitios sin test de paridad. Si se ajusta una (p. ej. al iterar refinanciación) sin replicar, el preview del cliente diverge del crédito que persiste la CF.
- **Fix sugerido:** Extraer a un paquete compartido, o añadir un test de paridad que falle si divergen.

### BUG-21 — La función `opera()` de `firestore.rules` está definida pero nunca se usa; su lógica está duplicada inline en 6 reglas de lectura
- **Severidad:** Bajo · **Estado:** reportado · **ya_documentado:** no.
- **Ubicaciones:** `firestore.rules:32-35` (definición) vs `:72-75, 84-85, 102-103, 127-128, 154, 161-162` (usos inline).
- **Descripción/escenario:** Código muerto y fuente de divergencia futura: si alguien actualiza `opera()` creyéndola en uso, o corrige una copia inline sin las demás, las lecturas quedarían inconsistentes. Hoy las copias son consistentes.
- **Fix sugerido:** Reemplazar las repeticiones por `opera(...)`, o eliminar la función.

---

## Deuda menor ya documentada (no se numera como hallazgo)

- **Código muerto por diseño de `MODO_OFFLINE_HABILITADO`** (`app/credito/[id].tsx:38,109,135-137`, `app/(tabs)/caja.tsx:49-50,94-104,136,144`): correctamente gateado con `{MODO_OFFLINE_HABILITADO && ...}`; deuda técnica, no bug. ya_documentado parcial.
- **Token `theme.colors.textoInverso` ausente, `'#fff'` hardcodeado** (`ui/Button.tsx`, `ui/Badge.tsx`, `FormCredito.tsx:52`): puramente visual. ya_documentado sí (`PENDIENTES:56,78`).

## Falsos positivos descartados / correcciones

- **BUG-06 (ModalAnular) — "doble anulación" es falso positivo parcial.** El daño de doble-tap está mitigado server-side por el guard `m.estado !== 'VIGENTE'` en `anularMovimientoImpl` (movimientos.ts:37): el segundo tap falla, no anula dos veces. El defecto real es la falta de fail-fast por conexión y de estado de carga. Severidad rebajada de Alto a Medio.
- **BUG-05 (useAuth) — sin escalada de privilegios.** `auth.currentUser` queda null tras el logout, así que las escrituras se rechazan en la capa de reglas; es un estado de UI confuso, no una brecha de acceso. Severidad rebajada de Alto a Medio.
- **BUG-03 (Inversión/Retiro) — NO es falso positivo.** Se verificó que, a diferencia de ABONO/anulación, no hay dedup server-side para INVERSION/RETIRO; el doble registro es real y sin mitigación. Se mantiene Alto.
- Ningún otro hallazgo grave (Crítico/Alto) resultó ser falso positivo total.
- **Duda de auditor E resuelta a favor del código:** "Anular un abono de un crédito REFINANCIADO desde la UI" (la UI no chequea `credito.estado`) está **bloqueado server-side**: `anularMovimientoImpl` (movimientos.ts:63-64) lanza "No se puede anular un abono de un crédito refinanciado". No es un hallazgo.

## Dudas para revisión humana

- **BUG-04:** ¿"1 trabajador = 1 ruta" es una invariante de negocio (y simplemente no está impuesta), o se espera soportar múltiples rutas por trabajador? De ello depende que BUG-04 sea Alto o irrelevante.
- **BUG-05:** el changelog (`PENDIENTES:5`) da por resuelta "la carrera de useAuth" pero el código no contiene el fix; confirmar si se asume cerrada por error.
- **Concurrencia real de abonos (TOCTOU):** el cliente valida `monto > saldoPendiente` contra el snapshot local y el `writeBatch` no usa `runTransaction`; las reglas sí revalidan server-side (get() fresco), por lo que a nivel de reglas no parece abrir saldo negativo. Se recomienda una prueba de emulador con dos abonos casi simultáneos desde dos sesiones.
- **`ModalCobrar.tsx:14`:** `setMonto(Math.min(p.credito.valorCuota, p.tope) || null)` — si `valorCuota` fuera `0`, el monto inicial se fuerza a `null`. No se halló camino realista para `valorCuota == 0` con datos válidos.
