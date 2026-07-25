# Pendientes para la Fase 2 (triados en la revisión final de Fase 1)

Origen: revisión final de la rama `fase1-fundacion` (2026-07-24). Ningún ítem bloquea el merge; todos fueron dictaminados DOCUMENTAR-FASE-2.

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
