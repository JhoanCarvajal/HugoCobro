# LOG-03 · Un `DESEMBOLSO` solo puede referenciar un crédito recién creado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar el hueco en `firestore.rules` por el que un actor con `crearCreditos` puede crear un movimiento `DESEMBOLSO` contra un crédito **ya existente** (desembolso fantasma), exigiendo que el crédito referenciado no exista antes de la escritura — es decir, que se cree en la misma operación atómica.

**Architecture:** La regla de creación de `movimientos` valida hoy el `DESEMBOLSO` con `creditoDespues` (`getAfter`), comprobando que tras la escritura el crédito quede `ACTIVO`, con la misma `rutaId` y `montoPrestado == monto` (`firestore.rules:145-148`). Pero `getAfter` no distingue un crédito nuevo de uno preexistente que ya cumple esos valores. El fix añade `!exists(.../creditos/$(creditoId))` a esa cláusula: en el flujo legítimo el crédito se crea con ID autogenerado en la misma transacción (no existía antes → pasa); en el ataque el crédito ya existe (→ rechazado). No cambia la app ni las Cloud Functions.

**Tech Stack:** Firestore Security Rules (`rules_version = '2'`), Jest + `@firebase/rules-unit-testing` contra el emulador de Firestore (`demo-hugocobro`, puerto 8085).

## Global Constraints

- Proyecto del emulador: `demo-hugocobro`. Emulador de Firestore en `127.0.0.1:8085` (ver `firebase.json` y `initializeTestEnvironment` en el test de reglas).
- **Requisito de entorno:** `firebase-tools` (v15+) exige **Java 21+**. En esta máquina el `java` por defecto es 17; hay un JDK 26 en `/opt/homebrew/opt/openjdk`. Todos los comandos de emulador de este plan van precedidos de `export JAVA_HOME=/opt/homebrew/opt/openjdk`. Es un override por-comando; no cambia nada permanente.
- `firebase` no está en el PATH global de esta máquina; usar `npx --no-install firebase ...` (firebase-tools está como dependencia local).
- El flujo legítimo de la app (`src/features/creditos/creditosService.ts`) crea el crédito con un **ID autogenerado nuevo** (`doc(collection(...))`) y escribe el `DESEMBOLSO` con ese `creditoId` en la **misma** `runTransaction`. El fix debe preservar ese flujo intacto.
- No superar el límite de accesos a documentos de Firestore Rules (10 por evaluación de documento). Tras el fix, la regla de `DESEMBOLSO` usa: `get(negocio)`, `get(ruta)`, `getAfter(credito)`, `exists(credito)` = 4 accesos únicos. Dentro del límite.

---

## File Structure

- `firestore.rules` — **Modificar** la cláusula del `DESEMBOLSO` en `match /movimientos/{movId}` `allow create` (líneas 145-148). Única fuente del fix.
- `src/__tests__/rules.emulator.test.ts` — **Modificar** (añadir 2 `it`). Hoy no hay ninguna prueba de `DESEMBOLSO` en las reglas; se añaden el caso legítimo (permitido) y el caso de ataque (rechazado).

Ningún otro archivo cambia. Las Cloud Functions no intervienen en la creación de créditos/desembolsos desde el cliente.

---

### Task 1: Exigir crédito inexistente en el `DESEMBOLSO`

**Files:**
- Modify: `firestore.rules:145-148`
- Test: `src/__tests__/rules.emulator.test.ts`

**Interfaces:**
- Consumes: helpers y seed existentes del test — `NEG = 'negocios/n1'`, `mov(extra)`, `admin1()` (contexto autenticado uid `adm1`, rol `admin`, con `crearCreditos` vía `adminVigente`), y el crédito sembrado `creditos/c1` (`estado: 'ACTIVO'`, `rutaId: 'r1'`, `montoPrestado: 100000`).
- Consumes: `assertSucceeds`, `assertFails` de `@firebase/rules-unit-testing`; `doc`, `setDoc`, `writeBatch` de `firebase/firestore`.
- Produces: regla `allow create` de `movimientos` que, para `tipo == 'DESEMBOLSO'`, exige adicionalmente `!exists(.../creditos/$(creditoId))`.

- [ ] **Step 1: Escribir los tests (uno rojo, uno de regresión)**

Primero, añadir `writeBatch` al import de `firebase/firestore` (líneas 5-7 del test). Cambiar:

```typescript
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
```

por:

```typescript
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
```

Luego añadir estos dos `it` (p. ej. justo después del test `'abono no supera saldo'`, línea 148). Se usa `admin1()` como actor con `crearCreditos`; el camino de regla es idéntico para un trabajador con ese permiso.

