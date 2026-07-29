# HugoCobro — Fase 2B-2: Correcciones sobre el dinero — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Llevar a la app las correcciones sobre el dinero: refinanciar un crédito, anular un movimiento (desde Caja y desde el crédito), y una UI de alertas para el admin (ver + marcar resuelta).

**Architecture:** Las CFs (`refinanciarCredito`, `anularMovimiento`) y el trigger ya están desplegados; el cliente las consume vía `httpsCallable`. Único cambio de backend: relajar la regla de `alertas` para que el admin marque `resuelta`. Patrón de Fases anteriores: pantalla → hook/service; services sin React.

**Tech Stack:** Lo de fases previas (Expo 57, RN 0.86, Firebase Web SDK 12, Cloud Functions v2, Zod 4, Zustand 5, Jest 29 + emuladores en 8085).

**Spec:** `docs/superpowers/specs/2026-07-29-fase2b2-correcciones-dinero-design.md` — leerlo antes de ejecutar.

## Global Constraints

- Autorización real: la imponen las CFs (permiso de matriz `refinanciarCreditos`/`anularMovimientos` + pertenencia a ruta) y las reglas; `tienePermiso` en la UI solo oculta botones.
- Las pantallas NUNCA llaman a Firestore directo salvo la excepción explícita del editor de alertas (`updateDoc` de `resuelta`, análogo al editor de permisos): pantalla → hook/service.
- Cambio de reglas: SOLO `alertas` gana `allow update` por `adminVigente` con `hasOnly(['resuelta'])`. Nada más de las reglas se toca.
- **API async de Testing Library v14**: `render`, `renderHook`, `fireEvent.*` con `await`, `it` async.
- **Trampas de Jest de este repo** (ver memoria): el spy de `jest.mock` DEBE llevar prefijo `mock` (`const mockX = jest.fn()`); NADA de `await import(...)` en tests (usar imports estáticos); para sembrar en otro negocio en tests de functions, usar Admin SDK directo.
- Emulador Firestore/Auth/Functions en **8085/9099/5001**; anteponer `JAVA_HOME=/opt/homebrew/opt/openjdk PATH="/opt/homebrew/opt/openjdk/bin:$PATH"`. Tests de trigger aparte (`test:triggers`).
- Tokens de `src/theme.ts`, textos español, montos enteros. Reutilizar `calcularCredito` (utils), `tienePermiso`, `useMovimientosDia`, `listarAbonosDeCredito`, `useCredito`, `MoneyInput`, `Selector`, `Button`, `Card`, `Badge`, `TextField`, `Money`.
- Suites existentes verdes en toda tarea. TDD; un commit por tarea; Conventional Commits en español (mensaje de una línea, sin cuerpo ni co-author).

## File Structure

```
firestore.rules                    alertas update (Task 1)
src/__tests__/rules.emulator.test.ts   + tests de alertas update (Task 1)
src/features/operaciones/operacionesService.ts   refinanciar/anular wrappers (Task 2)
src/features/alertas/alertasService.ts           resolverAlerta (Task 2)
src/features/alertas/useAlertas.ts               onSnapshot alertas (Task 2)
src/features/alertas/etiquetas.ts                etiquetas de tipo de alerta (Task 5)
src/components/ModalAnular.tsx     (Task 3)
src/components/FormRefinanciar.tsx (Task 4)
app/(tabs)/caja.tsx                + anular por movimiento (Task 3)
app/credito/[id].tsx               + refinanciar + anular abono (Task 4)
app/admin/alertas.tsx              (Task 5)
app/(tabs)/perfil.tsx              + entrada Alertas con contador (Task 5)
```

---

### Task 1: Regla de `alertas` (admin marca resuelta) + tests

**Files:**
- Modify: `firestore.rules` (bloque `match /alertas/{alertaId}`)
- Test: `src/__tests__/rules.emulator.test.ts`

**Interfaces:**
- Consumes: helper `adminVigente` (ya en las reglas)
- Produces: el admin puede `update` una alerta cambiando SOLO `resuelta`; nadie más, ningún otro campo.

- [ ] **Step 1: Tests que fallan — agregar a `src/__tests__/rules.emulator.test.ts`**

