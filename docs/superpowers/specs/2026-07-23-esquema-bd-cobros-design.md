# Diseño: Esquema de base de datos — App de cobros

**Fecha:** 2026-07-23
**Estado:** Aprobado en brainstorming, pendiente de revisión final del spec

## 1. Contexto

App móvil en React Native para gestión de cobros de microcréditos por rutas (cobro diario/semanal). Varios negocios independientes usan la plataforma (SaaS). Cada negocio tiene rutas; cada ruta funciona como una caja de efectivo operada por un trabajador (cobrador), supervisada por un supervisor y administrada por el admin del negocio.

Este documento define el esquema de datos en Firestore, las invariantes contables y los flujos de dinero. No cubre pantallas ni navegación de la app.

## 2. Decisiones de diseño

| Decisión | Elección |
|---|---|
| Base de datos | Firestore (Firebase), con persistencia offline habilitada |
| Alcance | Multi-negocio (SaaS) con super-admin global |
| Autenticación | Firebase Auth, solo login. Usuarios creados por admin vía Cloud Function |
| Roles | 3 fijos (admin, supervisor, trabajador) + superadmin; permisos configurables por negocio |
| Modelo de caja | Ledger unificado: una colección `movimientos` con campo `tipo` |
| Inmutabilidad | Nunca se borra un movimiento; corrección = anulación (contra-asiento) + movimiento nuevo |
| Interés | Simple fijo: `totalAPagar = montoPrestado × (1 + interesPct/100)` |
| Cuotas | Sin cronograma individual: abonos libres contra el total; atraso derivado |
| Mora | No existe cargo por mora; el crédito vencido se refinancia |
| Cuadre | Cierre formal diario hecho por supervisor/admin (efectivo contado vs esperado) |
| Suscripción | Cada negocio paga mensualidad por transferencia; el superadmin activa 30 días. Al vencer, el negocio queda bloqueado automáticamente (ni login ni datos) |
| Montos | Pesos enteros (sin decimales) |
| Zona horaria | `America/Bogota` por defecto, configurable por negocio |

## 3. Jerarquía de usuarios

```
superadmin (dueño de la plataforma)
  └─ crea negocios y su admin inicial
admin (dueño del negocio)
  └─ crea supervisores y trabajadores, rutas, configura permisos
supervisor
  └─ opera las rutas donde figura como supervisorId; hace cuadres
trabajador (cobrador)
  └─ opera la ruta donde figura como trabajadorId; según matriz de permisos
```

## 4. Colecciones

### 4.1 `usuarios/{uid}` (raíz; uid = Firebase Auth UID)

```
nombre: string
apellido: string
telefono: string
documento: string
rol: 'superadmin' | 'admin' | 'supervisor' | 'trabajador'
negocioId: string | null        // null solo para superadmin
activo: boolean                 // desactivar en vez de borrar
creadoEn: timestamp
creadoPor: uid
```

- El token de Auth lleva custom claims `{ rol, negocioId }`; las reglas de seguridad validan contra ellos sin lecturas extra.
- La creación de usuarios pasa por la Cloud Function `crearUsuario` (el SDK cliente no puede crear otros usuarios sin cerrar la sesión propia). Superadmin crea admins; admin crea supervisores y trabajadores de su negocio.

### 4.2 `negocios/{negocioId}` (raíz)

```
nombre: string
activo: boolean                 // interruptor manual del superadmin
activoHasta: timestamp          // vencimiento de la suscripción; al pasar, el negocio queda bloqueado
zonaHoraria: string             // 'America/Bogota' por defecto
permisos: {
  supervisor: { [permiso]: boolean }
  trabajador: { [permiso]: boolean }
}
creadoEn: timestamp
creadoPor: uid                  // superadmin
```

### 4.2.1 `negocios/{id}/pagosSuscripcion/{pagoId}`

Historial inmutable de pagos y activaciones (misma filosofía del ledger: nunca se edita ni borra):

