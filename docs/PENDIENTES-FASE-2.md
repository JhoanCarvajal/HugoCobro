# Pendientes para la Fase 2 (triados en la revisión final de Fase 1)

Origen: revisión final de la rama `fase1-fundacion` (2026-07-24). Ningún ítem bloquea el merge; todos fueron dictaminados DOCUMENTAR-FASE-2.

> **Nota:** Varios ítems de este documento fueron RESUELTOS por la Fase 2A (ver la sección final «Estado tras Fase 2A»): el abono offline (rediseño con escrituras encolables + trigger + verificación), la validación Zod antes de servicios, la carrera de `useAuth`, el gate de `verResumenDiario` en la UI, y el tope de la última cuota. Lo que la Fase 2A dejó pendiente para la 2B está en esa misma sección.

## Decisiones de diseño a resolver ANTES de construir la pantalla de cobro

- **Abono offline (spec §9 vs §6):** los servicios usan `runTransaction` (consistencia fuerte de agregados), que NO funciona sin conexión. El spec prometía cobrar sin señal (escrituras encoladas + `increment`). Resolver en el diseño de Fase 2: o se acepta requerir conexión para cobrar, o se rediseña el camino del abono con escrituras encolables (increments ciegos + reconciliación), sabiendo que `saldoInicioDia`/`saldoFinDia` y las validaciones de reglas (`fecha == request.time`, get() del crédito) dependen del modo online.
- **Re-cuadre de días pasados:** `cerrarCuadre` toma `saldoEsperado` de `ruta.saldoActual` (correcto para el mismo día). Si se re-cuadra un día pasado con movimientos posteriores, la diferencia sale falsa. Ajustar el cálculo (derivarlo del resumen del día) si el re-cuadre histórico se vuelve un flujo real.
- **`verResumenDiario` es ahora un gate de UI:** la lectura cruda del doc de resumen quedó abierta a los operadores de la ruta (necesaria para las transacciones). El permiso de la matriz debe aplicarse en la pantalla de resumen, no esperar que la regla lo haga.

## Endurecimientos menores diferidos

- `useAuth`: carrera teórica si el logout llega con `cargarPerfil` en vuelo → re-chequear `auth.currentUser?.uid` tras el await o usar epoch de petición.
- Validación runtime con Zod antes de llamar servicios: `nuevoClienteSchema.partial().parse()` en editar cliente; `nuevoCreditoSchema.parse()` antes de `crearCredito`; validar `tipoCobro` en functions.
- UI de abono: capar el monto sugerido a `saldoPendiente` (el servicio ya rechaza sobrepagos; con `valorCuota` redondeado por `ceil`, la última cuota es menor).
- `ejecutar()` en functions reenvía `e.message` crudo — sanear mensajes antes de exponer más operaciones.
- `activarNegocio`: validar `dias` (entero > 0); hoy solo lo usa superadmin.
- Aserciones `!` sobre `CAMPO_RESUMEN`/`CONTADOR_RESUMEN` para tipos no-caja: seguras hoy (callers solo pasan tipos mapeados); tipar con exhaustividad si se amplían los tipos.
- Valores de `saldoActual`/agregados del resumen de la PROPIA ruta no validados por reglas: el control compensatorio es el cuadre diario (detecta descuadres). Inviable de forzar en reglas sin romper las transacciones.
- Filtro de rutas inactivas en listados (hoy se listan; la escritura ya está bloqueada por reglas).
- Cobertura de tests pendiente: ramas supervisor/trabajador de servicios (solo el camino crítico del trabajador quedó cubierto), TOCTOU de permisos, concurrencia de cuadres.

## Infraestructura

- Índices §10 aún no creados porque ninguna query los usa: `movimientos (rutaId, tipo, fechaDia)` y `cuadres (rutaId, fechaDia, esVigente)` — agregarlos cuando Fase 2 construya esas pantallas.
- Antes de producción: `firebase deploy --only firestore:rules,firestore:indexes` (el emulador no valida índices) y crear el proyecto real de Firebase (hoy solo existe `demo-hugocobro` de emulador).
- `beforeSignIn` blocking function (spec §7.5, endurecimiento opcional del bloqueo por suscripción) sigue pendiente.
- Mantenimiento: `babel-preset-expo` fijado aparte del SDK; `--legacy-peer-deps` activo; revisar al subir Expo.
- Pantalla de suspendido (mensaje «Su servicio está suspendido. Comuníquese con los administradores de la plataforma») — el dato `suspendido` ya lo entrega `cargarPerfil`.

