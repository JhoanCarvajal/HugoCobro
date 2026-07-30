# LOG-05 · Cerrar el oráculo de existencia cross-tenant en las Cloud Functions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evitar que las Cloud Functions revelen si un documento de **otro negocio** existe: hoy tres handlers hacen `get()` y lanzan "… no existe" **antes** de comprobar la pertenencia del `caller` al negocio, lo que permite a un actor de un tenant sondear la existencia de créditos, movimientos o usuarios de otro tenant.

**Architecture:** Dos formas de fix según el handler:
1. `anularMovimientoImpl` y `refinanciarCreditoImpl` reciben `data.negocioId` en el input → se valida la pertenencia con un guard síncrono **antes** del primer `get()`. Se extrae ese guard a un helper `exigirPertenencia(caller, negocioId)` (DRY; `puedeOperar` pasa a reusarlo).
2. `editarUsuarioImpl` opera sobre la colección **global** `usuarios/{uid}` (no hay `negocioId` en el input; la pertenencia se lee del propio doc) → no se puede validar antes del `get()`. El fix **unifica el mensaje** de "no existe" y "otro negocio" para el `caller` admin, volviéndolos indistinguibles.

**Tech Stack:** Firebase Cloud Functions (Admin SDK, `firebase-admin/firestore` y `firebase-admin/auth`), TypeScript, Jest contra los emuladores de Firestore/Auth (`demo-hugocobro`, puerto 8085).

## Global Constraints

- Proyecto del emulador: `demo-hugocobro`. Emuladores de Firestore/Auth en `127.0.0.1:8085`.
- **Requisito de entorno:** `firebase-tools` exige **Java 21+**. El `java` por defecto de esta máquina es 17; hay un JDK 26 en `/opt/homebrew/opt/openjdk`. Todos los comandos de emulador van precedidos de `export JAVA_HOME=/opt/homebrew/opt/openjdk` (override por-comando, sin cambios permanentes).
- `firebase` no está en el PATH global; usar `npx --no-install firebase ...`.
- El mensaje de pertenencia debe seguir siendo `'No perteneces a este negocio'` (el que ya lanza `puedeOperar`), para no distinguir por texto.
- El mensaje unificado de `editarUsuarioImpl` debe seguir conteniendo la palabra "negocio" (un test existente, `usuarios.emulator.test.ts:85`, valida `/negocio/i`).
- Los fixes no cambian la app ni las reglas; solo las Cloud Functions. Requieren redeploy de functions.

---

## File Structure

- `functions/src/handlers/movimientos.ts` — **Modificar**: añadir el helper exportado `exigirPertenencia`; que `puedeOperar` lo reuse; llamarlo al inicio de `anularMovimientoImpl` (antes del `get`).
- `functions/src/handlers/creditos.ts` — **Modificar**: importar `exigirPertenencia` y llamarlo al inicio de `refinanciarCreditoImpl` (antes del `get`).
- `functions/src/handlers/usuarios.ts` — **Modificar** `editarUsuarioImpl` (líneas 54-58): unificar los mensajes "no existe" / "otro negocio" para el admin.
- `functions/src/__tests__/operaciones.emulator.test.ts` — **Modificar**: 2 `it` nuevos (anular y refinanciar con negocio ajeno).
- `functions/src/__tests__/usuarios.emulator.test.ts` — **Modificar**: 1 `it` nuevo (editar usuario ajeno vs inexistente).

---

### Task 1: Validar pertenencia antes del `get` en anular y refinanciar

**Files:**
- Modify: `functions/src/handlers/movimientos.ts:6-19` (helper + `puedeOperar`), `:26-31` (llamada en `anularMovimientoImpl`)
- Modify: `functions/src/handlers/creditos.ts:4` (import), `:14-16` (llamada en `refinanciarCreditoImpl`)
- Test: `functions/src/__tests__/operaciones.emulator.test.ts`

**Interfaces:**
- Produces: `exigirPertenencia(caller: Caller, negocioId: string): void` exportado desde `handlers/movimientos.ts` — lanza `'No perteneces a este negocio'` si `caller` no es superadmin y `caller.negocioId !== negocioId`; no-op en caso contrario.
- Consumes: `anularMovimientoImpl({ db }, { negocioId, movimientoId, motivo }, caller)` y `refinanciarCreditoImpl({ db }, { negocioId, creditoId, interesPct, numCuotas, tipoCobro, fechaInicio, dineroAdicional }, caller)` — firmas sin cambios.