Asegura que el import de `firebase/firestore` al inicio incluya `updateDoc`, `doc`, `setDoc` (ya suelen estar). Agrega al final:

```ts
it('alertas: admin marca resuelta; no otro campo; no-admin no', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), `${NEG}/alertas/al1`), {
      tipo: 'SOBREPAGO', movimientoId: 'm1', creditoId: 'c1', detalle: '',
      creadoEn: 1, resuelta: false,
    }));
  // admin marca resuelta
  await assertSucceeds(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { resuelta: true }));
  // admin NO puede cambiar otro campo
  await assertFails(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { detalle: 'hackeado' }));
  await assertFails(updateDoc(doc(admin1(), `${NEG}/alertas/al1`), { resuelta: false, tipo: 'X' }));
  // trabajador no puede
  await assertFails(updateDoc(doc(trab(), `${NEG}/alertas/al1`), { resuelta: true }));
});
```

(`admin1()`/`trab()` ya existen como helpers en el archivo; `NEG` = `negocios/n1`; el seed del `beforeEach` deja n1 vigente.)

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:emulator -- rules.emulator`
Expected: FAIL — `alertas` no permite update (write: if false)

- [ ] **Step 3: Editar `firestore.rules`** — reemplazar el bloque `match /alertas/{alertaId}` por:

```
      match /alertas/{alertaId} {
        allow read: if esSuperadmin() || adminVigente(negocioId);
        allow update: if adminVigente(negocioId)
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['resuelta']);
        allow create, delete: if false; // create solo Cloud Functions
      }
```

- [ ] **Step 4: Verificar + commit**

Run: `npm run test:emulator -- rules.emulator` → PASS (previos + 1 nuevo).

```bash
git add -A
git commit -m "feat(alertas): el admin puede marcar alertas como resueltas"
```

---

### Task 2: Servicios de operaciones y alertas + hook de alertas

**Files:**
- Create: `src/features/operaciones/operacionesService.ts`, `src/features/alertas/alertasService.ts`, `src/features/alertas/useAlertas.ts`
- Test: `src/features/operaciones/__tests__/operacionesService.test.ts`

**Interfaces:**
- Consumes: `functions`/`db` (`src/lib/firebase.ts`), `useSessionStore`, tipos `TipoCobro`, `Cuadre`-style `Alerta`
- Produces:
  - `refinanciarCredito(fns: Functions, datos: { negocioId; creditoId; interesPct: number; numCuotas: number; tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number; observacion?: string }): Promise<{ creditoNuevoId: string }>`
  - `anularMovimiento(fns: Functions, datos: { negocioId; movimientoId; motivo: string }): Promise<{ anulacionId: string }>`
  - `resolverAlerta(db: Firestore, negocioId: string, alertaId: string): Promise<void>`
  - `interface Alerta { id; tipo: 'SOBREPAGO' | 'CREDITO_INEXISTENTE'; movimientoId: string; creditoId: string | null; detalle: string; creadoEn: number; resuelta: boolean }`
  - `useAlertas(): { alertas: Alerta[]; pendientes: number; cargando: boolean }`

- [ ] **Step 1: Test que falla — `src/features/operaciones/__tests__/operacionesService.test.ts`**

```ts
import { anularMovimiento, refinanciarCredito } from '../operacionesService';

const mockHttpsCallable = jest.fn();
jest.mock('firebase/functions', () => ({
  httpsCallable: (_fns: unknown, nombre: string) => {
    mockHttpsCallable(nombre);
    return (data: unknown) => Promise.resolve({ data: { creditoNuevoId: 'cn', anulacionId: 'an', echo: data } });
  },
}));

it('refinanciarCredito llama la callable y devuelve creditoNuevoId', async () => {
  const r = await refinanciarCredito({} as never, { negocioId: 'n1', creditoId: 'c1', interesPct: 20,
    numCuotas: 12, tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 0 });
  expect(mockHttpsCallable).toHaveBeenCalledWith('refinanciarCredito');
  expect(r.creditoNuevoId).toBe('cn');
});