```
monto: number
medio: 'TRANSFERENCIA'          // único medio por ahora
referencia: string              // nro. de comprobante/transferencia (opcional)
diasActivados: number           // 30 por defecto
activoHastaAnterior: timestamp
activoHastaNuevo: timestamp
observacion: string
registradoPor: uid              // superadmin
creadoEn: timestamp
```

Llaves de la matriz `permisos` (mismas para ambos roles):

```
crearClientes, editarClientes,
crearCreditos, refinanciarCreditos,
registrarGastos, registrarIngresos,
registrarInversiones, registrarRetiros,
verSaldoCaja, verResumenDiario,
anularMovimientos, hacerCuadre
```

El admin siempre tiene todos los permisos dentro de su negocio. La matriz solo restringe a supervisor y trabajador.

### 4.3 `negocios/{id}/rutas/{rutaId}`

```
nombre: string
trabajadorId: uid
supervisorId: uid
activa: boolean
saldoActual: number             // agregado; ver invariante contable §6
creadoEn: timestamp
creadoPor: uid
```

### 4.4 `negocios/{id}/clientes/{clienteId}`

```
rutaId: string
nombre: string
apellido: string
documento: string
direccionCasa: string
direccionNegocio: string
telefono: string
telefono2: string | null
observacion: string
activo: boolean                 // bandera manual
creditosActivos: number         // contador derivado → filtro «con crédito activo»
creadoEn: timestamp
creadoPor: uid
```

Filtros de la lista de clientes: todos, activos, con crédito activo, con crédito vencido (derivado consultando créditos).

### 4.5 `negocios/{id}/creditos/{creditoId}`

```
rutaId: string
clienteId: string
nombreCliente: string           // denormalizado para listas
montoPrestado: number
interesPct: number
totalAPagar: number             // montoPrestado × (1 + interesPct/100)
numCuotas: number
valorCuota: number              // totalAPagar / numCuotas (redondeado a entero)
tipoCobro: 'DIARIO' | 'SEMANAL' | 'CADA_DOS_DIAS'
fechaInicio: 'YYYY-MM-DD'       // primer día de cobro
fechaFinEstimada: 'YYYY-MM-DD'  // fechaInicio + numCuotas × frecuencia
observacion: string
estado: 'ACTIVO' | 'PAGADO' | 'REFINANCIADO' | 'ANULADO'
totalAbonado: number            // agregado
saldoPendiente: number          // agregado: totalAPagar − totalAbonado
// solo si nació de una refinanciación:
refinanciaDeId: string | null
saldoTransferido: number | null
dineroAdicional: number | null
// solo si fue liquidado por una refinanciación:
refinanciadoPorId: string | null
creadoEn: timestamp
creadoPor: uid
```

Campos derivados (se calculan en el cliente, no se guardan):

- **Atraso:** `cuotasEsperadas(hoy) − totalAbonado / valorCuota`, donde `cuotasEsperadas` cuenta los días de cobro transcurridos desde `fechaInicio` según `tipoCobro`.
- **VENCIDO:** `hoy > fechaFinEstimada && saldoPendiente > 0` (es una vista sobre estado ACTIVO, no un estado guardado).

Un cliente puede tener varios créditos activos a la vez.

### 4.6 `negocios/{id}/movimientos/{movId}` — ledger unificado

Todo el dinero del negocio pasa por esta colección.

```
tipo: 'INVERSION' | 'RETIRO' | 'INGRESO' | 'GASTO'
    | 'DESEMBOLSO' | 'ABONO' | 'REFINANCIACION' | 'ANULACION'
rutaId: string
monto: number                   // siempre positivo; la dirección la da el tipo
afectaCaja: boolean             // false en REFINANCIACION y ANULACION
fecha: timestamp                // momento del registro (serverTimestamp)
fechaDia: 'YYYY-MM-DD'          // día contable en la zona horaria del negocio
descripcion: string             // obligatoria en GASTO, INGRESO, RETIRO, INVERSION
creditoId: string | null        // en ABONO, DESEMBOLSO, REFINANCIACION
clienteId: string | null        // en ABONO, DESEMBOLSO, REFINANCIACION
creditoNuevoId: string | null   // solo en REFINANCIACION
registradoPor: uid
estado: 'VIGENTE' | 'ANULADO'
anulaMovimientoId: string | null   // solo en ANULACION: ref al movimiento revertido
motivoAnulacion: string | null     // solo en ANULACION
creadoEn: timestamp
```