```typescript
it('DESEMBOLSO legítimo: crédito nuevo + desembolso en el mismo batch es permitido', async () => {
  const db = admin1();
  const batch = writeBatch(db);
  batch.set(doc(db, `${NEG}/creditos/c2`), {
    rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D', montoPrestado: 100000,
    interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'ACTIVO', totalAbonado: 0, saldoPendiente: 120000,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null,
    refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
  });
  batch.set(doc(db, `${NEG}/movimientos/d1`),
    mov({ tipo: 'DESEMBOLSO', creditoId: 'c2', clienteId: 'cl1', monto: 100000, registradoPor: 'adm1' }));
  await assertSucceeds(batch.commit());
});

it('DESEMBOLSO fantasma: contra un crédito preexistente es rechazado (LOG-03)', async () => {
  const db = admin1();
  // c1 ya existe (sembrado), ACTIVO, rutaId r1, montoPrestado 100000. Sin crearlo en el batch.
  await assertFails(setDoc(doc(db, `${NEG}/movimientos/d2`),
    mov({ tipo: 'DESEMBOLSO', creditoId: 'c1', clienteId: 'cl1', monto: 100000, registradoPor: 'adm1' })));
});
```

- [ ] **Step 2: Correr los tests y verificar que el de ataque falla**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "jest --runInBand --forceExit --testPathPattern=rules"
```
Expected: el test `DESEMBOLSO legítimo...` PASA; el test `DESEMBOLSO fantasma...` **FALLA** — con la regla actual el desembolso contra `c1` preexistente es aceptado, así que `assertFails` no se cumple. Esto confirma el bug (Red).

- [ ] **Step 3: Aplicar el fix a la regla**

En `firestore.rules`, reemplazar la cláusula del `DESEMBOLSO` (líneas 145-148):

```
          && (request.resource.data.tipo != 'DESEMBOLSO'
              || (creditoDespues(negocioId, request.resource.data.creditoId).estado == 'ACTIVO'
                  && creditoDespues(negocioId, request.resource.data.creditoId).rutaId == request.resource.data.rutaId
                  && creditoDespues(negocioId, request.resource.data.creditoId).montoPrestado == request.resource.data.monto));
```

por (se añade la condición `!exists(...)` como primer término del `DESEMBOLSO`):

```
          && (request.resource.data.tipo != 'DESEMBOLSO'
              || (!exists(/databases/$(database)/documents/negocios/$(negocioId)/creditos/$(request.resource.data.creditoId))
                  && creditoDespues(negocioId, request.resource.data.creditoId).estado == 'ACTIVO'
                  && creditoDespues(negocioId, request.resource.data.creditoId).rutaId == request.resource.data.rutaId
                  && creditoDespues(negocioId, request.resource.data.creditoId).montoPrestado == request.resource.data.monto));
```

Notas para el implementador:
- `$(database)` está en scope (viene del `match /databases/{database}/documents`); los helpers `credito()`/`creditoDespues()` ya lo usan igual.
- `exists()` evalúa el estado **antes** de la escritura: en el flujo legítimo el crédito es nuevo (no existe → `!exists` = true); en el ataque ya existe (→ `!exists` = false → rechazado).
- No añadir un helper nuevo: la condición va inline en la única cláusula que la necesita.

- [ ] **Step 4: Correr los tests y verificar que ambos pasan**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "jest --runInBand --forceExit --testPathPattern=rules"
```
Expected: PASS en ambos — `DESEMBOLSO legítimo...` (el crédito nuevo `c2` sigue permitido) y `DESEMBOLSO fantasma...` (`assertFails` se cumple porque la regla ahora rechaza `c1` preexistente).

- [ ] **Step 5: Regresión — suite completa de reglas y typecheck**

Verifica que ninguna otra regla se rompió.

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "jest --runInBand --forceExit --testPathPattern=rules"
npx tsc --noEmit
```
Expected:
- Toda la suite de `rules.emulator.test.ts` en verde (los tests preexistentes + los 2 nuevos).
- `typecheck`: sin errores (exit 0).

- [ ] **Step 6: Commit**

```bash
git add firestore.rules src/__tests__/rules.emulator.test.ts
git commit -m "fix(reglas): el DESEMBOLSO solo referencia créditos recién creados (LOG-03)"
```

---

## Notas de despliegue

El fix vive en `firestore.rules`. Para que aplique en producción hay que redeployar las reglas:

```bash
firebase deploy --only firestore:rules
```

Es preventivo hacia adelante: no altera datos existentes. Si se sospecha que en producción ya se colaron desembolsos fantasma, detectarlos es una consulta aparte (créditos con más de un movimiento `DESEMBOLSO` `VIGENTE`), fuera del alcance de este plan.

## Self-Review

- **Cobertura del hallazgo LOG-03:** el test `DESEMBOLSO fantasma` reproduce exactamente el ataque (movimiento único contra crédito preexistente) y Task 1 lo corrige; el test `DESEMBOLSO legítimo` protege el flujo real (crédito nuevo + desembolso en batch). ✔
- **Sin placeholders:** todos los pasos traen regla, tests y comandos reales. ✔
- **Consistencia de nombres:** `creditoDespues`, `$(database)`, `request.resource.data.creditoId`, `admin1()`, `mov()`, `NEG`, `writeBatch` — verificados contra `firestore.rules` y `rules.emulator.test.ts` actuales. ✔
- **Límite de accesos a documentos:** 4 accesos únicos tras el fix, bajo el máximo de 10. ✔
- **No rompe el flujo legítimo:** confirmado que `creditosService.ts` crea el crédito con ID nuevo en la misma transacción → `!exists` lo permite. ✔