- [ ] **Step 1: Escribir los tests que fallan**

Añadir estos dos `it` al final de `functions/src/__tests__/operaciones.emulator.test.ts` (antes del comentario del "ÚLTIMO test del bloque" que vence el negocio, para no alterar su intención). El `beforeEach` ya siembra el negocio `nop` con crédito `c1` y movimiento `ab1`.

```typescript
it('anular con negocioId ajeno no revela existencia del movimiento (LOG-05)', async () => {
  const AJENO = { uid: 'z1', rol: 'admin' as const, negocioId: 'otro' };
  // Exista (ab1) o no (no-existe) el movimiento, el error debe ser el MISMO (pertenencia).
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'ab1', motivo: 'x' }, AJENO)).rejects.toThrow(/no perteneces/i);
  await expect(anularMovimientoImpl({ db },
    { negocioId: 'nop', movimientoId: 'no-existe', motivo: 'x' }, AJENO)).rejects.toThrow(/no perteneces/i);
});

it('refinanciar con negocioId ajeno no revela existencia del crédito (LOG-05)', async () => {
  const AJENO = { uid: 'z1', rol: 'admin' as const, negocioId: 'otro' };
  const base = { interesPct: 20, numCuotas: 12, tipoCobro: 'DIARIO' as const,
    fechaInicio: '2026-08-01', dineroAdicional: 0 };
  await expect(refinanciarCreditoImpl({ db },
    { negocioId: 'nop', creditoId: 'c1', ...base }, AJENO)).rejects.toThrow(/no perteneces/i);
  await expect(refinanciarCreditoImpl({ db },
    { negocioId: 'nop', creditoId: 'no-existe', ...base }, AJENO)).rejects.toThrow(/no perteneces/i);
});
```

- [ ] **Step 2: Correr los tests y verificar que fallan**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
SKIP_TRIGGER_TESTS=1 npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=operaciones"
```
Expected: FAIL en ambos `it` nuevos, en la **segunda** aserción de cada uno — con `movimientoId`/`creditoId` inexistente el handler lanza `'El movimiento no existe'` / `'El crédito no existe'` (no matchea `/no perteneces/i`). La primera aserción de cada test ya pasa. Esto confirma el oráculo (Red).

- [ ] **Step 3: Implementar el helper y aplicarlo**

**3a.** En `functions/src/handlers/movimientos.ts`, insertar el helper **antes** de `puedeOperar` (antes de la línea 6) y hacer que `puedeOperar` lo reuse. Reemplazar las líneas 6-19:

```typescript
export async function puedeOperar(
  db: Firestore, caller: Caller, negocioId: string, rutaId: string, permisoMatriz: string,
): Promise<void> {
  if (caller.rol === 'superadmin') return;
  if (caller.negocioId !== negocioId) throw new Error('No perteneces a este negocio');
  const negocio = await db.doc(`negocios/${negocioId}`).get();
  if (!esNegocioVigente(negocio.data(), Date.now())) throw new Error('La suscripción del negocio está vencida');
  if (caller.rol === 'admin') return;
  const ruta = await db.doc(`negocios/${negocioId}/rutas/${rutaId}`).get();
  const permisos = negocio.data()?.permisos?.[caller.rol] ?? {};
  const r = ruta.data();
  const enRuta = r && (r.trabajadorId === caller.uid || r.supervisorId === caller.uid);
  if (!enRuta || permisos[permisoMatriz] !== true) throw new Error('No autorizado');
}
```

por:

```typescript
export function exigirPertenencia(caller: Caller, negocioId: string): void {
  if (caller.rol === 'superadmin') return;
  if (caller.negocioId !== negocioId) throw new Error('No perteneces a este negocio');
}

export async function puedeOperar(
  db: Firestore, caller: Caller, negocioId: string, rutaId: string, permisoMatriz: string,
): Promise<void> {
  exigirPertenencia(caller, negocioId);
  if (caller.rol === 'superadmin') return;
  const negocio = await db.doc(`negocios/${negocioId}`).get();
  if (!esNegocioVigente(negocio.data(), Date.now())) throw new Error('La suscripción del negocio está vencida');
  if (caller.rol === 'admin') return;
  const ruta = await db.doc(`negocios/${negocioId}/rutas/${rutaId}`).get();
  const permisos = negocio.data()?.permisos?.[caller.rol] ?? {};
  const r = ruta.data();
  const enRuta = r && (r.trabajadorId === caller.uid || r.supervisorId === caller.uid);
  if (!enRuta || permisos[permisoMatriz] !== true) throw new Error('No autorizado');
}
```

**3b.** En el mismo archivo, en `anularMovimientoImpl`, añadir la llamada al guard **antes** del primer `get`. Reemplazar (líneas 26-29):

```typescript
  const { db } = deps;
  if (!data.motivo?.trim()) throw new Error('El motivo es obligatorio');
  const movRef = db.doc(`negocios/${data.negocioId}/movimientos/${data.movimientoId}`);
  const previo = await movRef.get();