Dirección del dinero (fija por tipo):

| Entra a la caja | Sale de la caja | Neutro (`afectaCaja: false`) |
|---|---|---|
| INVERSION, INGRESO, ABONO | RETIRO, GASTO, DESEMBOLSO | REFINANCIACION, ANULACION |

`ANULACION` es contablemente neutra: la reversión del saldo la ejecuta la transacción de anulación una sola vez (al marcar el original como ANULADO y sacarlo del invariante §6). Si la anulación también contara en la suma, el saldo se descontaría dos veces.

Semántica de los tipos:

- **INVERSION / RETIRO:** capital que el dueño mete o saca de la caja de la ruta.
- **INGRESO / GASTO:** movimientos operativos del trabajador (descripción + valor).
- **DESEMBOLSO:** efectivo entregado al cliente al crear un crédito (o el `dineroAdicional` de una refinanciación).
- **ABONO:** pago de cuota; el cliente puede pagar el valor de la cuota o cualquier otro monto.
- **REFINANCIACION:** rastro contable de liquidar un crédito y trasladar su saldo a uno nuevo. No mueve efectivo.
- **ANULACION:** registro de auditoría que documenta la reversión de un movimiento errado (quién, cuándo, por qué). Neutra en caja; ver §5.

## 5. Inmutabilidad y correcciones

Regla del negocio: los movimientos jamás se eliminan; se corrigen con movimientos nuevos.

1. Las reglas de seguridad de Firestore **prohíben `delete`** sobre `movimientos`, siempre y para todos los roles.
2. **Corrección** = transacción que:
   - crea un movimiento `ANULACION` referenciando al original (`anulaMovimientoId`, `motivoAnulacion`, `afectaCaja: false`),
   - marca el original `estado: 'ANULADO'` (único update permitido; `monto`, `tipo` y `fecha` jamás cambian),
   - revierte los agregados afectados: `rutas.saldoActual`, `creditos.totalAbonado/saldoPendiente` (si era ABONO), `resumenesDiarios` del día,
   - opcionalmente se registra a continuación el movimiento correcto.
3. Tres documentos (original + anulación + corrección) = historia completa auditable.
4. Quién puede anular lo decide la matriz de permisos (`anularMovimientos`).
5. Toda esta lógica corre en la Cloud Function `anularMovimiento` para garantizar la transacción.

## 6. Invariante contable

Para toda ruta, en todo momento:

```
saldoActual = Σ monto de movimientos VIGENTES con afectaCaja=true que entran
            − Σ monto de movimientos VIGENTES con afectaCaja=true que salen
```

Toda escritura de movimiento actualiza `saldoActual` y el `resumenDiario` del día **en la misma transacción**. Una ANULACION deja los agregados exactamente como si el movimiento original nunca hubiera existido.

## 7. Flujos principales

### 7.1 Crear crédito

Batch atómico:
1. Crear doc en `creditos` (estado ACTIVO, `saldoPendiente = totalAPagar`, `totalAbonado = 0`).
2. Crear movimiento `DESEMBOLSO` por `montoPrestado`.
3. `rutas.saldoActual −= montoPrestado`; incrementar `resumenesDiarios.prestado`; `clientes.creditosActivos += 1`.

### 7.2 Abonar (cobrar cuota)

