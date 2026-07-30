# LOG-02 · Restaurar `creditosActivos` al anular el abono que pagó un crédito — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cuando se anula el abono que dejó un crédito en `PAGADO`, restaurar `clientes.creditosActivos` en `+1` dentro de la misma transacción, de modo que el crédito revivido vuelva a contar como cartera activa.

**Architecture:** El decremento de `creditosActivos` lo hace hoy el trigger `procesarMovimientoImpl` (`derivados.ts:33-38`) cuando un ABONO deja el crédito en `saldoPendiente === 0` (transición `ACTIVO → PAGADO`). La anulación de ese abono (`anularMovimientoImpl`, `movimientos.ts:61-72`) ya revierte el estado del crédito `PAGADO → ACTIVO`, pero **no** revierte el contador del cliente. El fix añade el incremento espejo, condicionado exactamente a esa transición inversa, dentro de la transacción de anulación. No requiere cambios en la app ni en las reglas.

**Tech Stack:** Firebase Cloud Functions (Admin SDK, `firebase-admin/firestore`), TypeScript, Jest contra el emulador de Firestore/Auth (`demo-hugocobro`, puerto 8085).

## Global Constraints

- Proyecto del emulador: `demo-hugocobro`. Emulador de Firestore/Auth en `127.0.0.1:8085` (ver `firebase.json`).
- Las Cloud Functions corren con Admin SDK: **ignoran** `firestore.rules`. No hay que tocar reglas para este fix.
- El increment del cliente debe usar `FieldValue.increment(1)` (operación atómica, **sin** `tx.get` previo) para no violar la regla de Firestore "todas las lecturas antes de todas las escrituras" en una transacción.
- Debe usarse `m.clienteId` (el clienteId del movimiento anulado), con guarda `if (... && m.clienteId)`, igual que el decremento espejo en `derivados.ts:35-38`.
- La condición de revivir es **exactamente** `c.estado === 'PAGADO' && saldoPendiente > 0` (la misma que ya decide `estado: 'ACTIVO'` en `movimientos.ts:70`). No incrementar en ningún otro caso.
- No introducir doble incremento: verificado que el movimiento `ANULACION` creado por la anulación tiene `afectaCaja: false`, por lo que el trigger `procesarMovimientoImpl` retorna en su primera línea (`derivados.ts:11`) y no toca `creditosActivos`.

---

## File Structure

- `functions/src/handlers/movimientos.ts` — **Modificar** el bloque de crédito de `anularMovimientoImpl` (líneas 61-72). Única fuente de verdad del fix.
- `functions/src/__tests__/operaciones.emulator.test.ts` — **Modificar** (añadir un `it`). Ya prueba `anularMovimientoImpl` contra el emulador con siembra directa de estados; es el lugar natural del test.

Ningún otro archivo cambia. La app cliente no anula localmente (modo solo-online → llama a la Cloud Function), así que no hay un segundo punto que corregir.

---

### Task 1: Restaurar el contador de cartera al revivir un crédito anulado

**Files:**
- Modify: `functions/src/handlers/movimientos.ts:61-72`
- Test: `functions/src/__tests__/operaciones.emulator.test.ts`

**Interfaces:**
- Consumes: `anularMovimientoImpl(deps: { db: Firestore }, data: { negocioId: string; movimientoId: string; motivo: string }, caller: Caller): Promise<{ anulacionId: string }>` — firma sin cambios.
- Consumes: `efectos.credito.deltaAbonado: number` de `efectosAnulacion` (`logic/anulacion.ts`); para un ABONO vale `-m.monto`.
- Produces: efecto observable nuevo — tras anular el abono final, `negocios/{negocioId}/clientes/{clienteId}.creditosActivos` queda incrementado en `+1` (de `0` a `1` en el escenario del test).

- [ ] **Step 1: Escribir el test que falla**

Añadir este `it` al final de `functions/src/__tests__/operaciones.emulator.test.ts` (el `beforeEach` existente ya siembra el negocio, ruta, cliente `cl1`, crédito `c1`, movimiento `ab1` y resumen; el test sobrescribe crédito y cliente al estado "ya pagado"):