it('anularMovimiento llama la callable y devuelve anulacionId', async () => {
  const r = await anularMovimiento({} as never, { negocioId: 'n1', movimientoId: 'm1', motivo: 'error' });
  expect(mockHttpsCallable).toHaveBeenCalledWith('anularMovimiento');
  expect(r.anulacionId).toBe('an');
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- operacionesService` → FAIL

- [ ] **Step 3: Implementar `src/features/operaciones/operacionesService.ts`**

```ts
import { httpsCallable, type Functions } from 'firebase/functions';
import type { TipoCobro } from '../../types/models';

export async function refinanciarCredito(fns: Functions, datos: {
  negocioId: string; creditoId: string; interesPct: number; numCuotas: number;
  tipoCobro: TipoCobro; fechaInicio: string; dineroAdicional: number; observacion?: string;
}): Promise<{ creditoNuevoId: string }> {
  const fn = httpsCallable(fns, 'refinanciarCredito');
  const r = await fn(datos);
  return r.data as { creditoNuevoId: string };
}

export async function anularMovimiento(fns: Functions, datos: {
  negocioId: string; movimientoId: string; motivo: string;
}): Promise<{ anulacionId: string }> {
  const fn = httpsCallable(fns, 'anularMovimiento');
  const r = await fn(datos);
  return r.data as { anulacionId: string };
}
```

- [ ] **Step 4: Implementar `src/features/alertas/alertasService.ts`**

```ts
import { doc, updateDoc, type Firestore } from 'firebase/firestore';

export interface Alerta {
  id: string;
  tipo: 'SOBREPAGO' | 'CREDITO_INEXISTENTE';
  movimientoId: string;
  creditoId: string | null;
  detalle: string;
  creadoEn: number;
  resuelta: boolean;
}

export async function resolverAlerta(db: Firestore, negocioId: string, alertaId: string): Promise<void> {
  await updateDoc(doc(db, 'negocios', negocioId, 'alertas', alertaId), { resuelta: true });
}
```

- [ ] **Step 5: Implementar `src/features/alertas/useAlertas.ts`**

```ts
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Alerta } from './alertasService';

export function useAlertas(): { alertas: Alerta[]; pendientes: number; cargando: boolean } {
  const usuario = useSessionStore((s) => s.usuario);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [cargando, setCargando] = useState(true);
  const esAdmin = usuario?.rol === 'admin' || usuario?.rol === 'superadmin';
  const negocioId = usuario?.negocioId ?? null;
  useEffect(() => {
    // solo el admin puede leer alertas (las reglas lo restringen); para otros roles no se suscribe.
    if (!negocioId || !esAdmin) { setAlertas([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'alertas'), orderBy('creadoEn', 'desc'));
    return onSnapshot(q, (snap) => {
      setAlertas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Alerta));
      setCargando(false);
    });
  }, [negocioId, esAdmin]);
  return { alertas, pendientes: alertas.filter((a) => !a.resuelta).length, cargando };
}
```

- [ ] **Step 6: Verificar + commit**

Run: `npm test -- operacionesService` → PASS (2). `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(operaciones,alertas): servicios de refinanciar/anular y hook de alertas"
```

---

### Task 3: ModalAnular + anular en Caja

**Files:**
- Create: `src/components/ModalAnular.tsx`
- Modify: `app/(tabs)/caja.tsx`
- Test: `src/components/__tests__/ModalAnular.test.tsx`

**Interfaces:**
- Consumes: `anularMovimiento` (Task 2), `tienePermiso` (Fase 2B-1), `functions`, UI
- Produces: `ModalAnular({ visible, etiqueta, onAnular: (motivo: string) => void, onCerrar })` — pide motivo obligatorio; wiring de anular en la lista de movimientos de Caja.

- [ ] **Step 1: Test que falla — `src/components/__tests__/ModalAnular.test.tsx`**

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { ModalAnular } from '../ModalAnular';

it('exige motivo antes de anular', async () => {
  const onAnular = jest.fn();
  const { getByText, getByTestId } = await render(
    <ModalAnular visible etiqueta="GASTO · gasolina" onAnular={onAnular} onCerrar={() => {}} />);
  await fireEvent.press(getByText('Anular'));
  expect(onAnular).not.toHaveBeenCalled();
  await fireEvent.changeText(getByTestId('motivo'), 'error de digitación');
  await fireEvent.press(getByText('Anular'));
  expect(onAnular).toHaveBeenCalledWith('error de digitación');
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- ModalAnular` → FAIL