Transacción:
1. Crear movimiento `ABONO` por el monto recibido (libre, pero validado: `0 < monto ≤ saldoPendiente` — no se aceptan sobrepagos).
2. `creditos.totalAbonado += monto`; `saldoPendiente −= monto`; si `saldoPendiente == 0` → estado `PAGADO` y `clientes.creditosActivos −= 1`.
3. `rutas.saldoActual += monto`; `resumenesDiarios.cobrado += monto`.

### 7.3 Gasto / Ingreso / Inversión / Retiro

Transacción: crear movimiento (descripción + valor) + actualizar `saldoActual` + resumen del día. La diferencia es semántica y de permisos: INVERSION/RETIRO son capital del dueño; INGRESO/GASTO son operación del trabajador.

### 7.4 Refinanciar (Cloud Function `refinanciarCredito`)

Al vencer el plazo con saldo pendiente (o cuando se pacte), transacción:
1. Crédito viejo → `estado: 'REFINANCIADO'`, `refinanciadoPorId` (sus números quedan intactos).
2. Crédito nuevo: `montoPrestado = saldoTransferido + dineroAdicional`, interés/cuotas/tipoCobro/fechas nuevos, `refinanciaDeId`.
3. Movimiento `REFINANCIACION` por `saldoTransferido` (`afectaCaja: false` — el saldo trasladado no es efectivo que se mueva).
4. Si `dineroAdicional > 0`: movimiento `DESEMBOLSO` normal solo por ese monto (ese sí sale de caja).
5. `clientes.creditosActivos` neto queda igual (cierra uno, abre otro).

### 7.5 Activar suscripción (Cloud Function `activarNegocio`, solo superadmin)

El dueño del negocio paga por transferencia bancaria (fuera de la app). El superadmin verifica el pago y activa. Transacción:
1. Crear doc en `pagosSuscripcion` con monto, referencia y el antes/después del vencimiento.
2. `negocios.activoHasta = max(ahora, activoHasta) + diasActivados` — si paga antes de vencer, los días se suman al vencimiento; si paga vencido, cuentan desde hoy.

**Bloqueo automático al vencer** (sin cron ni tarea programada):
- Las reglas de seguridad de Firestore exigen, para todo usuario del negocio (admin, supervisor, trabajador), que `negocios.activo == true && request.time < negocios.activoHasta`. Vencida la fecha, toda lectura/escritura se rechaza al instante.
- En el arranque y el login, la app lee el doc del negocio: si está vencido o inactivo, cierra sesión y muestra: **«Su servicio está suspendido. Comuníquese con los administradores de la plataforma.»**
- El superadmin queda exento del chequeo (necesita entrar para reactivar).
- Endurecimiento opcional (fase posterior): blocking function `beforeSignIn` de Firebase Auth para rechazar el login desde el servidor.

### 7.6 Cuadre diario (Cloud Function `cerrarCuadre`)

Lo hace el supervisor o el admin, contrastando el efectivo físico del trabajador con lo que la app dice:
1. Leer `resumenesDiarios` de la ruta/día → totales y `saldoEsperado`.
2. El supervisor ingresa `efectivoContado`.
3. Crear doc en `cuadres` con la foto de totales, `diferencia = contado − esperado`, `cerradoPor`.
4. Si después del cierre se anula/corrige un movimiento de ese día, se re-cuadra: nuevo doc con `version + 1` y `esVigente: true`; el anterior pasa a `esVigente: false`. Los cuadres nunca se editan ni borran.

## 8. Agregados diarios

### `negocios/{id}/resumenesDiarios/{rutaId_fechaDia}`

```
rutaId: string
fechaDia: 'YYYY-MM-DD'
cobrado, gastado, ingresado, invertido, retirado, prestado: number
numAbonos, numGastos, numIngresos, numInversiones, numRetiros, numDesembolsos: number
saldoInicioDia: number          // saldoActual al primer movimiento del día
saldoFinDia: number             // se actualiza con cada movimiento
```