```

por:

```typescript
  const { db } = deps;
  if (!data.motivo?.trim()) throw new Error('El motivo es obligatorio');
  exigirPertenencia(caller, data.negocioId);
  const movRef = db.doc(`negocios/${data.negocioId}/movimientos/${data.movimientoId}`);
  const previo = await movRef.get();
```

**3c.** En `functions/src/handlers/creditos.ts`, ampliar el import (línea 4):

```typescript
import { puedeOperar } from './movimientos';
```

por:

```typescript
import { exigirPertenencia, puedeOperar } from './movimientos';
```

y añadir el guard **antes** del primer `get` en `refinanciarCreditoImpl`. Reemplazar (líneas 14-16):

```typescript
  const { db } = deps;
  const viejoRef = db.doc(`negocios/${data.negocioId}/creditos/${data.creditoId}`);
  const previo = await viejoRef.get();
```

por:

```typescript
  const { db } = deps;
  exigirPertenencia(caller, data.negocioId);
  const viejoRef = db.doc(`negocios/${data.negocioId}/creditos/${data.creditoId}`);
  const previo = await viejoRef.get();
```

- [ ] **Step 4: Correr los tests y verificar que pasan**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
SKIP_TRIGGER_TESTS=1 npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=operaciones"
```
Expected: PASS. Los 2 `it` nuevos en verde (ahora ambos casos lanzan `'No perteneces a este negocio'` antes del `get`) y los tests existentes de `operaciones` siguen verdes (incluido `'operar en negocio VENCIDO…'`, que usa un caller del mismo negocio y no toca el nuevo guard).

- [ ] **Step 5: Commit**

```bash
git add functions/src/handlers/movimientos.ts functions/src/handlers/creditos.ts \
  functions/src/__tests__/operaciones.emulator.test.ts
git commit -m "fix(cf): validar pertenencia antes de leer en anular/refinanciar (LOG-05)"
```

---

### Task 2: Unificar el mensaje de existencia en `editarUsuarioImpl`

**Files:**
- Modify: `functions/src/handlers/usuarios.ts:54-58`
- Test: `functions/src/__tests__/usuarios.emulator.test.ts`

**Interfaces:**
- Consumes: `editarUsuarioImpl({ db, auth }, { uid, rol?, activo? }, caller)` — firma sin cambios.
- Produces: para un `caller` admin, un `uid` inexistente y un `uid` de otro negocio lanzan el **mismo** error `'El usuario no existe o no pertenece a tu negocio'`.

- [ ] **Step 1: Escribir el test que falla**

Añadir este `it` dentro del `describe('editarUsuarioImpl', …)` de `functions/src/__tests__/usuarios.emulator.test.ts` (p. ej. tras el test `'anti-escalada…'`, línea 91). `ADMIN` es de negocio `n1`.

```typescript
  it('editar usuario ajeno no revela existencia: mismo error exista o no el uid (LOG-05)', async () => {
    // usuario real de OTRO negocio (n2)
    const ajeno = await deps.auth.createUser({ email: `oraculo-${Date.now()}@test.com`, password: 'clave12345' });
    await deps.db.doc(`usuarios/${ajeno.uid}`).set({ nombre: 'X', apellido: 'Y', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n2', activo: true, creadoEn: 1, creadoPor: 'seed' });
    const errAjeno = await editarUsuarioImpl(deps, { uid: ajeno.uid, activo: false }, ADMIN)
      .then(() => null, (e) => e.message);
    const errInexistente = await editarUsuarioImpl(deps, { uid: 'uid-inexistente-xyz', activo: false }, ADMIN)
      .then(() => null, (e) => e.message);
    expect(errAjeno).toBe(errInexistente);            // indistinguibles
    expect(errAjeno).toMatch(/no existe o no pertenece/i);
  });
```