- [ ] **Step 3: Implementar `src/components/ModalAnular.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

export function ModalAnular(p: {
  visible: boolean; etiqueta: string;
  onAnular: (motivo: string) => void; onCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (p.visible) { setMotivo(''); setError(''); } }, [p.visible]);

  function anular() {
    if (!motivo.trim()) { setError('El motivo es obligatorio'); return; }
    p.onAnular(motivo.trim());
  }

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>Anular movimiento</Text>
          <Text style={s.detalle}>{p.etiqueta}</Text>
          <TextField etiqueta="Motivo" testID="motivo" value={motivo} onChangeText={setMotivo} />
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button titulo="Anular" variante="peligro" onPress={anular} />
          <Button titulo="Cancelar" variante="secundario" onPress={p.onCerrar} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { backgroundColor: theme.colors.fondo, borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg, padding: theme.spacing(5), gap: theme.spacing(2) },
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(2) },
  error: { color: theme.colors.peligro, textAlign: 'center' },
});
```

- [ ] **Step 4: Modificar `app/(tabs)/caja.tsx`**

Imports: agregar `Pressable` a los de 'react-native'; agregar `import { ModalAnular } from '../../src/components/ModalAnular';` y `import { anularMovimiento } from '../../src/features/operaciones/operacionesService';`; asegurar que `functions` esté importado de `../../src/lib/firebase` (junto a `db`); `Movimiento` de types si no está. `tienePermiso` ya está importado.

Dentro del componente `Caja`, junto a los otros `useState`, agregar:

```tsx
  const [anulando, setAnulando] = useState<import('../../src/types/models').Movimiento | null>(null);
  const puedeAnular = tienePermiso(usuario, negocio, 'anularMovimientos');
```

Agregar la función (junto a `registrar`/`reintentar`):

```tsx
  async function confirmarAnular(motivo: string) {
    if (!anulando) return;
    try {
      await anularMovimiento(functions, { negocioId: usuario!.negocioId!, movimientoId: anulando.id, motivo });
      setAnulando(null);
    } catch (e) {
      setAnulando(null);
      Alert.alert('No se pudo anular', (e as Error).message);
    }
  }
```

En el `renderItem` del FlatList de movimientos, reemplazar el bloque por:

```tsx
        renderItem={({ item }) => (
          <View style={s.fila}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.tipo}{item.descripcion ? ` · ${item.descripcion}` : ''}</Text>
              {item.estado === 'ANULADO' && <Badge texto="ANULADO" tono="neutro" />}
            </View>
            <Money valor={item.monto} />
            {puedeAnular && item.estado === 'VIGENTE' && (
              <Pressable onPress={() => setAnulando(item)} style={s.anular}>
                <Text style={s.anularTexto}>Anular</Text>
              </Pressable>
            )}
          </View>
        )}
```

Antes del `</View>` final del componente (junto al `<ModalMovimiento .../>`), agregar:

```tsx
      <ModalAnular visible={anulando !== null} etiqueta={anulando ? `${anulando.tipo} · ${formatearMoneda(anulando.monto)}` : ''}
        onAnular={(m) => { void confirmarAnular(m); }} onCerrar={() => setAnulando(null)} />
```

(Asegurar `formatearMoneda` importado de `../../src/utils/dinero`.) Agregar al StyleSheet:

```tsx
  anular: { marginLeft: theme.spacing(2), paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1),
    borderRadius: theme.radius.sm, borderWidth: 1, borderColor: theme.colors.peligro },
  anularTexto: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, fontWeight: '700' },
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- ModalAnular` → PASS. `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(caja): anular movimientos con modal de motivo"
```

---

### Task 4: FormRefinanciar + refinanciar y anular abono en el detalle del crédito

