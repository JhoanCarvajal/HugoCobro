# Importar préstamos personales a HugoCobro (datos de prueba)

**Fecha:** 2026-08-03
**Estado:** Diseño aprobado (pendiente de plan de implementación)
**Autor:** jhoanscq@gmail.com + Claude

## 1. Objetivo

Poblar el negocio de `admin@hugocobro.app` en **producción** (`hugocobro-42dce`) con **datos de prueba realistas** derivados de la base de datos personal de préstamos en `~/Documents/negocios_inversiones/prestamos.md`.

Se importan **14 clientes**: 11 con crédito **activo** (los deudores de la tabla resumen) y 3 con crédito en estado **PAGADO** (Pablo, Carlos, Jhon Gómez), para tener historial. El resultado deja el negocio con **ledger de caja coherente** (movimientos, `rutas.saldoActual`, `resumenesDiarios`, `clientes.creditosActivos`), de modo que todos los módulos de la app (clientes, créditos, caja, resúmenes) se vean realistas.

**No es una migración fiel.** El modelo de `prestamos.md` (interés mensual recurrente que se paga aparte sin bajar capital, cuenta corriente con múltiples préstamos por cliente, distinción abono-capital vs pago-interés) NO se replica. Cada saldo de cliente se colapsa en **un crédito** de HugoCobro con su modelo de interés fijo.

## 2. Contexto: desajuste de modelos (por qué "datos de prueba" y no migración)

| Concepto | `prestamos.md` (origen) | HugoCobro (destino) |
|---|---|---|
| Interés | 20% **mensual recurrente**; se cobra aparte y **no reduce capital** | Fijo de una vez: `totalAPagar = monto × (1 + interesPct/100)` |
| Estructura | Cliente = cuenta corriente con **varios préstamos** | **Un crédito = un préstamo** discreto |
| Abonos | Distingue `abono capital` vs `pago interés` | Abono libre contra `totalAPagar` (no distingue) |
| Frecuencia | Mensual / informal | Solo `DIARIO` / `SEMANAL` / `CADA_DOS_DIAS` |
| Datos del cliente | Solo nombre + alias | Requiere apellido, cédula, dirección, teléfono, `rutaId` |

Por este desajuste, el objetivo es **semilla realista**, no fidelidad contable.

## 3. Modelo de datos de destino (resumen autoritativo)

Fuentes: `src/types/models.ts`, `firestore.rules`, `src/utils/credito.ts`, `src/features/movimientos/direccion.ts`.

Jerarquía (todo cuelga del negocio):
- `usuarios/{uid}` (raíz) — perfil; `negocioId` ata el usuario al negocio.
- `negocios/{negocioId}` (raíz) — tenant.
- `negocios/{negocioId}/rutas/{rutaId}` — "caja" de efectivo con `saldoActual`.
- `negocios/{negocioId}/clientes/{clienteId}`
- `negocios/{negocioId}/creditos/{creditoId}`
- `negocios/{negocioId}/movimientos/{movId}` — ledger + pagos; inmutable.
- `negocios/{negocioId}/resumenesDiarios/{rutaId}_{fechaDia}` — agregado diario.

Tipos clave (montos = enteros COP):
- **Cliente**: `id, rutaId, nombre, apellido, documento, direccionCasa, direccionNegocio, telefono, telefono2|null, observacion, activo, creditosActivos, creadoEn(epoch ms), creadoPor`.
- **Credito**: `id, rutaId, clienteId, nombreCliente, montoPrestado, interesPct, totalAPagar, numCuotas, valorCuota, tipoCobro, fechaInicio('YYYY-MM-DD'), fechaFinEstimada, observacion, estado, totalAbonado, saldoPendiente, refinancia*|null, creadoEn(epoch ms), creadoPor`.
- **Movimiento**: `id, tipo, rutaId, monto(>0), afectaCaja, fecha(Timestamp), fechaDia('YYYY-MM-DD'), descripcion, creditoId|null, clienteId|null, registradoPor, estado, ..., creadoEn(Timestamp), capturadoEn(epoch ms)`.

Fórmulas (`src/utils/credito.ts`):
```
totalAPagar = Math.round(montoPrestado * (1 + interesPct/100))
valorCuota  = Math.ceil(totalAPagar / numCuotas)
saldoPendiente = totalAPagar - totalAbonado
```