```typescript
it('anular el abono final revive el crédito y restaura creditosActivos del cliente', async () => {
  // Estado de partida: el crédito quedó PAGADO por el abono ab1 y el trigger
  // ya descontó el contador del cliente (creditosActivos: 0).
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
    observacion: '', estado: 'PAGADO', totalAbonado: 120000, saldoPendiente: 0,
    refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
    creadoEn: 1, creadoPor: 'adm1' });
  await db.doc(`${NEG}/clientes/cl1`).update({ creditosActivos: 0 });

  await anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'abono duplicado' }, ADMIN);

  const cred = (await db.doc(`${NEG}/creditos/c1`).get()).data()!;
  expect(cred.estado).toBe('ACTIVO');
  expect(cred.totalAbonado).toBe(115000);
  expect(cred.saldoPendiente).toBe(5000);

  const cli = (await db.doc(`${NEG}/clientes/cl1`).get()).data()!;
  expect(cli.creditosActivos).toBe(1);
});
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:
```bash
SKIP_TRIGGER_TESTS=1 firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=operaciones"
```
Expected: FAIL en la aserción `expect(cli.creditosActivos).toBe(1)` → recibido `0` (el crédito ya revive a `ACTIVO` con la lógica actual, pero el contador del cliente no se restaura). Las tres aserciones del crédito ya pasan.

- [ ] **Step 3: Escribir la implementación mínima**

En `functions/src/handlers/movimientos.ts`, reemplazar el bloque de crédito (líneas 61-72):

```typescript
    if (efectos.credito && credito?.exists) {
      const c = credito.data()!;
      if (credito.data()!.estado === 'REFINANCIADO') {
        throw new Error('No se puede anular un abono de un crédito refinanciado');
      }
      const totalAbonado = c.totalAbonado + efectos.credito.deltaAbonado;
      const saldoPendiente = c.totalAPagar - totalAbonado;
      const revive = c.estado === 'PAGADO' && saldoPendiente > 0;
      tx.update(credito.ref, {
        totalAbonado, saldoPendiente,
        estado: revive ? 'ACTIVO' : c.estado,
      });
      if (revive && m.clienteId) {
        tx.update(db.doc(`negocios/${data.negocioId}/clientes/${m.clienteId}`),
          { creditosActivos: FieldValue.increment(1) });
      }
    }
```

Notas para el implementador:
- `FieldValue` ya está importado en la línea 1 del archivo. No añadir imports.
- El `tx.update` del cliente es una **escritura pura** (usa `increment`, no lee); va después de todos los `tx.get`, así que respeta el orden lecturas→escrituras de Firestore.
- No verificar existencia del cliente: `m.clienteId` de un ABONO siempre apunta a un cliente real, igual que el decremento espejo en `derivados.ts` no la verifica (simetría, YAGNI).

- [ ] **Step 4: Correr el test y verificar que pasa**

Run:
```bash
SKIP_TRIGGER_TESTS=1 firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=operaciones"
```
Expected: PASS. El nuevo `it` verde y el `it` existente de anulación (`contra-asiento, original ANULADO y agregados revertidos`) sigue verde.

- [ ] **Step 5: Regresión — suite de emulador de functions y triggers**

Verifica que el decremento simétrico sigue intacto y que nada más se rompió.

Run:
```bash
npm run test:functions:emulator
npm run test:triggers
npm run typecheck
```
Expected:
- `test:functions:emulator`: toda la suite de `functions/src/__tests__` en verde.
- `test:triggers`: el test `ABONO final: marca PAGADO, descuenta creditosActivos...` sigue en verde (el decremento `1 → 0` no cambió).
- `typecheck`: sin errores (exit 0).

- [ ] **Step 6: Commit**

```bash
git add functions/src/handlers/movimientos.ts functions/src/__tests__/operaciones.emulator.test.ts
git commit -m "fix(anular): restaurar creditosActivos al revivir un crédito pagado (LOG-02)"
```

---

## Notas de despliegue

Este fix vive en Cloud Functions. Para que aplique en producción hay que redeployar:

```bash
firebase deploy --only functions:onCallAnularMovimiento
```

(o `firebase deploy --only functions` si se prefiere desplegar todo). El fix es correctivo hacia adelante: **no** corrige contadores ya desincronizados por anulaciones previas. Si en producción ya hubo anulaciones de abonos finales, contar cuántos clientes tienen un crédito `ACTIVO` con `saldoPendiente > 0` pero `creditosActivos === 0` y reconciliarlos es un backfill aparte, fuera del alcance de este plan (documentarlo como pendiente si se detecta).

## Self-Review

- **Cobertura del hallazgo LOG-02:** el test reproduce el escenario exacto de la auditoría (crédito pagado → anular abono → contador debe volver a 1); Task 1 lo implementa. ✔
- **Sin placeholders:** todos los pasos traen código y comandos reales. ✔
- **Consistencia de tipos/nombres:** `anularMovimientoImpl`, `efectos.credito.deltaAbonado`, `FieldValue.increment`, `m.clienteId`, `creditosActivos` — todos verificados contra el código actual. ✔
- **Sin doble incremento:** verificado que el trigger ignora el movimiento `ANULACION` (`afectaCaja: false`). ✔