**Files:**
- Create: `src/components/FormRefinanciar.tsx`
- Modify: `app/credito/[id].tsx`
- Test: `src/components/__tests__/FormRefinanciar.test.tsx`

**Interfaces:**
- Consumes: `refinanciarCredito`/`anularMovimiento` (Task 2), `ModalAnular` (Task 3), `calcularCredito` (utils), `tienePermiso`, `useConectividad`, `Selector`, `MoneyInput`, UI
- Produces: `FormRefinanciar({ credito, conectado, guardando, onRefinanciar: (datos: { interesPct; numCuotas; tipoCobro; fechaInicio; dineroAdicional; observacion }) => void })`; wiring de refinanciar + anular abono en el detalle.

- [ ] **Step 1: Test que falla — `src/components/__tests__/FormRefinanciar.test.tsx`**

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormRefinanciar } from '../FormRefinanciar';

const credito = { saldoPendiente: 40000, nombreCliente: 'Ana' } as never;

it('previsualiza el nuevo crédito y refinancia con saldo + adicional', async () => {
  const onRefinanciar = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormRefinanciar credito={credito} conectado guardando={false} onRefinanciar={onRefinanciar} onCancelar={() => {}} />);
  await fireEvent.changeText(getByTestId('interes'), '20');
  await fireEvent.changeText(getByTestId('cuotas'), '12');
  await fireEvent.changeText(getByTestId('money-input'), '60000'); // dinero adicional
  // saldo 40000 + adicional 60000 = 100000 al 20% → total 120000
  expect(getByText('$120.000')).toBeTruthy();
  await fireEvent.press(getByText('Refinanciar'));
  expect(onRefinanciar).toHaveBeenCalledWith(expect.objectContaining({
    interesPct: 20, numCuotas: 12, tipoCobro: 'DIARIO', dineroAdicional: 60000 }));
});