---

# Estado tras la Fase 2A (revisión final de la rama `fase2a-app-campo`, 2026-07-28)

La Fase 2A construyó la app de campo (login, navegación por rol, cobro offline con verificación de entrega, clientes/créditos, caja, resumen y cuadre) sobre la fundación. Revisión de rama completa + dos olas de fixes. Rama lista para merge.

## Resuelto en Fase 2A

- **Cobro offline con integridad** (§3 del spec 2A): escrituras encolables (`writeBatch`+`increment`), trigger `onMovimientoCreado` (PAGADO, saldos del día, alertas), y verificación de entrega. La garantía «nada se pierde en silencio» se entrega vía el rechazo de `batch.commit()` (señal FALLIDO, independiente del rol) + regla de lectura que resuelve docs inexistentes.
- Validación Zod antes de crear/editar cliente y crédito.
- `verResumenDiario` aplicado como gate de UI.
- Tope de abono corregido (sin doble resta; el snapshot ya refleja lo encolado).
- Higiene de sesión en dispositivo compartido: `useRutaStore` se resetea en logout/cambio de uid; `useSincronizacion` verifica solo los pendientes del uid actual, con try/catch por ítem.
- Validación gasto/retiro ≤ saldo de caja al capturar (§3.1).
- Feedback de fallo para INVERSIÓN/RETIRO (`.catch→Alert`).
- Emulador de Firestore movido a 8085 (conflicto recurrente con BlueStacks en 8080).

## Diferido a Fase 2B (triado DOCUMENTAR)

- **Administración** (alcance explícito de 2B): CRUD de rutas/usuarios y editor de matriz de permisos; refinanciar y anular desde la app; UI de alertas del admin; historiales (cuadres pasados, pagos de suscripción); interfaz de superadmin (hoy por `scripts/superadmin.mjs`).
- **Caché offline persistente**: el SDK web de Firebase en RN no persiste la caché de Firestore entre reinicios; tras un OS-kill offline, las listas salen vacías hasta reconectar (la integridad se preserva: los pendientes se detectan como FALLIDO al reconectar). Migrar a `@react-native-firebase` si se requiere offline persistente real.
- Deduplicación de alertas del trigger (id determinista `${movId}_${tipo}`) — hacer al construir la UI de alertas.
- Estado «🔄 Sincronizando…» del banner de conexión (hoy: offline / fallido / silencio).
- Token `theme.colors.textoInverso` para reemplazar los `'#fff'` sueltos (Button/Badge/BannerConexion) — parte del pulido visual.
- `capturadoEn` presente en la interfaz `Movimiento` pero no escrito por el camino transaccional (DESEMBOLSO/REFINANCIACIÓN/ANULACIÓN) — sin impacto (nadie lo lee); alinear si se consume.
- Divergencia §7.6 conocida: `cerrarCuadre` toma `saldoEsperado` de `ruta.saldoActual` (correcto para el día en curso; un re-cuadre de día pasado con movimientos posteriores daría diferencia falsa).
- Smoke-test manual del guard en cold-start con sesión persistida (recomendación de la revisión de Task 7).
- Pulido visual con mockups (diferido por diseño desde el spec 2A).

---

# Estado tras la Fase 2B-1 (revisión final de la rama `fase2b1-gestion-negocio`, 2026-07-28)

Gestión del negocio para el admin (rutas, usuarios, permisos). Revisión final: LISTO-PARA-MERGE, sin Critical/Important. Seguridad end-to-end verificada (anti-escalada, no-admin no administra, editor de permisos escribe solo `permisos`).

## Resuelto en Fase 2B-1
- Cloud Function `editarUsuario` (cambiar rol + activar/desactivar) con anti-escalada.
- Pantallas admin dentro de Perfil (solo admin): Rutas (CRUD + asignación), Usuarios (crear/editar/desactivar), editor de la matriz de Permisos.
- Índice `usuarios(negocioId, nombre)`.