Signos de caja (`src/features/movimientos/direccion.ts`): entran `+INVERSION, +INGRESO, +ABONO`; salen `-RETIRO, -GASTO, -DESEMBOLSO`; neutros `REFINANCIACION, ANULACION` (`afectaCaja=false`).

**Nota de reglas:** `firestore.rules` (vía cliente) prohíbe crear créditos con saldo parcial, crear créditos ya `PAGADO`, y fechar movimientos en el pasado (`fecha == request.time`). Por eso la importación **debe** usar el **Admin SDK**, que salta las reglas — a cambio de mantener manualmente todos los agregados e invariantes.

## 4. Decisiones de diseño (confirmadas)

1. **Objetivo:** datos de prueba realistas (no migración fiel).
2. **Alcance:** los 14 clientes (11 activos + 3 pagados).
3. **Acceso a prod:** service-account key vía `GOOGLE_APPLICATION_CREDENTIALS` (la provee el usuario).
4. **Negocio destino:** ya existe; el script lo **descubre** (no lo crea).
5. **Ledger:** coherente/completo (movimientos + agregados).
6. **Interés (punto A):** `montoPrestado = saldo actual`, `interesPct = 20` para "20% mensual" y `0` para "sin interés". El saldo pendiente mostrado = `saldo × 1.2` en los del 20%. Total por cobrar activos ≈ **$10.703.800**.
7. **Cuotas (punto B):** `tipoCobro = 'SEMANAL'`, `numCuotas = 4` para todos.
8. **Enfoque:** script Admin SDK en dos fases (`--dry-run` / `--commit`), **directo a prod** (sin fase de emulador). El `--dry-run` es la red de seguridad.

## 5. Entregable

`scripts/importar-prestamos.mjs` (Node ESM, Admin SDK, patrón de `scripts/seed-demo.mjs`).

**Fases:**
- `--dry-run` (default): parsea el dataset, descubre el destino, calcula todos los documentos y **guarda `scratchpad/import-preview.json`** + imprime un resumen. No escribe en Firestore.
- `--commit`: pide confirmación escribiendo `si`, imprime el `projectId` destino, y escribe en batches/transacciones.

**Ejecución:**
```
# dry-run (no escribe)
GOOGLE_APPLICATION_CREDENTIALS=<llave.json> GCLOUD_PROJECT=hugocobro-42dce \
  node scripts/importar-prestamos.mjs --dry-run

# commit (escribe a prod)
GOOGLE_APPLICATION_CREDENTIALS=<llave.json> GCLOUD_PROJECT=hugocobro-42dce \
  node scripts/importar-prestamos.mjs --commit
```

El dataset de los 14 clientes va **embebido** en el script (constante), transcrito de `prestamos.md`, con el ID original `CLI-NNN`, alias, tasa, saldo/monto, y fecha de inicio. El `.md` NO se lee en runtime (evita acoplar el script a otro repo).

## 6. Descubrimiento del destino (runtime, antes de escribir)

1. `auth.getUserByEmail('admin@hugocobro.app')` → `uid`.
2. `usuarios/{uid}.negocioId` → `negocioId`. (Si falta, abortar con mensaje claro: el negocio debe existir.)
3. Listar `negocios/{negocioId}/rutas` activas → usar la primera. Si no hay ninguna, crear ruta `"Préstamos personales"` con `trabajadorId = supervisorId = uid` del admin, `activa=true`, `saldoActual=0`.
4. Todos los `creadoPor` / `registradoPor` = `uid` del admin.

## 7. Reglas de mapeo

### 7.1 Cliente (doc id determinístico `imp-CLI-NNN`)
- `nombre`/`apellido`: se parte el nombre canónico. Dos palabras → nombre + apellido (`Alejandro Rodas`→`Alejandro`/`Rodas`). Una palabra o apodo → `nombre` = todo, `apellido = ''`. `Tío de Nelson` → `nombre='Tío de Nelson'`, `apellido=''`.
- `documento`: ficticio determinístico `"9900000" + NN` (NN = número de CLI a 2 dígitos). Ej. CLI-002 → `"990000002"`.
- `telefono`: ficticio determinístico `"30000000" + NN`. Ej. CLI-002 → `"3000000002"`. `telefono2 = null`.
- `direccionCasa = 'N/D (importado)'`, `direccionNegocio = ''`.
- `observacion = "Importado de prestamos.md · CLI-NNN · alias: <alias|—> · tasa original: <20% mensual|sin interés>"`.
- `activo = true`. `creditosActivos = 1` (activos) / `0` (pagados).
- `rutaId`, `creadoPor` = uid admin. `creadoEn` = epoch ms de `fechaInicio` del cliente.