it('sin conexión no permite refinanciar', async () => {
  const { getByText } = await render(
    <FormRefinanciar credito={credito} conectado={false} guardando={false} onRefinanciar={jest.fn()} onCancelar={() => {}} />);
  expect(getByText('Necesitas conexión')).toBeTruthy();
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- FormRefinanciar` → FAIL

- [ ] **Step 3: Implementar `src/components/FormRefinanciar.tsx`**

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { calcularCredito } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import { hoyISO } from '../utils/fecha';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { MoneyInput } from './ui/MoneyInput';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

const TIPOS = [{ valor: 'DIARIO', texto: 'Diario' }, { valor: 'CADA_DOS_DIAS', texto: 'Cada 2 días' }, { valor: 'SEMANAL', texto: 'Semanal' }];

export function FormRefinanciar(p: {
  credito: Credito; conectado: boolean; guardando: boolean;
  onRefinanciar: (datos: { interesPct: number; numCuotas: number;
    tipoCobro: 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'; fechaInicio: string;
    dineroAdicional: number; observacion: string }) => void;
  onCancelar: () => void;
}) {
  const [interes, setInteres] = useState('20');
  const [cuotas, setCuotas] = useState('24');
  const [tipoCobro, setTipoCobro] = useState<'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'>('DIARIO');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [adicional, setAdicional] = useState<number | null>(null);
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState('');

  const interesNum = Number(interes);
  const cuotasNum = Number(cuotas);
  const montoNuevo = p.credito.saldoPendiente + (adicional ?? 0);
  const calculo = interesNum >= 0 && cuotasNum > 0 ? calcularCredito(montoNuevo, interesNum, cuotasNum) : null;

  function refinanciar() {
    if (!(interesNum >= 0) || !(cuotasNum > 0)) { setError('Interés y cuotas inválidos'); return; }
    setError('');
    p.onRefinanciar({ interesPct: interesNum, numCuotas: cuotasNum, tipoCobro, fechaInicio,
      dineroAdicional: adicional ?? 0, observacion });
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <Text style={s.info}>Saldo a refinanciar: {formatearMoneda(p.credito.saldoPendiente)}</Text>
      <MoneyInput etiqueta="Dinero adicional (opcional)" valor={adicional} onCambio={setAdicional} />
      <TextField etiqueta="Interés %" testID="interes" keyboardType="number-pad" value={interes} onChangeText={setInteres} />
      <TextField etiqueta="Número de cuotas" testID="cuotas" keyboardType="number-pad" value={cuotas} onChangeText={setCuotas} />
      <Selector etiqueta="Tipo de cobro" valor={tipoCobro} opciones={TIPOS}
        onCambio={(v) => setTipoCobro(v as 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL')} testIDPrefijo="sel-tipo" />
      <TextField etiqueta="Fecha primer cobro (AAAA-MM-DD)" value={fechaInicio} onChangeText={setFechaInicio} />
      <TextField etiqueta="Observación" value={observacion} onChangeText={setObservacion} />
      {calculo && (
        <Card style={{ marginBottom: theme.spacing(3) }}>
          <View style={s.fila}><Text style={s.etq}>Nuevo total</Text><Text style={s.val}>{formatearMoneda(calculo.totalAPagar)}</Text></View>
          <View style={s.fila}><Text style={s.etq}>Valor cuota</Text><Text style={s.val}>{formatearMoneda(calculo.valorCuota)}</Text></View>
        </Card>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Refinanciar" onPress={refinanciar} cargando={p.guardando} deshabilitado={!p.conectado} />
      <Button titulo="Cancelar" variante="secundario" onPress={p.onCancelar} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  info: { color: theme.colors.texto, fontWeight: '600', marginBottom: theme.spacing(3) },
  fila: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: theme.spacing(1) },
  etq: { color: theme.colors.textoSuave }, val: { fontWeight: '700', color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
```

- [ ] **Step 4: Modificar `app/credito/[id].tsx`**

Imports a agregar: `Pressable` a 'react-native'; `import { ModalAnular } from '../../src/components/ModalAnular';`, `import { FormRefinanciar } from '../../src/components/FormRefinanciar';`, `import { anularMovimiento, refinanciarCredito } from '../../src/features/operaciones/operacionesService';`, `import { tienePermiso } from '../../src/features/auth/permisos';`, `import { useConectividad } from '../../src/features/conexion/useConectividad';`, `import { functions } from '../../src/lib/firebase';`, `Alert` de 'react-native'. `useSessionStore` ya expone `negocio` (usarlo para permisos).

Dentro del componente, agregar estados y flags (junto a los existentes):

```tsx
  const negocio = useSessionStore((s) => s.negocio);
  const conectado = useConectividad();
  const [refinanciando, setRefinanciando] = useState(false);
  const [guardandoRef, setGuardandoRef] = useState(false);
  const [anulandoAbono, setAnulandoAbono] = useState<Movimiento | null>(null);
  const puedeRefinanciar = tienePermiso(usuario, negocio, 'refinanciarCreditos');
  const puedeAnular = tienePermiso(usuario, negocio, 'anularMovimientos');
```

Funciones (junto a `cobrar`):

```tsx
  async function hacerRefinanciar(datos: { interesPct: number; numCuotas: number;
    tipoCobro: 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'; fechaInicio: string; dineroAdicional: number; observacion: string }) {
    if (!usuario?.negocioId || !credito) return;
    setGuardandoRef(true);
    try {
      const r = await refinanciarCredito(functions, { negocioId: usuario.negocioId, creditoId: credito.id, ...datos });
      setRefinanciando(false);
      router.replace(`/credito/${r.creditoNuevoId}`);
    } catch (e) {
      Alert.alert('No se pudo refinanciar', (e as Error).message);
    } finally { setGuardandoRef(false); }
  }
  async function anularAbono(motivo: string) {
    if (!anulandoAbono || !usuario?.negocioId) return;
    try {
      await anularMovimiento(functions, { negocioId: usuario.negocioId, movimientoId: anulandoAbono.id, motivo });
      setAnulandoAbono(null);
      void listarAbonosDeCredito(db, usuario.negocioId, credito!.id).then(setAbonos);
    } catch (e) { setAnulandoAbono(null); Alert.alert('No se pudo anular', (e as Error).message); }
  }
```

Si `refinanciando`, renderizar el formulario en vez del detalle (al inicio del `return`, tras los guards):

```tsx
  if (refinanciando && credito) {
    return <FormRefinanciar credito={credito} conectado={conectado} guardando={guardandoRef}
      onRefinanciar={(d) => { void hacerRefinanciar(d); }} onCancelar={() => setRefinanciando(false)} />;
  }
```

En la `Card` del crédito, tras el botón «Cobrar», agregar el botón Refinanciar:

```tsx
        {puedeRefinanciar && credito.estado === 'ACTIVO' && credito.saldoPendiente > 0 && (
          <Button titulo="Refinanciar" variante="secundario" onPress={() => setRefinanciando(true)} />
        )}
```

En el `renderItem` de abonos (la fila que muestra `item.fechaDia`), añadir la acción anular para abonos VIGENTES:

```tsx
        renderItem={({ item }) => (
          <View style={s.filaAbono}>
            <Text style={s.detalle}>{item.fechaDia}{item.estado === 'ANULADO' ? ' · ANULADO' : ''}</Text>
            <Money valor={item.monto} />
            {puedeAnular && item.estado === 'VIGENTE' && (
              <Pressable onPress={() => setAnulandoAbono(item)} style={s.anular}>
                <Text style={s.anularTexto}>Anular</Text>
              </Pressable>
            )}
          </View>
        )}
```

Antes del `</View>` final, junto al `<ModalCobrar .../>`, agregar:

```tsx
      <ModalAnular visible={anulandoAbono !== null}
        etiqueta={anulandoAbono ? `Abono ${formatearMoneda(anulandoAbono.monto)}` : ''}
        onAnular={(m) => { void anularAbono(m); }} onCerrar={() => setAnulandoAbono(null)} />
```

Agregar al StyleSheet los estilos `anular`/`anularTexto` (idénticos a los de caja.tsx del Task 3) y ajustar `filaAbono` para `flexDirection: 'row', alignItems: 'center'` si no lo tiene.

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- FormRefinanciar` → PASS (2). `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(creditos): refinanciar y anular abonos desde el detalle del crédito"
```

---

### Task 5: Etiquetas, pantalla de Alertas, entrada en Perfil y verificación integral

**Files:**
- Create: `src/features/alertas/etiquetas.ts`, `app/admin/alertas.tsx`
- Modify: `app/(tabs)/perfil.tsx`
- Test: `src/features/alertas/__tests__/etiquetas.test.ts`

**Interfaces:**
- Consumes: `useAlertas`/`resolverAlerta` (Task 2), `useSessionStore`, `db`, UI
- Produces: `ETIQUETA_ALERTA: Record<Alerta['tipo'], string>`; pantalla `app/admin/alertas.tsx`; entrada «Alertas» con contador en Perfil.

- [ ] **Step 1: Test que falla — `src/features/alertas/__tests__/etiquetas.test.ts`**

```ts
import { ETIQUETA_ALERTA } from '../etiquetas';

it('etiqueta en español para cada tipo de alerta', () => {
  expect(ETIQUETA_ALERTA.SOBREPAGO).toBe('Sobrepago');
  expect(ETIQUETA_ALERTA.CREDITO_INEXISTENTE).toBe('Crédito inexistente');
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- alertas` → FAIL

- [ ] **Step 3: Implementar `src/features/alertas/etiquetas.ts`**

```ts
import type { Alerta } from './alertasService';

export const ETIQUETA_ALERTA: Record<Alerta['tipo'], string> = {
  SOBREPAGO: 'Sobrepago',
  CREDITO_INEXISTENTE: 'Crédito inexistente',
};
```

- [ ] **Step 4: Implementar `app/admin/alertas.tsx`**

```tsx
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ETIQUETA_ALERTA } from '../../src/features/alertas/etiquetas';
import { resolverAlerta } from '../../src/features/alertas/alertasService';
import { useAlertas } from '../../src/features/alertas/useAlertas';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

export default function AdminAlertas() {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const { alertas } = useAlertas();
  if (!negocioId) return null;
  const ordenadas = [...alertas].sort((a, b) => Number(a.resuelta) - Number(b.resuelta));

  return (
    <FlatList data={ordenadas} keyExtractor={(a) => a.id}
      style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}
      renderItem={({ item }) => (
        <Card style={{ marginBottom: theme.spacing(2), opacity: item.resuelta ? 0.6 : 1 }}>
          <View style={s.fila}>
            <Badge texto={ETIQUETA_ALERTA[item.tipo]} tono={item.resuelta ? 'neutro' : 'peligro'} />
            {item.resuelta && <Text style={s.resuelta}>Resuelta</Text>}
          </View>
          <Text style={s.detalle}>{item.detalle || 'Anomalía detectada'}</Text>
          {!item.resuelta && (
            <Button titulo="Marcar resuelta" variante="secundario"
              onPress={() => { void resolverAlerta(db, negocioId, item.id); }} />
          )}
        </Card>
      )}
      ListEmptyComponent={<Text style={s.vacio}>Sin alertas. Todo en orden.</Text>} />
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(2) },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.texto, marginBottom: theme.spacing(2) },
  resuelta: { fontSize: theme.fontSize.xs, color: theme.colors.exito, fontWeight: '700' },
  vacio: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
```

- [ ] **Step 5: Registrar la pantalla en el guard `app/admin/_layout.tsx`**

Agregar dentro del `<Stack>`:

```tsx
      <Stack.Screen name="alertas" options={{ title: 'Alertas' }} />
```

- [ ] **Step 6: Agregar la entrada «Alertas» con contador en `app/(tabs)/perfil.tsx`**

Importar `useAlertas` de `../../src/features/alertas/useAlertas`. En el componente, dentro del bloque `{usuario.rol === 'admin' && (...)}`, agregar `const { pendientes } = useAlertas();` antes del `return` del componente (a nivel de componente, no dentro del JSX), y cambiar la lista de accesos de administración para incluir Alertas con su contador:

```tsx
    {[
      ['Rutas', '/admin/rutas', 0], ['Usuarios', '/admin/usuarios', 0],
      ['Permisos', '/admin/permisos', 0], ['Alertas', '/admin/alertas', pendientes],
    ].map(([texto, ruta, n]) => (
      <Pressable key={ruta as string} style={s.item} onPress={() => router.push(ruta as string)}>
        <Text style={s.itemTexto}>{texto}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {(n as number) > 0 && <Badge texto={String(n)} tono="peligro" />}
          <Text style={s.chevron}>›</Text>
        </View>
      </Pressable>
    ))}
```

(Importar `Badge` y `View` en perfil.tsx si no están. `useAlertas` se llama siempre a nivel de componente; para un no-admin devuelve `pendientes: 0` sin negocio, inofensivo.)

- [ ] **Step 7: Verificar que pasa** — Run: `npm test -- alertas` → PASS.

- [ ] **Step 8: Verificación integral** (emulador 8085, con `JAVA_HOME=...`)

- `npm test` → verde (unit + componentes: ModalAnular, FormRefinanciar, operacionesService, etiquetas)
- `npm run test:emulator` → verde (reglas de alertas)
- `npm run test:functions:emulator` y `npm run test:triggers` → verdes
- `npm run typecheck` y `npm --prefix functions run build` → limpios
- `npx expo export --platform android` → el bundle compila

Arreglar lo que falle antes de cerrar (commit `fix:` aparte).

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(alertas): pantalla de alertas del admin con contador y verificación integral"
```

---

## Agrupación en fases (para `progress.md`)

- **F1 Backend:** Task 1 (regla de alertas)
- **F2 Datos:** Task 2 (servicios, hook)
- **F3 Correcciones:** Tasks 3-4 (anular, refinanciar)
- **F4 Alertas + cierre:** Task 5

## Verificación end-to-end de la fase

1. Las 6 gates de la Task 5 en verde.
2. Manual (dispositivo/emulador contra Firebase real): con permiso, anular un abono → ver ANULADO + contra-asiento y saldos revertidos; refinanciar un crédito → nuevo crédito con saldo+adicional; provocar un sobrepago (o anomalía) para generar una alerta y marcarla resuelta desde Perfil → Administración → Alertas.

## Qué queda para la 2B-3

Historiales (cuadres pasados, pagos de suscripción) e interfaz de superadmin (crear negocios/admins, activar mensualidad).