- [ ] **Step 2: Correr el test y verificar que falla**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
SKIP_TRIGGER_TESTS=1 npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=usuarios"
```
Expected: FAIL en `expect(errAjeno).toBe(errInexistente)` — hoy `errAjeno` es `'El usuario no pertenece a tu negocio'` y `errInexistente` es `'El usuario no existe'` (distintos). Confirma el oráculo (Red).

- [ ] **Step 3: Implementar el fix**

En `functions/src/handlers/usuarios.ts`, reemplazar (líneas 54-58):

```typescript
  const snap = await deps.db.doc(`usuarios/${data.uid}`).get();
  if (!snap.exists) throw new Error('El usuario no existe');
  const objetivo = snap.data()!;
  if (caller.rol === 'admin' && objetivo.negocioId !== caller.negocioId) {
    throw new Error('El usuario no pertenece a tu negocio');
  }
```

por:

```typescript
  const snap = await deps.db.doc(`usuarios/${data.uid}`).get();
  const objetivo = snap.exists ? snap.data()! : null;
  // Para el admin, "no existe" y "otro negocio" deben ser indistinguibles (evita oráculo cross-tenant, LOG-05).
  if (caller.rol === 'admin' && (!objetivo || objetivo.negocioId !== caller.negocioId)) {
    throw new Error('El usuario no existe o no pertenece a tu negocio');
  }
  if (!objetivo) throw new Error('El usuario no existe');
```

Nota: el superadmin (acceso global) conserva `'El usuario no existe'` — no hay oráculo cross-tenant que proteger para él. Las referencias posteriores a `objetivo` en la función quedan tras un `throw` si es null, por lo que su tipo sigue siendo no-nulo.

- [ ] **Step 4: Correr el test y verificar que pasa**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
SKIP_TRIGGER_TESTS=1 npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=usuarios"
```
Expected: PASS. El `it` nuevo en verde; el test existente `'anti-escalada…'` (línea 85, `.rejects.toThrow(/negocio/i)`) sigue verde porque el mensaje unificado contiene "negocio".

- [ ] **Step 5: Commit**

```bash
git add functions/src/handlers/usuarios.ts functions/src/__tests__/usuarios.emulator.test.ts
git commit -m "fix(cf): no distinguir usuario inexistente de ajeno para el admin (LOG-05)"
```

---

### Task 3: Regresión integral

**Files:** (ninguno — solo verificación)

- [ ] **Step 1: Suite completa de functions + typecheck**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
SKIP_TRIGGER_TESTS=1 npx --no-install firebase emulators:exec --only firestore,auth --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand"
npx tsc --noEmit
```
Expected:
- Toda la suite de `functions/src/__tests__` en verde (los tests previos + los 3 nuevos).
- `typecheck`: exit 0.

- [ ] **Step 2: Regresión de triggers (opcional pero recomendado)**

Run:
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
npm --prefix functions run build
npx --no-install firebase emulators:exec --only firestore,auth,functions --project demo-hugocobro \
  "npm --prefix functions test -- --runInBand --testPathPattern=triggers"
```
Expected: 3/3 en verde (los fixes no tocan triggers; confirma que nada colateral se rompió).

---

## Notas de despliegue

Los fixes viven en Cloud Functions. Para que apliquen en producción hay que redeployar:

```bash
firebase deploy --only functions
```

Es endurecimiento preventivo: no altera datos. La explotabilidad del oráculo es limitada (requiere un caller autenticado con rol admin/superadmin), por eso la auditoría lo situó entre Alto y Medio; el fix es barato y elimina la fuga de información cross-tenant.

## Self-Review

- **Cobertura del hallazgo LOG-05:** los 3 handlers señalados (`refinanciarCreditoImpl`, `anularMovimientoImpl`, `editarUsuarioImpl`) quedan cubiertos — dos con guard de pertenencia previo al `get` (Task 1), uno con mensaje unificado (Task 2). ✔
- **Sin placeholders:** todos los pasos traen código, tests y comandos reales. ✔
- **Consistencia de nombres:** `exigirPertenencia`, `puedeOperar`, `Caller`, `editarUsuarioImpl`, `objetivo`, `ADMIN`, `deps` — verificados contra el código actual. ✔
- **No rompe tests existentes:** `puedeOperar` conserva su comportamiento (guard extraído sin cambio semántico); el mensaje unificado de usuarios contiene "negocio" (compatible con `usuarios.emulator.test.ts:85`). ✔
- **Superadmin:** exento del guard de pertenencia (Task 1) y conserva el mensaje "no existe" (Task 2); comportamiento intencional. ✔