### 7.2 Crédito (doc id `imp-CLI-NNN-c1`)
- `interesPct = 20` si tasa "20% mensual", `0` si "sin interés".
- `montoPrestado` = saldo actual (activos) / monto histórico prestado (pagados).
- `totalAPagar = round(montoPrestado × (1 + interesPct/100))`.
- `tipoCobro = 'SEMANAL'`, `numCuotas = 4`, `valorCuota = ceil(totalAPagar / 4)`.
- `fechaInicio` = fecha del préstamo que origina el saldo vigente (ver tabla §7.4). `fechaFinEstimada` derivada con la util real si es importable; si no, `fechaInicio + 4 semanas`.
- `nombreCliente = nombre + ' ' + apellido` (trim).
- Activos: `estado='ACTIVO'`, `totalAbonado=0`, `saldoPendiente=totalAPagar`.
- Pagados: `estado='PAGADO'`, `totalAbonado=totalAPagar`, `saldoPendiente=0`.
- `creadoPor` = uid admin. `creadoEn` = epoch ms de `fechaInicio`.

### 7.3 Movimientos
- **DESEMBOLSO** (1 por crédito, id `imp-CLI-NNN-desembolso`): `tipo='DESEMBOLSO'`, `monto=montoPrestado`, `afectaCaja=true`, `fecha`=Timestamp de `fechaInicio`, `fechaDia`=`fechaInicio`, `descripcion='Desembolso (importado)'`, `creditoId`, `clienteId`, `registradoPor`=uid, `estado='VIGENTE'`, `capturadoEn`=epoch ms de `fechaInicio`.
- **ABONO** (solo pagados, 1 por crédito, id `imp-CLI-NNN-abono`): `tipo='ABONO'`, `monto=totalAPagar`, `fecha`/`fechaDia`= fecha de cancelación del `.md`, `descripcion='Cancelación (importado)'`, resto análogo.

### 7.4 Tabla de mapeo de los 14 clientes

**Activos (11)** — `montoPrestado` = saldo; `total` = `saldo×1.2` (20%) o `saldo` (0%); `cuota` = `ceil(total/4)`:

| CLI | Nombre / Apellido | Alias | interesPct | montoPrestado | totalAPagar | valorCuota | fechaInicio |
|-----|-------------------|-------|-----------:|--------------:|------------:|-----------:|-------------|
| 002 | Impacta / — | chibata | 20 | 50.000 | 60.000 | 15.000 | 2026-07-20 |
| 004 | Nelson / — | compadre | 20 | 3.700.000 | 4.440.000 | 1.110.000 | 2026-06-21 |
| 005 | Tío de Nelson / — | tio de nelson | 20 | 500.000 | 600.000 | 150.000 | 2026-07-02 |
| 006 | Alejandro / Rodas | alejo, alejandro | 0 | 4.159.500 | 4.159.500 | 1.039.875 | 2026-01-01 |
| 007 | Daniel / — | daniel, pri daniel | 0 | 477.000 | 477.000 | 119.250 | 2026-07-02 |
| 009 | Gabriela / Pulgarin | gaby | 0 | 260.500 | 260.500 | 65.125 | 2026-07-22 |
| 010 | Arrocin / — | arrocin | 20 | 110.000 | 132.000 | 33.000 | 2026-08-02 |
| 011 | Sebastián / Guatica | — | 20 | 50.000 | 60.000 | 15.000 | 2026-07-17 |
| 012 | Checho / — | checho | 20 | 300.000 | 360.000 | 90.000 | 2026-07-28 |
| 013 | Vallejo / — | vallejo | 20 | 100.000 | 120.000 | 30.000 | 2026-07-27 |
| 014 | Davinson / Betancur | davinson | 20 | 29.000 | 34.800 | 8.700 | 2026-08-02 |

**Pagados (3)** — `montoPrestado` = monto histórico prestado; `total` = `monto×1.2`; `saldoPendiente=0`:

| CLI | Nombre / Apellido | Alias | interesPct | montoPrestado | totalAPagar | fechaInicio | fecha cancelación (ABONO) |
|-----|-------------------|-------|-----------:|--------------:|------------:|-------------|---------------------------|
| 001 | Pablo / Maya | pablo | 20 | 100.000 | 120.000 | 2026-07-20 | 2026-07-21 |
| 003 | Carlos / — | don carlos | 20 | 350.000 | 420.000 | 2026-07-08 | 2026-08-01 |
| 008 | Jhon / Gomez | pollo | 20 | 20.000 | 24.000 | 2026-07-19 | 2026-07-25 |