Se mantiene por incrementos en la transacción de cada movimiento. Alimenta la pantalla de resumen diario con una sola lectura y hace el cuadre barato (sin sumar cientos de movimientos).

### `negocios/{id}/cuadres/{cuadreId}`

```
rutaId: string
fechaDia: 'YYYY-MM-DD'
cobrado, gastado, ingresado, invertido, retirado, prestado: number   // foto al cerrar
saldoEsperado: number
efectivoContado: number
diferencia: number              // efectivoContado − saldoEsperado
observacion: string
cerradoPor: uid
version: number
esVigente: boolean
creadoEn: timestamp
```

## 9. Seguridad y acceso

| Rol | Alcance |
|---|---|
| superadmin | Lectura/escritura en todos los negocios; crea negocios y admins |
| admin | Todo su negocio (claims `negocioId`); usuarios, rutas, matriz de permisos |
| supervisor | Solo rutas donde `supervisorId == uid` y sus clientes/créditos/movimientos; cuadres |
| trabajador | Solo rutas donde `trabajadorId == uid`; capacidades según matriz de permisos |

- Reglas de Firestore validan claims (`rol`, `negocioId`) + pertenencia a la ruta + permiso de la matriz + **suscripción vigente** (`negocios.activo && request.time < negocios.activoHasta`, excepto superadmin).
- Operaciones que requieren transacciones multi-documento o privilegios van por Cloud Functions: `crearUsuario`, `anularMovimiento`, `refinanciarCredito`, `cerrarCuadre`, `activarNegocio`.
- Escrituras simples (abono, gasto, ingreso, cliente) pueden hacerse desde el cliente con transacciones del SDK, protegidas por reglas.
- Persistencia offline de Firestore habilitada: el cobrador registra abonos sin señal y sincronizan al volver la conexión. Nota: los incrementos de agregados usan `FieldValue.increment`, que es seguro con escrituras offline encoladas.

## 10. Índices requeridos (mínimos)

- `movimientos`: (`rutaId`, `fechaDia`), (`rutaId`, `tipo`, `fechaDia`), (`creditoId`, `fecha`)
- `creditos`: (`rutaId`, `estado`), (`clienteId`, `estado`)
- `clientes`: (`rutaId`, `activo`)
- `cuadres`: (`rutaId`, `fechaDia`, `esVigente`)

## 11. Fuera de alcance (por ahora)

- Cargo por mora o intereses sobre saldo (la refinanciación cumple ese papel).
- Registro público de usuarios, recuperación de cuenta self-service.
- Reportes mensuales/anuales consolidados (se derivan de `resumenesDiarios` cuando se necesiten).
- Fotos/GPS de clientes, impresión de recibos.

## 12. Checklist contra los requisitos originales

- [x] 3 roles modificables → roles fijos + matriz de permisos por negocio (§4.2)
- [x] Solo login, registro por admin → Firebase Auth + Cloud Function `crearUsuario` (§4.1)
- [x] Rutas con trabajador y supervisor asignados (§4.3)
- [x] CRUD clientes con todos los campos pedidos + filtro activos y más (§4.4)
- [x] CRUD créditos: cliente, tipo de cobro, fechas, interés, cuotas, total, observación (§4.5)
- [x] Cobrar dentro del crédito, monto libre (§7.2)
- [x] Gastos e ingresos de ruta: descripción + valor (§7.3)
- [x] Inversiones y retiros diferenciados de ingresos/gastos (§4.6, §7.3)
- [x] Ruta como caja con saldo (§6)
- [x] Cuadres: cobrado, gastado, ingresado, retirado + descuadre (§7.5, §8)
- [x] Resumen diario (§8)
- [x] Nunca se eliminan movimientos; corrección con movimiento nuevo (§5)
- [x] Vencimiento y refinanciación (§7.4)
- [x] Mensualidad por negocio: pago por transferencia, activación de 30 días por el superadmin, bloqueo automático al vencer con mensaje de contacto (§4.2.1, §7.5)