## Diferido / decisiones para más adelante (todos DOCUMENTAR, ninguno bloquea)
- **✅ RESUELTO (Fase 2B-3, 2026-07-23):** decisión tomada — al vencer la mensualidad el negocio NO puede hacer NADA. Se agregó chequeo de vigencia a TODAS las CFs de operación (`crearUsuario`, `editarUsuario`, y `puedeOperar` → `anularMovimiento`/`refinanciarCredito`/`cerrarCuadre`) para admin y no-superadmin; superadmin exento; `activarNegocio` intacto. Las reglas de Firestore ya exigían vigencia en las escrituras directas (`operaEscritura` → `acceso`/`adminVigente` → `vigente`). El bloqueo queda cerrado por ambas puertas. La app además ya bloquea el acceso en la pantalla de suspensión. Revisión de seguridad (Opus): APROBADO, cobertura total.
- **Test recomendado (fast-follow):** agregar caso a `usuarios.emulator.test.ts` — «admin intenta editar a OTRO admin del mismo negocio» → rechazo (la rama existe y es correcta, pero sin test que la ejercite). Y reforzar el `.toThrow()` del caso auto-edición con regex de mensaje.
- Guard `app/admin/_layout.tsx` admite `superadmin` además de `admin` (el spec decía «solo admin»); inofensivo (superadmin → pantallas en blanco por `negocioId` null). Ajustar si se quiere estricto.
- Escrituras no atómicas en `editarUsuario` (claims+doc separados) — fallos parciales caen en dirección segura; sin escalada.
- Deuda de UI transversal: token `theme.colors.textoInverso` para reemplazar `'#fff'` (Button/Badge/BannerConexion/Selector); spinner de carga en pantallas; señal visual de fila admin no-interactiva.

## Siguientes sub-fases (2B-2, 2B-3)
- 2B-2: refinanciar y anular desde la app + UI de alertas del admin.
- 2B-3: historiales (cuadres, pagos de suscripción) e interfaz de superadmin.

---

# Estado tras la Fase 2B-2 (revisión final de `fase2b2-correcciones-dinero`, 2026-07-29)

Correcciones sobre el dinero desde la app. Revisión final: LISTO-PARA-MERGE.

## Resuelto en Fase 2B-2
- Refinanciar un crédito desde el detalle (preview del nuevo crédito, con «Cancelar»).
- Anular movimientos con motivo, desde Caja y desde el detalle del crédito (solo tipos anulables + permiso).
- UI de alertas del admin (ver + marcar resuelta), con contador de pendientes en Perfil.
- Regla de alertas endurecida: el admin solo puede fijar `resuelta = true`.

## Fase 2B-3 (parcial) — hecho
- ✅ Endurecer bloqueo por vencimiento en las Cloud Functions (ver «RESUELTO» arriba). Merge `b8b8c2f`, Functions redeployadas a producción.

## Decisión de alcance (2026-07-23) — FUERA de la app
Por decisión del usuario (superadmin único), esto NO se hace desde la app; se gestiona directo en Firestore o con scripts:
- Crear negocios y admins.
- Activar/renovar la mensualidad de cada negocio (`activoHasta`).
- Sin pasarela de pago en la app (el cobro de la suscripción es por transferencia/fuera de la app).

## Diferido / opcional (solo si se decide luego)
- Historiales en la app (solo lectura): cuadres pasados, pagos de suscripción. Hoy se consultan por Firestore.
- Mensaje/flujo de suspensión: ya muestra «Comuníquese con el superadministrador de la plataforma»; opcional un `beforeSignIn` para rechazar en el propio login (hoy autentica y cae en la pantalla de suspensión).

## Notas menores (DOCUMENTAR)
- El test «sin conexión» de FormRefinanciar no asela que el botón quede deshabilitado (la conducta ya es correcta; solo laguna de aserción).

---

## Modo solo-online (2026-07-23) — decisión y cómo revivir el offline

Decisión: la app opera **solo con internet** por ahora (`MODO_OFFLINE_HABILITADO = false` en
`src/config/modo.ts`). El código offline (cola de escritura + verificación diferida) no se
elimina: queda preservado, tipado y con sus tests verdes tras el flag. Motivo y diseño completo
en `docs/superpowers/specs/2026-07-23-modo-solo-online-design.md`; plan de implementación en
`docs/superpowers/plans/2026-07-23-modo-solo-online.md`.

Cómo revivir el offline:
1. Poner `MODO_OFFLINE_HABILITADO = true` en `src/config/modo.ts`.
2. (Opcional, para offline persistente real entre reinicios de la app) migrar a
   `@react-native-firebase` con `persistentLocalCache` — ver nota existente arriba sobre caché
   offline persistente.