Notas: CLI-006 usa el placeholder `2026-01-01` (fecha real desconocida en el `.md`). CLI-010 usa `2026-08-02` (el saldo vigente proviene del ciclo iniciado ese día; el ciclo previo ya estaba cancelado). CLI-003 `montoPrestado=350.000` = suma de sus dos préstamos originales (300.000 + 50.000).

## 8. Agregados / invariantes que el script mantiene

Tras escribir clientes/créditos/movimientos, en la misma corrida:

1. **`creditos`**: `totalAbonado`/`saldoPendiente`/`estado` coherentes (ya fijados en §7.2).
2. **`clientes.creditosActivos`**: 1 (activos) / 0 (pagados).
3. **`rutas.saldoActual`**: **recalculado** (no incremental) = Σ movimientos `VIGENTES` con `afectaCaja`, con signo por tipo, sobre TODOS los movimientos de la ruta (incluye los preexistentes que hubiera). Recalcular lo hace idempotente. Valor esperado solo con estos datos: `−9.736.000 (desembolsos activos) − 470.000 (desembolsos pagados) + 564.000 (abonos pagados) = −9.642.000`.
4. **`resumenesDiarios/{rutaId}_{fechaDia}`**: por cada `fechaDia` con movimientos, incrementar `prestado`/`numDesembolsos` (DESEMBOLSO) y `cobrado`/`numAbonos` (ABONO). La forma exacta de campos se toma de `ResumenDiario` en `models.ts` y `direccion.ts`. Recalcular por-día de forma idempotente (set del día completo a partir del conjunto importado).

## 9. Idempotencia y seguridad

- IDs determinísticos (`imp-CLI-NNN...`) + `set()` (no `add()`) → re-ejecutar **no duplica**.
- `rutas.saldoActual` y `resumenesDiarios` se **recalculan** (set absoluto), no se incrementan → re-ejecutar no descuadra la caja.
- `--commit` exige confirmación interactiva (`si`) e imprime el `projectId` destino antes de escribir.
- Si detecta docs con prefijo `imp-` ya presentes, lo advierte (sobrescritura esperada).
- El `--dry-run` genera el JSON exacto a revisar antes de cualquier escritura.

## 10. Verificación post-import

El script imprime un resumen final para cotejar contra el `.md`:
- Nº de clientes creados (14), créditos activos (11) y pagados (3).
- Total por cobrar (Σ `saldoPendiente` activos) esperado ≈ **$10.703.800**.
- `rutas.saldoActual` resultante ≈ **−9.642.000**.
- Sugerencia manual: abrir la app como `admin@hugocobro.app` y verificar la lista de clientes/créditos y el módulo de caja.

## 11. Fuera de alcance (YAGNI)

- No se replica interés mensual recurrente ni la separación capital/interés.
- No se reconstruye el historial multi-préstamo por cliente (p.ej. los 23 movimientos de Alejandro se colapsan en 1 crédito por su saldo).
- No se tocan cuadres, suscripción, alertas, ni otros negocios/usuarios.
- No se ejecuta contra el emulador (decisión del usuario: directo a prod con dry-run como salvaguarda).
- **Opcional no incluido:** agregar un movimiento `INVERSION` inicial para que `saldoActual` no quede negativo. Se puede añadir después si se quiere ver la caja en positivo.

## 12. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Escritura errónea en prod | `--dry-run` + JSON revisable + confirmación `si` + IDs idempotentes |
| Divergencia de fórmulas vs lógica real | Importar utils de `src/utils/credito.ts` si son ESM-importables; si no, duplicar exactamente las 3 fórmulas y referenciarlas |
| Forma de `resumenesDiarios` incorrecta | Derivar campos del tipo `ResumenDiario` y de `direccion.ts` antes de escribir |
| Negocio sin ruta | El script crea `"Préstamos personales"` si no hay ninguna |
| Re-ejecución descuadra caja | Recalcular `saldoActual`/`resumenesDiarios` (set absoluto), no incrementar |
| Trigger `onMovimientoCreado` pisa `saldoInicioDia/saldoFinDia` por-día tras la 1ª escritura | Correr `--commit` dos veces (la 2ª no re-dispara el trigger, y deja el recálculo del script como palabra final) |
