# HugoCobro — Fase 2A: App de campo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la app visible para operar en la calle: login y navegación por rol, cobro de cuotas con soporte offline verificado, clientes y créditos, caja, resumen diario y cuadre — sobre la fundación de Fase 1.

**Architecture:** Las pantallas (expo-router) consumen hooks; los hooks consumen services y stores; los services reciben `db` y no importan React (patrón de Fase 1). El cobro offline usa la cola nativa de Firestore (`writeBatch` + `increment`, encolable sin señal) + un trigger de Cloud Function que mantiene los derivados (PAGADO, saldos del día, alertas) + un registro local de pendientes que verifica la entrega de cada movimiento y alerta si el servidor rechazó alguno.

**Tech Stack:** Lo de Fase 1 (Expo 57, RN 0.86, Firebase Web SDK 12, Zustand 5, Zod 4, Jest 29 + emuladores) + `@react-native-community/netinfo`.

**Spec:** `docs/superpowers/specs/2026-07-27-fase2a-app-campo-design.md` — leerlo antes de ejecutar.

## Global Constraints

- **Las pantallas NUNCA llaman a Firestore directo**: pantalla → hook → service/store. Los services reciben `db: Firestore` como primer parámetro y no importan React.
- **Offline SOLO para ABONO, GASTO e INGRESO** (vía `encolarAbono`/`encolarMovimientoCaja`). INVERSION/RETIRO, crear cliente/crédito y toda Cloud Function requieren conexión — la UI los deshabilita sin señal.
- **Nada se pierde en silencio**: toda escritura encolada se registra en `pendientesStore` con su `movId` pre-generado; `useSincronizacion` confirma contra el servidor y marca FALLIDO lo rechazado.
- `fechaDia` del movimiento = día de **captura** (`hoyISO(zonaHoraria)` al capturar); campo informativo `capturadoEn: number` (epoch del dispositivo).
- **El cliente ya no escribe** `creditos.estado` ni `resumenesDiarios.saldoInicioDia/saldoFinDia` — los mantiene el trigger `onMovimientoCreado`.
- Montos en pesos enteros positivos. Todos los textos de UI en español. Tokens de `src/theme.ts` (sin colores/tamaños sueltos en las pantallas).
- Validación con Zod ANTES de llamar servicios de creación/edición (`safeParse` + errores en pantalla).
- IDs de resumen `${rutaId}_${fechaDia}`. Proyecto de emulador `demo-hugocobro`. Los tests `*.emulator.test.ts` corren solo bajo `test:emulator`/`test:functions:emulator`/`test:triggers`.
- **Las suites existentes siguen verdes en toda tarea**: base actual 35 emulador app / 16 functions / 9 unit / typecheck / build.
- TDD; mínimo un commit por tarea; Conventional Commits en español.
- **API async de Testing Library v14 (React 19)**: `render`, `rerender`, `renderHook` y `fireEvent.*` devuelven promesas — se usan SIEMPRE con `await` (y el `it` correspondiente es `async`). Los bloques de test de este plan escritos en estilo síncrono se transcriben aplicando esa transformación mecánica (adjudicada el 2026-07-27 tras el bloqueo de la Task 1) y la transformación se declara en el reporte de la tarea.

## File Structure

```
src/
  theme.ts                          tokens (Task 1)
  components/
    ui/Button.tsx, TextField.tsx, Card.tsx, Badge.tsx, Money.tsx   (Task 1)
    ui/MoneyInput.tsx               (Task 2)
    BannerConexion.tsx              (Task 6)
  stores/
    pendientesStore.ts              (Task 6)
    rutaStore.ts                    (Task 8)
  features/
    movimientos/movimientosService.ts   + encolarAbono/encolarMovimientoCaja/listados (Task 4)
    auth/permisos.ts                (Task 11)
    conexion/useConectividad.ts, useSincronizacion.ts  (Task 6)
    rutas/useRutas.ts               (Task 8)
    creditos/useCreditosRuta.ts, useCredito.ts   (Task 8)
    clientes/useClientesRuta.ts     (Task 8)
    movimientos/useMovimientosDia.ts, useResumenDia.ts  (Task 8)
    cuadres/cuadresService.ts, useCuadreVigente.ts      (Task 12)
app/
  _layout.tsx                      guard (Task 7)
  (auth)/login.tsx, suspendido.tsx (Task 7)
  (tabs)/_layout.tsx               tabs por rol (Task 8)
  (tabs)/index.tsx                 Cobros: Créditos|Clientes (Task 9)
  (tabs)/caja.tsx, resumen.tsx     (Task 11)
  (tabs)/rutas.tsx, cuadre.tsx     (Task 12)
  (tabs)/perfil.tsx                (Task 8)
  credito/[id].tsx                 detalle + cobrar (Task 9)
  credito/nuevo.tsx                (Task 10)
  cliente/nuevo.tsx, cliente/[id].tsx  (Task 10)
functions/src/handlers/derivados.ts   trigger (Task 5)
firestore.rules                    ajuste creditos + alertas (Task 3)
app.config.js, eas.json            (Task 13)
```

---

### Task 1: Dependencias, theme y componentes UI base

**Files:**
- Create: `src/theme.ts`, `src/components/ui/Button.tsx`, `src/components/ui/TextField.tsx`, `src/components/ui/Card.tsx`, `src/components/ui/Badge.tsx`, `src/components/ui/Money.tsx`
- Test: `src/components/ui/__tests__/Button.test.tsx`, `src/components/ui/__tests__/Badge.test.tsx`

**Interfaces:**
- Produces: `theme` (tokens); `Button({ titulo, onPress, variante?: 'primario' | 'secundario' | 'peligro', deshabilitado?, cargando? })`; `TextField({ etiqueta, error?, ...props de TextInput })`; `Card({ children, style? })`; `Badge({ texto, tono: 'exito' | 'alerta' | 'peligro' | 'neutro' })`; `Money({ valor: number, grande?: boolean })`

- [ ] **Step 1: Instalar netinfo**

```bash
npx expo install @react-native-community/netinfo
```

- [ ] **Step 2: Tests que fallan**

`src/components/ui/__tests__/Button.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { Button } from '../Button';

it('dispara onPress y respeta deshabilitado', () => {
  const onPress = jest.fn();
  const { getByText, rerender } = render(<Button titulo="Cobrar" onPress={onPress} />);
  fireEvent.press(getByText('Cobrar'));
  expect(onPress).toHaveBeenCalledTimes(1);
  rerender(<Button titulo="Cobrar" onPress={onPress} deshabilitado />);
  fireEvent.press(getByText('Cobrar'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
```

`src/components/ui/__tests__/Badge.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { Badge } from '../Badge';

it('muestra el texto', () => {
  const { getByText } = render(<Badge texto="VENCIDO" tono="peligro" />);
  expect(getByText('VENCIDO')).toBeTruthy();
});
```

- [ ] **Step 3: Verificar que fallan**

Run: `npm test -- ui`
Expected: FAIL — módulos no existen

- [ ] **Step 4: Implementar `src/theme.ts`**

```ts
export const theme = {
  colors: {
    fondo: '#F6F7F9', tarjeta: '#FFFFFF', texto: '#1B1E23', textoSuave: '#6B7280',
    primario: '#2563EB', exito: '#16A34A', alerta: '#D97706', peligro: '#DC2626',
    borde: '#E5E7EB', deshabilitado: '#9CA3AF',
  },
  spacing: (n: number) => n * 4,
  radius: { sm: 8, md: 12, lg: 16 },
  fontSize: { xs: 12, sm: 14, md: 16, lg: 20, xl: 26 },
};
```

- [ ] **Step 5: Implementar los 5 componentes**

`src/components/ui/Button.tsx`:

```tsx
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../../theme';

const FONDOS = { primario: theme.colors.primario, secundario: theme.colors.tarjeta, peligro: theme.colors.peligro };

export function Button(p: {
  titulo: string; onPress: () => void;
  variante?: 'primario' | 'secundario' | 'peligro';
  deshabilitado?: boolean; cargando?: boolean;
}) {
  const variante = p.variante ?? 'primario';
  const inactivo = p.deshabilitado || p.cargando;
  return (
    <Pressable
      onPress={p.onPress}
      disabled={inactivo}
      style={[s.base, { backgroundColor: inactivo ? theme.colors.deshabilitado : FONDOS[variante] },
        variante === 'secundario' && s.secundario]}
    >
      {p.cargando ? <ActivityIndicator color="#fff" /> : (
        <Text style={[s.texto, variante === 'secundario' && { color: theme.colors.texto }]}>{p.titulo}</Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { padding: theme.spacing(3), borderRadius: theme.radius.md, alignItems: 'center' },
  secundario: { borderWidth: 1, borderColor: theme.colors.borde },
  texto: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: '600' },
});
```

`src/components/ui/TextField.tsx`:

```tsx
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { theme } from '../../theme';

export function TextField({ etiqueta, error, ...props }: TextInputProps & { etiqueta: string; error?: string }) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <TextInput style={[s.input, !!error && { borderColor: theme.colors.peligro }]}
        placeholderTextColor={theme.colors.textoSuave} {...props} />
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  input: { borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius.sm,
    padding: theme.spacing(3), fontSize: theme.fontSize.md, backgroundColor: theme.colors.tarjeta },
  error: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, marginTop: theme.spacing(1) },
});
```

`src/components/ui/Card.tsx`:

```tsx
import { StyleSheet, View, type ViewProps } from 'react-native';
import { theme } from '../../theme';

export function Card({ style, ...props }: ViewProps) {
  return <View style={[s.card, style]} {...props} />;
}

const s = StyleSheet.create({
  card: { backgroundColor: theme.colors.tarjeta, borderRadius: theme.radius.md,
    padding: theme.spacing(4), borderWidth: 1, borderColor: theme.colors.borde },
});
```

`src/components/ui/Badge.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

const TONOS = { exito: theme.colors.exito, alerta: theme.colors.alerta, peligro: theme.colors.peligro, neutro: theme.colors.textoSuave };

export function Badge(p: { texto: string; tono: keyof typeof TONOS }) {
  return (
    <View style={[s.badge, { backgroundColor: TONOS[p.tono] }]}>
      <Text style={s.texto}>{p.texto}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1), alignSelf: 'flex-start' },
  texto: { color: '#fff', fontSize: theme.fontSize.xs, fontWeight: '700' },
});
```

`src/components/ui/Money.tsx`:

```tsx
import { Text } from 'react-native';
import { formatearMoneda } from '../../utils/dinero';
import { theme } from '../../theme';

export function Money(p: { valor: number; grande?: boolean }) {
  return (
    <Text style={{ fontWeight: '700', color: theme.colors.texto,
      fontSize: p.grande ? theme.fontSize.xl : theme.fontSize.md }}>
      {formatearMoneda(p.valor)}
    </Text>
  );
}
```

- [ ] **Step 6: Verificar**

Run: `npm test -- ui`
Expected: PASS (2 suites)

Run: `npm run typecheck`
Expected: sin errores

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(ui): theme de tokens y componentes base (Button, TextField, Card, Badge, Money)"
```

---

### Task 2: MoneyInput con formateo en vivo

**Files:**
- Create: `src/components/ui/MoneyInput.tsx`
- Test: `src/components/ui/__tests__/MoneyInput.test.tsx`

**Interfaces:**
- Consumes: `formatearMoneda`, `parsearMonto` (Fase 1), `TextField`-style tokens
- Produces: `MoneyInput({ etiqueta, valor: number | null, onCambio: (v: number | null) => void, error? })`

- [ ] **Step 1: Test que falla**

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { MoneyInput } from '../MoneyInput';

it('parsea lo tecleado y muestra formateado', () => {
  const onCambio = jest.fn();
  const { getByTestId, rerender } = render(
    <MoneyInput etiqueta="Monto" valor={null} onCambio={onCambio} />);
  fireEvent.changeText(getByTestId('money-input'), '5000');
  expect(onCambio).toHaveBeenCalledWith(5000);
  rerender(<MoneyInput etiqueta="Monto" valor={5000} onCambio={onCambio} />);
  expect(getByTestId('money-input').props.value).toBe('$5.000');
  fireEvent.changeText(getByTestId('money-input'), '');
  expect(onCambio).toHaveBeenCalledWith(null);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npm test -- MoneyInput`
Expected: FAIL — módulo no existe

- [ ] **Step 3: Implementar**

```tsx
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatearMoneda, parsearMonto } from '../../utils/dinero';
import { theme } from '../../theme';

export function MoneyInput(p: {
  etiqueta: string; valor: number | null;
  onCambio: (v: number | null) => void; error?: string;
}) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{p.etiqueta}</Text>
      <TextInput
        testID="money-input"
        keyboardType="number-pad"
        value={p.valor === null ? '' : formatearMoneda(p.valor)}
        onChangeText={(t) => p.onCambio(parsearMonto(t))}
        style={[s.input, !!p.error && { borderColor: theme.colors.peligro }]}
      />
      {!!p.error && <Text style={s.error}>{p.error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  input: { borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius.sm,
    padding: theme.spacing(3), fontSize: theme.fontSize.lg, fontWeight: '700',
    backgroundColor: theme.colors.tarjeta },
  error: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, marginTop: theme.spacing(1) },
});
```

- [ ] **Step 4: Verificar + commit**

Run: `npm test -- MoneyInput` → PASS. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(ui): MoneyInput con formateo en vivo de pesos"
```

---

### Task 3: Reglas — crédito sin `estado` desde el cliente + colección `alertas`

**Files:**
- Modify: `firestore.rules` (bloque `creditos` update; nuevo bloque `alertas`)
- Test: `src/__tests__/rules.emulator.test.ts` (2 tests modificados + 2 nuevos)

**Interfaces:**
- Consumes: reglas endurecidas de Fase 1
- Produces: el cliente solo puede tocar `{totalAbonado, saldoPendiente}` (increments de abono) u `observacion`; `estado` pasa a ser exclusivo de CFs/trigger. `negocios/{id}/alertas` legible por admin, escribible solo por CF.

- [ ] **Step 1: Actualizar tests (fallarán contra las reglas actuales)**

En `src/__tests__/rules.emulator.test.ts`, dentro del test `'no se falsifica PAGADO'`:
- El caso legítimo cambia de `{ totalAbonado: 85000, saldoPendiente: 35000, estado: 'ACTIVO' }` a `{ totalAbonado: 85000, saldoPendiente: 35000 }` (sin `estado`).
- Agregar al mismo test: `await assertFails(updateDoc(doc(trab(), `${NEG}/creditos/c1`), { totalAbonado: 120000, saldoPendiente: 0, estado: 'PAGADO' }));` — el cliente no puede escribir `estado` ni siquiera con aritmética válida.

Tests nuevos al final del archivo:

```ts
it('alertas: solo el admin lee; nadie escribe desde el cliente', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), `${NEG}/alertas/a1`), { tipo: 'SOBREPAGO', movimientoId: 'm1',
      creditoId: 'c1', detalle: '', creadoEn: 1, resuelta: false }));
  await assertSucceeds(getDoc(doc(admin1(), `${NEG}/alertas/a1`)));
  await assertFails(getDoc(doc(trab(), `${NEG}/alertas/a1`)));
  await assertFails(setDoc(doc(admin1(), `${NEG}/alertas/a2`), { tipo: 'X' }));
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npm run test:emulator -- rules.emulator`
Expected: FAIL — el caso sin `estado` es rechazado por la ternaria actual, y `alertas` no tiene reglas (default deny para admin read)

- [ ] **Step 3: Editar `firestore.rules`**

Reemplazar la rama de abono del `allow update` de `creditos` por:

```
          || (
            request.resource.data.diff(resource.data).affectedKeys()
              .hasOnly(['totalAbonado', 'saldoPendiente'])
            && resource.data.estado == 'ACTIVO'
            && request.resource.data.totalAbonado > resource.data.totalAbonado
            && request.resource.data.totalAbonado <= resource.data.totalAPagar
            && request.resource.data.saldoPendiente
               == resource.data.totalAPagar - request.resource.data.totalAbonado
          )
```

(se elimina la ternaria `PAGADO ⟺ 0` y `estado` sale del `hasOnly`; el resto del bloque — rama `observacion`, `operaEscritura` — queda igual.)

Agregar dentro de `match /negocios/{negocioId}`:

```
      match /alertas/{alertaId} {
        allow read: if esSuperadmin() || adminVigente(negocioId);
        allow write: if false; // solo Cloud Functions
      }
```

- [ ] **Step 4: Verificar + commit**

Run: `npm run test:emulator -- rules.emulator` → PASS (16 previos ajustados + nuevos).
Run: `npm run test:emulator` → la suite completa; el test de Fase 1 `caja.emulator` AÚN pasa porque `abonarCredito` transaccional escribe `estado` — FALLARÁ aquí. Es esperado y se resuelve en la Task 4 (que reescribe el servicio). Para no dejar la rama roja entre tareas, en ESTA tarea marca ese test como `it.skip` con comentario `// se reescribe en Task 4 (servicios encolables)` y decláralo en el reporte.

```bash
git add -A
git commit -m "feat(rules): estado del crédito exclusivo del servidor y colección de alertas"
```

---

### Task 4: Servicios encolables (cobro/gasto/ingreso offline)

**Files:**
- Modify: `src/features/movimientos/movimientosService.ts` (agrega encolables y listados; elimina `registrarMovimientoCaja`), `src/features/creditos/creditosService.ts` (elimina `abonarCredito`; `crearCredito` y listados quedan igual)
- Test: `src/features/movimientos/__tests__/caja.emulator.test.ts` (reescrito a los encolables; quitar el `it.skip` de la Task 3)

**Interfaces:**
- Consumes: `DIRECCION`, `CAMPO_RESUMEN`, `CONTADOR_RESUMEN` (Fase 1); `hoyISO`
- Produces:
  - `interface MovimientoEncolado { movId: string; confirmado: Promise<void> }` — `confirmado` resuelve solo con ack del servidor; las pantallas lo IGNORAN (fire-and-forget), los tests lo esperan
  - `encolarMovimientoCaja(db, p: { negocioId; rutaId; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO'; monto: number; descripcion: string; uid: string; zonaHoraria: string }): MovimientoEncolado`
  - `encolarAbono(db, p: { negocioId; credito: Pick<Credito, 'id' | 'rutaId' | 'clienteId' | 'saldoPendiente' | 'estado'>; monto: number; uid: string; zonaHoraria: string }): MovimientoEncolado`
  - `listarMovimientosDia(db, negocioId, rutaId, fechaDia): Promise<Movimiento[]>` · `listarAbonosDeCredito(db, negocioId, creditoId): Promise<Movimiento[]>` (ambos convierten `fecha`/`creadoEn` Timestamp → epoch ms)
- **Nota:** el cliente ya NO escribe `creditos.estado` ni `saldoInicioDia`/`saldoFinDia` (los mantiene el trigger de la Task 5). `crearCredito` sigue transaccional (online).

- [ ] **Step 1: Reescribir el test — `caja.emulator.test.ts`**

Mismo seed de Fase 1 (negocio n1 con `trabajador: { registrarGastos: true }`, ruta r1, cliente cl1). Reemplazo completo de los 3 tests:

```ts
import { encolarAbono, encolarMovimientoCaja } from '../movimientosService';
import { crearCredito, listarCreditosPorRuta } from '../../creditos/creditosService';

it('INVARIANTE (encolable): inversión → crédito → abonos → gasto cuadran caja, resumen y crédito', async () => {
  await encolarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 500000, descripcion: 'capital' }).confirmado;
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  const [credito] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  await encolarAbono(db(), { ...base, credito, monto: 5000 }).confirmado;
  const [credito2] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  await encolarAbono(db(), { ...base, credito: credito2, monto: 7000 }).confirmado;
  await encolarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 10000, descripcion: 'gasolina' }).confirmado;

  expect((await getDoc(doc(db(), 'negocios/n1/rutas/r1'))).data()!.saldoActual).toBe(402000);
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen).toMatchObject({ invertido: 500000, prestado: 100000, cobrado: 12000,
    gastado: 10000, numAbonos: 2, numDesembolsos: 1 }); // saldoInicio/FinDia los pone el trigger (Task 5)
  const [final] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(final).toMatchObject({ totalAbonado: 12000, saldoPendiente: 108000 });
});

it('validaciones al capturar: sobrepago, crédito no activo y montos inválidos', async () => {
  await encolarMovimientoCaja(db(), { ...base, tipo: 'INVERSION', monto: 50000, descripcion: 'capital' }).confirmado;
  const creditoId = await crearCredito(db(), { ...base, clienteId: 'cl1', nombreCliente: 'Ana D',
    datos: { montoPrestado: 10000, interesPct: 10, numCuotas: 11, tipoCobro: 'DIARIO', fechaInicio: HOY, observacion: '' } });
  const [c] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(() => encolarAbono(db(), { ...base, credito: c, monto: 20000 })).toThrow(/saldo/i);
  expect(() => encolarAbono(db(), { ...base, credito: { ...c, estado: 'PAGADO' }, monto: 100 })).toThrow(/activo/i);
  expect(() => encolarMovimientoCaja(db(), { ...base, tipo: 'GASTO', monto: 0, descripcion: 'x' })).toThrow(/entero positivo/i);
  // pago exacto: el cliente deja saldo 0; PAGADO lo marca el trigger (Task 5)
  await encolarAbono(db(), { ...base, credito: c, monto: 11000 }).confirmado;
  const [pagado] = await listarCreditosPorRuta(db(), 'n1', 'r1', 'ACTIVO');
  expect(pagado).toMatchObject({ totalAbonado: 11000, saldoPendiente: 0, estado: 'ACTIVO' });
});

it('CRÍTICO: un trabajador registra el primer movimiento del día y abona (no-admin end-to-end)', async () => {
  // (mismo arreglo interno que en Fase 1, cambiando las llamadas a encolar*)
  // seed propio: ruta con saldo 50000 y crédito c1 ACTIVO saldo 40000 vía withSecurityRulesDisabled
  const trabDb = env.authenticatedContext('t1', { rol: 'trabajador', negocioId: 'n1' }).firestore() as never;
  await encolarMovimientoCaja(trabDb, { negocioId: 'n1', rutaId: 'r1', tipo: 'GASTO', monto: 1000,
    descripcion: 'gasolina', uid: 't1', zonaHoraria: 'America/Bogota' }).confirmado;
  await encolarAbono(trabDb, { negocioId: 'n1',
    credito: { id: 'c1', rutaId: 'r1', clienteId: 'cl1', saldoPendiente: 40000, estado: 'ACTIVO' },
    monto: 5000, uid: 't1', zonaHoraria: 'America/Bogota' }).confirmado;
  const resumen = (await getDoc(doc(db(), `negocios/n1/resumenesDiarios/r1_${HOY}`))).data()!;
  expect(resumen.gastado).toBe(1000);
  expect(resumen.cobrado).toBe(5000);
});
```

(Reproducir el seed interno del test CRÍTICO tal como quedó en Fase 1 — está en el archivo actual — solo cambiando las llamadas.)

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:emulator -- caja.emulator`
Expected: FAIL — `encolarMovimientoCaja`/`encolarAbono` no existen

- [ ] **Step 3: Implementar en `movimientosService.ts`** (se agrega; `escribirMovimientoEnTx` se conserva para `crearCredito`; `registrarMovimientoCaja` se ELIMINA)

```ts
import {
  collection, doc, getDocs, increment, orderBy, query, serverTimestamp, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
// ...imports existentes de la parte transaccional se conservan

export interface MovimientoEncolado { movId: string; confirmado: Promise<void>; }

function baseMovimiento(p: {
  rutaId: string; tipo: TipoMovimiento; monto: number; fechaDia: string; descripcion: string;
  uid: string; creditoId?: string | null; clienteId?: string | null;
}) {
  return {
    tipo: p.tipo, rutaId: p.rutaId, monto: p.monto, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: p.fechaDia, descripcion: p.descripcion,
    creditoId: p.creditoId ?? null, clienteId: p.clienteId ?? null, creditoNuevoId: null,
    registradoPor: p.uid, estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null,
    creadoEn: serverTimestamp(), capturadoEn: Date.now(),
  };
}

function encolar(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: TipoMovimiento; monto: number; fechaDia: string;
  descripcion: string; uid: string; creditoId?: string | null; clienteId?: string | null;
  extras?: (batch: ReturnType<typeof writeBatch>) => void;
}): MovimientoEncolado {
  const movRef = doc(collection(db, 'negocios', p.negocioId, 'movimientos'));
  const rutaRef = doc(db, 'negocios', p.negocioId, 'rutas', p.rutaId);
  const resumenRef = doc(db, 'negocios', p.negocioId, 'resumenesDiarios', `${p.rutaId}_${p.fechaDia}`);
  const batch = writeBatch(db);
  batch.set(movRef, baseMovimiento(p));
  batch.update(rutaRef, { saldoActual: increment(DIRECCION[p.tipo] * p.monto) });
  batch.set(resumenRef, {
    rutaId: p.rutaId, fechaDia: p.fechaDia,
    [CAMPO_RESUMEN[p.tipo]!]: increment(p.monto),
    [CONTADOR_RESUMEN[p.tipo]!]: increment(1),
  }, { merge: true });
  p.extras?.(batch);
  return { movId: movRef.id, confirmado: batch.commit() };
}

export function encolarMovimientoCaja(db: Firestore, p: {
  negocioId: string; rutaId: string; tipo: 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
  monto: number; descripcion: string; uid: string; zonaHoraria: string;
}): MovimientoEncolado {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (!p.descripcion.trim()) throw new Error('La descripción es obligatoria');
  return encolar(db, { ...p, descripcion: p.descripcion.trim(), fechaDia: hoyISO(p.zonaHoraria) });
}

export function encolarAbono(db: Firestore, p: {
  negocioId: string;
  credito: Pick<Credito, 'id' | 'rutaId' | 'clienteId' | 'saldoPendiente' | 'estado'>;
  monto: number; uid: string; zonaHoraria: string;
}): MovimientoEncolado {
  if (!Number.isInteger(p.monto) || p.monto <= 0) throw new Error('El monto debe ser un entero positivo');
  if (p.credito.estado !== 'ACTIVO') throw new Error('El crédito no está activo');
  if (p.monto > p.credito.saldoPendiente) throw new Error('El abono supera el saldo pendiente');
  const creditoRef = doc(db, 'negocios', p.negocioId, 'creditos', p.credito.id);
  return encolar(db, {
    negocioId: p.negocioId, rutaId: p.credito.rutaId, tipo: 'ABONO', monto: p.monto,
    fechaDia: hoyISO(p.zonaHoraria), descripcion: 'Abono de cuota', uid: p.uid,
    creditoId: p.credito.id, clienteId: p.credito.clienteId,
    extras: (batch) => batch.update(creditoRef, {
      totalAbonado: increment(p.monto), saldoPendiente: increment(-p.monto),
    }),
  });
}

function aMillis(v: unknown): number {
  return typeof v === 'number' ? v : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0);
}

function aMovimiento(id: string, data: Record<string, unknown>): Movimiento {
  return { id, ...data, fecha: aMillis(data.fecha), creadoEn: aMillis(data.creadoEn) } as Movimiento;
}

export async function listarMovimientosDia(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
): Promise<Movimiento[]> {
  const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
    where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia), orderBy('fecha', 'desc'));
  return (await getDocs(q)).docs.map((d) => aMovimiento(d.id, d.data()));
}

export async function listarAbonosDeCredito(
  db: Firestore, negocioId: string, creditoId: string,
): Promise<Movimiento[]> {
  const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
    where('creditoId', '==', creditoId), orderBy('fecha', 'desc'));
  return (await getDocs(q)).docs.map((d) => aMovimiento(d.id, d.data()));
}
```

En `creditosService.ts`: eliminar `abonarCredito` completo (las pantallas usarán `encolarAbono`). `crearCredito` y los listados quedan idénticos.

- [ ] **Step 4: Verificar + commit**

Run: `npm run test:emulator -- caja.emulator` → PASS (3 tests).
Run: `npm run test:emulator` → PASS completo (el skip de Task 3 quitado). `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(offline): abonos, gastos e ingresos encolables con increments y batch"
```

---

### Task 5: Trigger `onMovimientoCreado` (derivados del servidor)

**Files:**
- Create: `functions/src/handlers/derivados.ts`, `functions/src/__tests__/triggers.emulator.test.ts`
- Modify: `functions/src/index.ts` (export del trigger), `package.json` raíz (script `test:triggers`)

**Interfaces:**
- Consumes: colecciones de Fase 1; movimientos creados por app o CFs
- Produces: `procesarMovimientoImpl(db, negocioId: string, mov: { id: string; tipo: string; rutaId: string; monto: number; afectaCaja: boolean; estado: string; fechaDia: string; creditoId: string | null; clienteId: string | null }): Promise<void>` y el trigger `onMovimientoCreado` exportado. Alertas en `negocios/{id}/alertas`: `{ tipo: 'SOBREPAGO' | 'CREDITO_INEXISTENTE'; movimientoId; creditoId; detalle; creadoEn; resuelta: false }`.

- [ ] **Step 1: Script en `package.json` raíz**

```json
"test:triggers": "npm --prefix functions run build && firebase emulators:exec --only firestore,auth,functions --project demo-hugocobro \"npm --prefix functions test -- --runInBand --testPathPattern=triggers\""
```

- [ ] **Step 2: Test que falla — `functions/src/__tests__/triggers.emulator.test.ts`**

```ts
import * as admin from 'firebase-admin';

const app = admin.apps.length ? admin.app() : admin.initializeApp({ projectId: 'demo-hugocobro' });
const db = app.firestore();
const NEG = 'negocios/ntr';

async function esperar(cond: () => Promise<boolean>, ms = 8000): Promise<void> {
  const inicio = Date.now();
  while (Date.now() - inicio < ms) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('timeout esperando al trigger');
}

function movimiento(extra: Record<string, unknown>) {
  return {
    tipo: 'ABONO', rutaId: 'r1', monto: 5000, afectaCaja: true,
    fecha: admin.firestore.Timestamp.now(), fechaDia: '2026-07-27', descripcion: '',
    creditoId: 'c1', clienteId: 'cl1', creditoNuevoId: null, registradoPor: 't1',
    estado: 'VIGENTE', anulaMovimientoId: null, motivoAnulacion: null,
    creadoEn: admin.firestore.Timestamp.now(), capturadoEn: Date.now(), ...extra,
  };
}

beforeEach(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-hugocobro/databases/(default)/documents',
    { method: 'DELETE' });
  await db.doc(NEG).set({ nombre: 'T', activo: true,
    activoHasta: admin.firestore.Timestamp.fromMillis(Date.now() + 30 * 86400000),
    zonaHoraria: 'America/Bogota', permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
  await db.doc(`${NEG}/rutas/r1`).set({ nombre: 'R1', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 105000, creadoEn: 1, creadoPor: 'a' });
  await db.doc(`${NEG}/clientes/cl1`).set({ rutaId: 'r1', nombre: 'Ana', apellido: 'D', documento: '1',
    direccionCasa: '', direccionNegocio: '', telefono: '', telefono2: null, observacion: '',
    activo: true, creditosActivos: 1, creadoEn: 1, creadoPor: 'a' });
  await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-27`).set({ rutaId: 'r1', fechaDia: '2026-07-27',
    cobrado: 5000, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
    numAbonos: 1, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0 });
});

it('ABONO final: marca PAGADO, descuenta creditosActivos y fija saldos del día', async () => {
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '',
    estado: 'ACTIVO', totalAbonado: 120000, saldoPendiente: 0, refinanciaDeId: null,
    saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'a' });
  await db.collection(`${NEG}/movimientos`).add(movimiento({}));
  await esperar(async () => (await db.doc(`${NEG}/creditos/c1`).get()).data()!.estado === 'PAGADO');
  expect((await db.doc(`${NEG}/clientes/cl1`).get()).data()!.creditosActivos).toBe(0);
  const resumen = (await db.doc(`${NEG}/resumenesDiarios/r1_2026-07-27`).get()).data()!;
  expect(resumen.saldoFinDia).toBe(105000);      // saldoActual de la ruta
  expect(resumen.saldoInicioDia).toBe(100000);   // 105000 − neto del día (cobrado 5000)
});

it('sobrepago detectado: crea alerta y no revienta', async () => {
  await db.doc(`${NEG}/creditos/c1`).set({ rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana D',
    montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
    tipoCobro: 'DIARIO', fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '',
    estado: 'ACTIVO', totalAbonado: 121000, saldoPendiente: -1000, refinanciaDeId: null,
    saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'a' });
  await db.collection(`${NEG}/movimientos`).add(movimiento({}));
  await esperar(async () => !(await db.collection(`${NEG}/alertas`).where('tipo', '==', 'SOBREPAGO').get()).empty);
  const alerta = (await db.collection(`${NEG}/alertas`).get()).docs[0].data();
  expect(alerta).toMatchObject({ tipo: 'SOBREPAGO', creditoId: 'c1', resuelta: false });
});

it('ignora movimientos con afectaCaja false', async () => {
  await db.collection(`${NEG}/movimientos`).add(movimiento({ tipo: 'REFINANCIACION', afectaCaja: false }));
  await new Promise((r) => setTimeout(r, 1500));
  expect((await db.collection(`${NEG}/alertas`).get()).empty).toBe(true);
});
```

- [ ] **Step 3: Verificar que falla**

Run: `npm run test:triggers`
Expected: FAIL — el trigger no existe (timeouts)

- [ ] **Step 4: Implementar `functions/src/handlers/derivados.ts`**

```ts
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export interface MovimientoTrigger {
  id: string; tipo: string; rutaId: string; monto: number; afectaCaja: boolean;
  estado: string; fechaDia: string; creditoId: string | null; clienteId: string | null;
}

export async function procesarMovimientoImpl(
  db: Firestore, negocioId: string, mov: MovimientoTrigger,
): Promise<void> {
  if (!mov.afectaCaja || mov.estado !== 'VIGENTE') return;
  const base = `negocios/${negocioId}`;

  if (mov.tipo === 'ABONO' && mov.creditoId) {
    const creditoRef = db.doc(`${base}/creditos/${mov.creditoId}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(creditoRef);
      if (!snap.exists) {
        tx.set(db.collection(`${base}/alertas`).doc(), {
          tipo: 'CREDITO_INEXISTENTE', movimientoId: mov.id, creditoId: mov.creditoId,
          detalle: 'Abono a un crédito que no existe', creadoEn: Date.now(), resuelta: false,
        });
        return;
      }
      const c = snap.data()!;
      if (c.saldoPendiente < 0) {
        tx.set(db.collection(`${base}/alertas`).doc(), {
          tipo: 'SOBREPAGO', movimientoId: mov.id, creditoId: mov.creditoId,
          detalle: `saldoPendiente quedó en ${c.saldoPendiente}`, creadoEn: Date.now(), resuelta: false,
        });
        return;
      }
      if (c.estado === 'ACTIVO' && c.saldoPendiente === 0) {
        tx.update(creditoRef, { estado: 'PAGADO' });
        if (mov.clienteId) {
          tx.update(db.doc(`${base}/clientes/${mov.clienteId}`),
            { creditosActivos: FieldValue.increment(-1) });
        }
      }
    });
  }

  // saldos del día (idempotente: recalcula desde el estado actual)
  const rutaRef = db.doc(`${base}/rutas/${mov.rutaId}`);
  const resumenRef = db.doc(`${base}/resumenesDiarios/${mov.rutaId}_${mov.fechaDia}`);
  await db.runTransaction(async (tx) => {
    const [ruta, resumen] = await Promise.all([tx.get(rutaRef), tx.get(resumenRef)]);
    if (!ruta.exists || !resumen.exists) return;
    const r = resumen.data()!;
    const neto = (r.cobrado ?? 0) + (r.ingresado ?? 0) + (r.invertido ?? 0)
      - (r.gastado ?? 0) - (r.retirado ?? 0) - (r.prestado ?? 0);
    const saldoFinDia: number = ruta.data()!.saldoActual;
    tx.update(resumenRef, { saldoFinDia, saldoInicioDia: saldoFinDia - neto });
  });
}
```

- [ ] **Step 5: Exportar el trigger en `functions/src/index.ts`**

```ts
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { procesarMovimientoImpl, type MovimientoTrigger } from './handlers/derivados';

export const onMovimientoCreado = onDocumentCreated(
  'negocios/{negocioId}/movimientos/{movId}',
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const mov = { id: snap.id, ...snap.data() } as MovimientoTrigger;
    await procesarMovimientoImpl(db, event.params.negocioId, mov);
  },
);
```

- [ ] **Step 6: Verificar + commit**

Run: `npm --prefix functions run build` → limpio.
Run: `npm run test:triggers` → PASS (3 tests).
Run: `npm run test:functions:emulator` → los 16 previos siguen PASS (el trigger no corre sin el emulador de functions y sus tests están fuera del patrón `triggers`).

```bash
git add -A
git commit -m "feat(functions): trigger onMovimientoCreado — PAGADO, saldos del día y alertas"
```

---

### Task 6: pendientesStore + conectividad + verificación de entrega

**Files:**
- Create: `src/stores/pendientesStore.ts`, `src/features/conexion/useConectividad.ts`, `src/features/conexion/useSincronizacion.ts`, `src/components/BannerConexion.tsx`
- Modify: `jest.setup.ts` (mock de netinfo)
- Test: `src/stores/__tests__/pendientesStore.test.ts`

**Interfaces:**
- Produces:
  - `interface Pendiente { movId: string; tipo: 'ABONO' | 'GASTO' | 'INGRESO'; monto: number; etiqueta: string; negocioId: string; rutaId: string; creditoId: string | null; capturadoEn: number; estado: 'PENDIENTE' | 'FALLIDO' }`
  - `usePendientesStore: { pendientes: Pendiente[]; agregar(p: Omit<Pendiente, 'estado'>): void; retirar(movId): void; marcarFallido(movId): void; montoPendienteDeCredito(creditoId: string): number }`
  - `useConectividad(): boolean` · `useSincronizacion(): void` (montado una vez en el layout de tabs) · `<BannerConexion />`

- [ ] **Step 1: Mock de netinfo en `jest.setup.ts`** (agregar al final)

```ts
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
}));
```

- [ ] **Step 2: Test que falla — `src/stores/__tests__/pendientesStore.test.ts`**

```ts
import { usePendientesStore } from '../pendientesStore';

const p = (movId: string, monto = 5000, creditoId: string | null = 'c1') => ({
  movId, tipo: 'ABONO' as const, monto, etiqueta: 'Abono Ana', negocioId: 'n1',
  rutaId: 'r1', creditoId, capturadoEn: 1,
});

beforeEach(() => usePendientesStore.setState({ pendientes: [] }));

it('agrega, retira y marca fallidos', () => {
  const s = usePendientesStore.getState();
  s.agregar(p('m1'));
  s.agregar(p('m2', 3000));
  expect(usePendientesStore.getState().pendientes).toHaveLength(2);
  usePendientesStore.getState().marcarFallido('m2');
  expect(usePendientesStore.getState().pendientes.find((x) => x.movId === 'm2')!.estado).toBe('FALLIDO');
  usePendientesStore.getState().retirar('m1');
  expect(usePendientesStore.getState().pendientes).toHaveLength(1);
});

it('suma lo pendiente por crédito (para topar el próximo abono)', () => {
  const s = usePendientesStore.getState();
  s.agregar(p('m1', 5000));
  s.agregar(p('m2', 3000));
  s.agregar(p('m3', 999, null));
  expect(usePendientesStore.getState().montoPendienteDeCredito('c1')).toBe(8000);
});
```

- [ ] **Step 2b: Test que falla — `src/features/conexion/__tests__/useSincronizacion.test.tsx`** (verificación de entrega con mocks)

```tsx
import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: jest.fn(() => Promise.resolve()),
  getDocFromServer: jest.fn((ref: { id: string }) =>
    Promise.resolve({ exists: () => ref.id !== 'm-perdido' })),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));

const p = (movId: string) => ({ movId, tipo: 'ABONO' as const, monto: 5000, etiqueta: 'Abono',
  negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1 });

it('confirma los entregados y marca FALLIDO lo que el servidor no tiene', async () => {
  usePendientesStore.setState({ pendientes: [] });
  usePendientesStore.getState().agregar(p('m-ok'));
  usePendientesStore.getState().agregar(p('m-perdido'));
  renderHook(() => useSincronizacion());
  await waitFor(() => {
    const restantes = usePendientesStore.getState().pendientes;
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ movId: 'm-perdido', estado: 'FALLIDO' });
  });
});
```

- [ ] **Step 3: Verificar que fallan** — Run: `npm test -- "pendientes|useSincronizacion"` → FAIL (módulos no existen)

- [ ] **Step 4: Implementar `src/stores/pendientesStore.ts`**

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Pendiente {
  movId: string; tipo: 'ABONO' | 'GASTO' | 'INGRESO'; monto: number; etiqueta: string;
  negocioId: string; rutaId: string; creditoId: string | null; capturadoEn: number;
  estado: 'PENDIENTE' | 'FALLIDO';
}

interface PendientesState {
  pendientes: Pendiente[];
  agregar: (p: Omit<Pendiente, 'estado'>) => void;
  retirar: (movId: string) => void;
  marcarFallido: (movId: string) => void;
  montoPendienteDeCredito: (creditoId: string) => number;
}

export const usePendientesStore = create<PendientesState>()(
  persist(
    (set, get) => ({
      pendientes: [],
      agregar: (p) => set({ pendientes: [...get().pendientes, { ...p, estado: 'PENDIENTE' }] }),
      retirar: (movId) => set({ pendientes: get().pendientes.filter((x) => x.movId !== movId) }),
      marcarFallido: (movId) => set({
        pendientes: get().pendientes.map((x) => (x.movId === movId ? { ...x, estado: 'FALLIDO' as const } : x)),
      }),
      montoPendienteDeCredito: (creditoId) => get().pendientes
        .filter((x) => x.creditoId === creditoId && x.estado === 'PENDIENTE')
        .reduce((s, x) => s + x.monto, 0),
    }),
    { name: 'hugocobro-pendientes', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
```

- [ ] **Step 5: Implementar hooks y banner**

`src/features/conexion/useConectividad.ts`:

```ts
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export function useConectividad(): boolean {
  const [conectado, setConectado] = useState(true);
  useEffect(() => NetInfo.addEventListener((estado) => {
    setConectado(!!estado.isConnected && estado.isInternetReachable !== false);
  }), []);
  return conectado;
}
```

`src/features/conexion/useSincronizacion.ts`:

```ts
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect, useRef } from 'react';
import { db } from '../../lib/firebase';
import { usePendientesStore } from '../../stores/pendientesStore';
import { useConectividad } from './useConectividad';

export function useSincronizacion(): void {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const verificando = useRef(false);

  useEffect(() => {
    if (!conectado || verificando.current) return;
    const porVerificar = pendientes.filter((p) => p.estado === 'PENDIENTE');
    if (!porVerificar.length) return;
    verificando.current = true;
    (async () => {
      try {
        await waitForPendingWrites(db); // la cola del SDK ya drenó
        for (const p of porVerificar) {
          const snap = await getDocFromServer(doc(db, 'negocios', p.negocioId, 'movimientos', p.movId));
          if (snap.exists()) usePendientesStore.getState().retirar(p.movId);
          else usePendientesStore.getState().marcarFallido(p.movId); // rechazado por reglas
        }
      } finally {
        verificando.current = false;
      }
    })();
  }, [conectado, pendientes]);
}
```

`src/components/BannerConexion.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { useConectividad } from '../features/conexion/useConectividad';
import { usePendientesStore } from '../stores/pendientesStore';
import { theme } from '../theme';

export function BannerConexion() {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE').length;
  const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO').length;
  if (fallidos > 0) return (
    <View style={[s.banner, { backgroundColor: theme.colors.peligro }]}>
      <Text style={s.texto}>⚠️ {fallidos} movimiento(s) NO sincronizados — revisar en Caja</Text>
    </View>
  );
  if (!conectado) return (
    <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
      <Text style={s.texto}>📴 Sin conexión{enCola ? ` — ${enCola} por sincronizar` : ''}</Text>
    </View>
  );
  return null;
}

const s = StyleSheet.create({
  banner: { padding: theme.spacing(2), alignItems: 'center' },
  texto: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: '600' },
});
```

- [ ] **Step 6: Verificar + commit**

Run: `npm test -- "pendientes|useSincronizacion"` → PASS (3). `npm test` → todo lo unitario verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(offline): registro local de pendientes, conectividad y verificación de entrega"
```

---

### Task 7: Guard de sesión, login y pantalla de suspendido

**Files:**
- Create: `app/_layout.tsx` (reemplaza el del template si existe), `app/(auth)/login.tsx`, `app/suspendido.tsx`, `app/(tabs)/_layout.tsx` (STUB provisional con solo `index`), `app/(tabs)/index.tsx` (stub «Hola {nombre}»)
- Delete: `App.tsx`, `index.ts` del template si aún existen (con `"main": "expo-router/entry"` sobran)
- Test: `app/(auth)/__tests__/login.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `useSessionStore`, `login`/`logout` (Fase 1); `Button`, `TextField` (Task 1)
- Produces: flujo de arranque completo: sin sesión → login; suspendido → `/suspendido` con el mensaje del spec; con sesión → `/(tabs)`. La Task 8 reemplaza el stub de tabs.

- [ ] **Step 1: Test que falla — `app/(auth)/__tests__/login.test.tsx`**

```tsx
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Login from '../login';

jest.mock('../../../src/features/auth/authService', () => ({
  login: jest.fn(() => Promise.reject({ code: 'auth/invalid-credential' })),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

it('muestra error en español con credenciales inválidas', async () => {
  const { getByTestId, getByText } = render(<Login />);
  fireEvent.changeText(getByTestId('email'), 'x@y.com');
  fireEvent.changeText(getByTestId('clave'), 'malaclave');
  fireEvent.press(getByText('Entrar'));
  await waitFor(() => expect(getByText('Correo o contraseña incorrectos')).toBeTruthy());
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- login` → FAIL

- [ ] **Step 3: Implementar `app/(auth)/login.tsx`**

```tsx
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { TextField } from '../../src/components/ui/TextField';
import { login } from '../../src/features/auth/authService';
import { theme } from '../../src/theme';

const MENSAJES: Record<string, string> = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos',
  'auth/invalid-email': 'Correo inválido',
  'auth/user-disabled': 'Usuario deshabilitado — contacta al administrador',
  'auth/too-many-requests': 'Demasiados intentos, espera un momento',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar() {
    setError(''); setCargando(true);
    try {
      await login(email, clave); // el guard del layout redirige al detectar sesión
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? '';
      setError(MENSAJES[codigo] ?? 'No se pudo iniciar sesión');
    } finally {
      setCargando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.caja} behavior="padding">
      <Text style={s.titulo}>HugoCobro</Text>
      <TextField etiqueta="Correo" testID="email" autoCapitalize="none"
        keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextField etiqueta="Contraseña" testID="clave" secureTextEntry
        value={clave} onChangeText={setClave} />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo="Entrar" onPress={entrar} cargando={cargando}
        deshabilitado={!email.trim() || !clave} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, justifyContent: 'center', padding: theme.spacing(6), backgroundColor: theme.colors.fondo },
  titulo: { fontSize: theme.fontSize.xl, fontWeight: '800', textAlign: 'center',
    marginBottom: theme.spacing(8), color: theme.colors.primario },
  error: { color: theme.colors.peligro, marginBottom: theme.spacing(3), textAlign: 'center' },
});
```

- [ ] **Step 4: Implementar `app/_layout.tsx`, `app/suspendido.tsx` y el stub de tabs**

`app/_layout.tsx`:

```tsx
import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/features/auth/useAuth';
import { useSessionStore } from '../src/stores/sessionStore';

export default function RootLayout() {
  useAuth();
  const usuario = useSessionStore((s) => s.usuario);
  const suspendido = useSessionStore((s) => s.suspendido);
  const cargando = useSessionStore((s) => s.cargando);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (cargando) return;
    const enAuth = segments[0] === '(auth)';
    if (!usuario && !enAuth) router.replace('/(auth)/login');
    else if (usuario && suspendido && segments[0] !== 'suspendido') router.replace('/suspendido');
    else if (usuario && !suspendido && (enAuth || segments[0] === 'suspendido')) router.replace('/(tabs)');
  }, [usuario, suspendido, cargando, segments, router]);

  if (cargando) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" /></View>;
  return <Slot />;
}
```

`app/suspendido.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../src/components/ui/Button';
import { logout } from '../src/features/auth/authService';
import { theme } from '../src/theme';

export default function Suspendido() {
  return (
    <View style={s.caja}>
      <Text style={s.icono}>⏸️</Text>
      <Text style={s.texto}>Su servicio está suspendido.{'\n'}Comuníquese con los administradores de la plataforma.</Text>
      <Button titulo="Cerrar sesión" variante="secundario" onPress={() => { void logout(); }} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, justifyContent: 'center', padding: theme.spacing(8), gap: theme.spacing(4), backgroundColor: theme.colors.fondo },
  icono: { fontSize: 48, textAlign: 'center' },
  texto: { fontSize: theme.fontSize.lg, textAlign: 'center', color: theme.colors.texto },
});
```

`app/(tabs)/_layout.tsx` (stub — la Task 8 lo reemplaza):

```tsx
import { Tabs } from 'expo-router';

export default function TabsLayout() {
  return <Tabs screenOptions={{ headerShown: false }}><Tabs.Screen name="index" options={{ title: 'Inicio' }} /></Tabs>;
}
```

`app/(tabs)/index.tsx` (stub):

```tsx
import { Text, View } from 'react-native';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function Inicio() {
  const usuario = useSessionStore((s) => s.usuario);
  return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text>Hola {usuario?.nombre}</Text></View>;
}
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- login` → PASS. `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(auth): login, guard de sesión por estado y pantalla de suspendido"
```

---

### Task 8: Tabs por rol, hooks de datos y perfil

**Files:**
- Create: `src/stores/rutaStore.ts`, `src/features/rutas/useRutas.ts`, `src/features/creditos/useCreditosRuta.ts`, `src/features/creditos/useCredito.ts`, `src/features/clientes/useClientesRuta.ts`, `src/features/movimientos/useMovimientosDia.ts`, `src/features/movimientos/useResumenDia.ts`, `app/(tabs)/perfil.tsx`, y PLACEHOLDERS `app/(tabs)/caja.tsx`, `app/(tabs)/resumen.tsx`, `app/(tabs)/rutas.tsx`, `app/(tabs)/cuadre.tsx` (pantalla «En construcción» — las Tasks 9-12 las reemplazan)
- Modify: `app/(tabs)/_layout.tsx` (tabs reales por rol + `useSincronizacion()`)
- Test: `src/stores/__tests__/rutaStore.test.ts`

**Interfaces:**
- Consumes: services de Fase 1/Task 4, `useSessionStore`, `useSincronizacion`
- Produces:
  - `useRutaStore: { ruta: Ruta | null; seleccionar(r: Ruta | null): void }`
  - Hooks (todos leen `negocioId` de la sesión y usan `onSnapshot`; devuelven `{ ..., cargando: boolean }`): `useRutas(): { rutas: Ruta[] }` (admin/superadmin todas, supervisor/trabajador con `or()`), `useCreditosRuta(rutaId: string | null, estado?: EstadoCredito): { creditos: Credito[] }`, `useCredito(creditoId: string | null): { credito: Credito | null }`, `useClientesRuta(rutaId: string | null, filtro: 'todos' | 'activos' | 'conCredito'): { clientes: Cliente[] }`, `useMovimientosDia(rutaId: string | null, fechaDia: string): { movimientos: Movimiento[] }` (convierte fecha con el mismo criterio de `listarMovimientosDia`), `useResumenDia(rutaId: string | null, fechaDia: string): { resumen: ResumenDiario }` (defaults `RESUMEN_CERO` + `saldoInicioDia: 0, saldoFinDia: 0` si el doc no existe o está parcial)
  - Tabs por rol: trabajador ve Cobros/Caja/Resumen/Perfil; supervisor y admin ven además Rutas y Cuadre (ocultos para trabajador vía `href: null`). El trabajador auto-selecciona su ruta.
- **Nota de cobertura:** los hooks NO llevan test de emulador (el `db` global no porta custom claims en tests); su lógica de query replica los services ya testeados y las pantallas los cubren con mocks. Documentarlo en el reporte.

- [ ] **Step 1: Test que falla — `src/stores/__tests__/rutaStore.test.ts`**

```ts
import { useRutaStore } from '../rutaStore';

it('selecciona y limpia la ruta activa', () => {
  const ruta = { id: 'r1', nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'a' };
  useRutaStore.getState().seleccionar(ruta);
  expect(useRutaStore.getState().ruta?.id).toBe('r1');
  useRutaStore.getState().seleccionar(null);
  expect(useRutaStore.getState().ruta).toBeNull();
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- rutaStore` → FAIL

- [ ] **Step 3: Implementar store y hooks**

`src/stores/rutaStore.ts`:

```ts
import { create } from 'zustand';
import type { Ruta } from '../types/models';

interface RutaState { ruta: Ruta | null; seleccionar: (r: Ruta | null) => void; }
export const useRutaStore = create<RutaState>((set) => ({
  ruta: null,
  seleccionar: (ruta) => set({ ruta }),
}));
```

`src/features/rutas/useRutas.ts`:

```ts
import { collection, onSnapshot, or, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Ruta } from '../../types/models';

export function useRutas(): { rutas: Ruta[]; cargando: boolean } {
  const usuario = useSessionStore((s) => s.usuario);
  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!usuario?.negocioId) { setRutas([]); setCargando(false); return; }
    const base = collection(db, 'negocios', usuario.negocioId, 'rutas');
    const q = usuario.rol === 'admin' || usuario.rol === 'superadmin'
      ? query(base, orderBy('nombre'))
      : query(base, or(where('trabajadorId', '==', usuario.uid), where('supervisorId', '==', usuario.uid)));
    return onSnapshot(q, (snap) => {
      setRutas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ruta));
      setCargando(false);
    });
  }, [usuario?.negocioId, usuario?.uid, usuario?.rol]);
  return { rutas, cargando };
}
```

`src/features/creditos/useCreditosRuta.ts`:

```ts
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Credito, EstadoCredito } from '../../types/models';

export function useCreditosRuta(rutaId: string | null, estado: EstadoCredito = 'ACTIVO') {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [creditos, setCreditos] = useState<Credito[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setCreditos([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'creditos'),
      where('rutaId', '==', rutaId), where('estado', '==', estado), orderBy('creadoEn', 'desc'));
    return onSnapshot(q, (snap) => {
      setCreditos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Credito));
      setCargando(false);
    });
  }, [negocioId, rutaId, estado]);
  return { creditos, cargando };
}
```

`src/features/creditos/useCredito.ts`:

```ts
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Credito } from '../../types/models';

export function useCredito(creditoId: string | null) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [credito, setCredito] = useState<Credito | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !creditoId) { setCredito(null); setCargando(false); return; }
    return onSnapshot(doc(db, 'negocios', negocioId, 'creditos', creditoId), (snap) => {
      setCredito(snap.exists() ? ({ id: snap.id, ...snap.data() } as Credito) : null);
      setCargando(false);
    });
  }, [negocioId, creditoId]);
  return { credito, cargando };
}
```

`src/features/clientes/useClientesRuta.ts`:

```ts
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Cliente } from '../../types/models';

export function useClientesRuta(rutaId: string | null, filtro: 'todos' | 'activos' | 'conCredito') {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setClientes([]); setCargando(false); return; }
    const base = collection(db, 'negocios', negocioId, 'clientes');
    const q = filtro === 'activos'
      ? query(base, where('rutaId', '==', rutaId), where('activo', '==', true), orderBy('nombre'))
      : filtro === 'conCredito'
        ? query(base, where('rutaId', '==', rutaId), where('creditosActivos', '>', 0))
        : query(base, where('rutaId', '==', rutaId), orderBy('nombre'));
    return onSnapshot(q, (snap) => {
      setClientes(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Cliente));
      setCargando(false);
    });
  }, [negocioId, rutaId, filtro]);
  return { clientes, cargando };
}
```

`src/features/movimientos/useMovimientosDia.ts`:

```ts
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Movimiento } from '../../types/models';

function aMillis(v: unknown): number {
  return typeof v === 'number' ? v : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0);
}

export function useMovimientosDia(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setMovimientos([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
      where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia), orderBy('fecha', 'desc'));
    return onSnapshot(q, (snap) => {
      setMovimientos(snap.docs.map((d) => ({
        id: d.id, ...d.data(), fecha: aMillis(d.data().fecha), creadoEn: aMillis(d.data().creadoEn),
      }) as Movimiento));
      setCargando(false);
    });
  }, [negocioId, rutaId, fechaDia]);
  return { movimientos, cargando };
}
```

`src/features/movimientos/useResumenDia.ts`:

```ts
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { ResumenDiario } from '../../types/models';
import { RESUMEN_CERO } from './direccion';

const VACIO = (rutaId: string, fechaDia: string): ResumenDiario => ({
  rutaId, fechaDia, ...RESUMEN_CERO, saldoInicioDia: 0, saldoFinDia: 0,
});

export function useResumenDia(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [resumen, setResumen] = useState<ResumenDiario>(VACIO(rutaId ?? '', fechaDia));
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setResumen(VACIO(rutaId ?? '', fechaDia)); setCargando(false); return; }
    const ref = doc(db, 'negocios', negocioId, 'resumenesDiarios', `${rutaId}_${fechaDia}`);
    return onSnapshot(ref, (snap) => {
      setResumen({ ...VACIO(rutaId, fechaDia), ...(snap.data() ?? {}) } as ResumenDiario);
      setCargando(false);
    });
  }, [negocioId, rutaId, fechaDia]);
  return { resumen, cargando };
}
```

- [ ] **Step 4: Tabs reales por rol + perfil + placeholders**

`app/(tabs)/_layout.tsx` (reemplazo completo):

```tsx
import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useSincronizacion } from '../../src/features/conexion/useSincronizacion';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function TabsLayout() {
  useSincronizacion();
  const rol = useSessionStore((s) => s.usuario?.rol);
  const { rutas } = useRutas();
  const ruta = useRutaStore((s) => s.ruta);
  const seleccionar = useRutaStore((s) => s.seleccionar);
  const esTrabajador = rol === 'trabajador';

  useEffect(() => {
    if (esTrabajador && rutas.length > 0 && !ruta) seleccionar(rutas[0]);
  }, [esTrabajador, rutas, ruta, seleccionar]);

  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: esTrabajador ? null : undefined }} />
      <Tabs.Screen name="index" options={{ title: 'Cobros' }} />
      <Tabs.Screen name="caja" options={{ title: 'Caja' }} />
      <Tabs.Screen name="resumen" options={{ title: 'Resumen' }} />
      <Tabs.Screen name="cuadre" options={{ title: 'Cuadre', href: esTrabajador ? null : undefined }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
```

`app/(tabs)/perfil.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { logout } from '../../src/features/auth/authService';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

const ROLES: Record<string, string> = {
  admin: 'Administrador', supervisor: 'Supervisor', trabajador: 'Trabajador', superadmin: 'Superadmin',
};

export default function Perfil() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  if (!usuario) return null;
  return (
    <View style={s.caja}>
      <Card>
        <Text style={s.nombre}>{usuario.nombre} {usuario.apellido}</Text>
        <Text style={s.dato}>{ROLES[usuario.rol]}</Text>
        {!!negocio && <Text style={s.dato}>{negocio.nombre}</Text>}
      </Card>
      <Button titulo="Cerrar sesión" variante="peligro" onPress={() => { void logout(); }} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, padding: theme.spacing(4), gap: theme.spacing(4), backgroundColor: theme.colors.fondo },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  dato: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
});
```

Placeholders `app/(tabs)/caja.tsx`, `resumen.tsx`, `rutas.tsx`, `cuadre.tsx` (idénticos salvo el título; las Tasks 9-12 los reemplazan):

```tsx
import { Text, View } from 'react-native';

export default function Placeholder() {
  return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text>En construcción</Text></View>;
}
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- rutaStore` → PASS. `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(app): tabs por rol, hooks de datos en vivo y perfil"
```

---

### Task 9: Cobros — lista, detalle de crédito y flujo COBRAR

**Files:**
- Create: `src/components/FilaCredito.tsx`, `src/components/ModalCobrar.tsx`, `app/credito/[id].tsx`
- Modify: `app/(tabs)/index.tsx` (reemplaza el stub: segmento Créditos | Clientes)
- Test: `src/components/__tests__/FilaCredito.test.tsx`, `src/components/__tests__/ModalCobrar.test.tsx`

**Interfaces:**
- Consumes: `useCreditosRuta`, `useClientesRuta`, `useCredito`, `useRutaStore`, `encolarAbono`, `listarAbonosDeCredito`, `usePendientesStore`, `calcularAtraso`, `esVencido`, `hoyISO`, componentes UI
- Produces:
  - `FilaCredito({ credito, hoy, onPress })` — nombre, saldo, cuota, badge `ATRASO $X` (tono alerta) o `VENCIDO` (tono peligro) o `AL DÍA` (exito)
  - `ModalCobrar({ visible, credito: Credito, tope: number, onCobrar: (monto: number) => void, onCerrar: () => void })` — monto sugerido `min(valorCuota, tope)`; error y botón deshabilitado si `monto > tope` o inválido

- [ ] **Step 1: Tests que fallan**

`src/components/__tests__/FilaCredito.test.tsx`:

```tsx
import { render } from '@testing-library/react-native';
import { FilaCredito } from '../FilaCredito';

const base = { id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana Diaz',
  montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
  tipoCobro: 'DIARIO' as const, fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
  observacion: '', estado: 'ACTIVO' as const, totalAbonado: 15000, saldoPendiente: 105000,
  refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
  creadoEn: 1, creadoPor: 'a' };

it('muestra atraso cuando debe más de lo abonado', () => {
  const { getByText } = render(<FilaCredito credito={base} hoy="2026-07-05" onPress={() => {}} />);
  expect(getByText('Ana Diaz')).toBeTruthy();
  expect(getByText(/ATRASO/)).toBeTruthy(); // esperado 25000, abonado 15000
});

it('muestra VENCIDO pasada la fecha fin con saldo', () => {
  const { getByText } = render(<FilaCredito credito={base} hoy="2026-08-01" onPress={() => {}} />);
  expect(getByText('VENCIDO')).toBeTruthy();
});
```

`src/components/__tests__/ModalCobrar.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { ModalCobrar } from '../ModalCobrar';

const credito = { valorCuota: 5000, nombreCliente: 'Ana Diaz', saldoPendiente: 105000 } as never;

it('sugiere la cuota y cobra', () => {
  const onCobrar = jest.fn();
  const { getByTestId, getByText } = render(
    <ModalCobrar visible credito={credito} tope={105000} onCobrar={onCobrar} onCerrar={() => {}} />);
  expect(getByTestId('money-input').props.value).toBe('$5.000');
  fireEvent.press(getByText('Cobrar'));
  expect(onCobrar).toHaveBeenCalledWith(5000);
});

it('bloquea montos por encima del tope', () => {
  const onCobrar = jest.fn();
  const { getByTestId, getByText } = render(
    <ModalCobrar visible credito={credito} tope={4000} onCobrar={onCobrar} onCerrar={() => {}} />);
  fireEvent.changeText(getByTestId('money-input'), '5000');
  expect(getByText(/supera el saldo/i)).toBeTruthy();
  fireEvent.press(getByText('Cobrar'));
  expect(onCobrar).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Verificar que fallan** — Run: `npm test -- "FilaCredito|ModalCobrar"` → FAIL

- [ ] **Step 3: Implementar componentes**

`src/components/FilaCredito.tsx`:

```tsx
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calcularAtraso, esVencido } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Badge } from './ui/Badge';
import { Money } from './ui/Money';

export function FilaCredito(p: { credito: Credito; hoy: string; onPress: () => void }) {
  const { montoAtrasado } = calcularAtraso(p.credito, p.hoy);
  const vencido = esVencido(p.credito, p.hoy);
  return (
    <Pressable onPress={p.onPress} style={s.fila}>
      <View style={{ flex: 1 }}>
        <Text style={s.nombre}>{p.credito.nombreCliente}</Text>
        <Text style={s.detalle}>Cuota {formatearMoneda(p.credito.valorCuota)} · Saldo <Money valor={p.credito.saldoPendiente} /></Text>
      </View>
      {vencido ? <Badge texto="VENCIDO" tono="peligro" />
        : montoAtrasado > 0 ? <Badge texto={`ATRASO ${formatearMoneda(montoAtrasado)}`} tono="alerta" />
        : <Badge texto="AL DÍA" tono="exito" />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
});
```

`src/components/ModalCobrar.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { MoneyInput } from './ui/MoneyInput';

export function ModalCobrar(p: {
  visible: boolean; credito: Credito; tope: number;
  onCobrar: (monto: number) => void; onCerrar: () => void;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  useEffect(() => {
    if (p.visible) setMonto(Math.min(p.credito.valorCuota, p.tope) || null);
  }, [p.visible, p.credito.valorCuota, p.tope]);

  const error = monto !== null && monto > p.tope ? 'El monto supera el saldo pendiente' : undefined;
  const invalido = monto === null || monto <= 0 || !!error;

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>Cobrar a {p.credito.nombreCliente}</Text>
          <MoneyInput etiqueta={`Monto (máx. disponible ${p.tope})`} valor={monto} onCambio={setMonto} error={error} />
          <Button titulo="Cobrar" onPress={() => { if (!invalido) p.onCobrar(monto!); }} deshabilitado={invalido} />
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
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '700', marginBottom: theme.spacing(3), color: theme.colors.texto },
});
```

- [ ] **Step 4: Pantallas**

`app/(tabs)/index.tsx` (reemplazo completo del stub):

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BannerConexion } from '../../src/components/BannerConexion';
import { FilaCredito } from '../../src/components/FilaCredito';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { useClientesRuta } from '../../src/features/clientes/useClientesRuta';
import { useCreditosRuta } from '../../src/features/creditos/useCreditosRuta';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

export default function Cobros() {
  const router = useRouter();
  const ruta = useRutaStore((s) => s.ruta);
  const negocio = useSessionStore((s) => s.negocio);
  const [seccion, setSeccion] = useState<'creditos' | 'clientes'>('creditos');
  const [busqueda, setBusqueda] = useState('');
  const { creditos } = useCreditosRuta(ruta?.id ?? null);
  const { clientes } = useClientesRuta(ruta?.id ?? null, 'todos');
  const hoy = hoyISO(negocio?.zonaHoraria);

  if (!ruta) return <Centro texto="Selecciona una ruta en la pestaña Rutas" />;

  const q = busqueda.trim().toLowerCase();
  const creditosFiltrados = creditos.filter((c) => c.nombreCliente.toLowerCase().includes(q));
  const clientesFiltrados = clientes.filter((c) =>
    `${c.nombre} ${c.apellido}`.toLowerCase().includes(q) || c.documento.includes(q));

  return (
    <View style={s.caja}>
      <BannerConexion />
      <View style={s.segmento}>
        {(['creditos', 'clientes'] as const).map((sec) => (
          <Pressable key={sec} onPress={() => setSeccion(sec)}
            style={[s.segBoton, seccion === sec && s.segActivo]}>
            <Text style={[s.segTexto, seccion === sec && s.segTextoActivo]}>
              {sec === 'creditos' ? `Créditos (${creditos.length})` : `Clientes (${clientes.length})`}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput style={s.busqueda} placeholder="Buscar por nombre o documento…"
        value={busqueda} onChangeText={setBusqueda} placeholderTextColor={theme.colors.textoSuave} />
      {seccion === 'creditos' ? (
        <FlatList data={creditosFiltrados} keyExtractor={(c) => c.id}
          contentContainerStyle={s.lista}
          renderItem={({ item }) => (
            <FilaCredito credito={item} hoy={hoy} onPress={() => router.push(`/credito/${item.id}`)} />
          )}
          ListEmptyComponent={<Centro texto="Sin créditos activos" />} />
      ) : (
        <>
          <FlatList data={clientesFiltrados} keyExtractor={(c) => c.id}
            contentContainerStyle={s.lista}
            renderItem={({ item }) => (
              <Pressable style={s.filaCliente} onPress={() => router.push(`/cliente/${item.id}`)}>
                <View style={{ flex: 1 }}>
                  <Text style={s.nombre}>{item.nombre} {item.apellido}</Text>
                  <Text style={s.detalle}>{item.telefono} · {item.direccionCasa}</Text>
                </View>
                {item.creditosActivos > 0 && <Badge texto="CON CRÉDITO" tono="neutro" />}
                {!item.activo && <Badge texto="INACTIVO" tono="peligro" />}
              </Pressable>
            )}
            ListEmptyComponent={<Centro texto="Sin clientes" />} />
          <View style={s.pie}><Button titulo="+ Nuevo cliente" onPress={() => router.push('/cliente/nuevo')} /></View>
        </>
      )}
    </View>
  );
}

function Centro({ texto }: { texto: string }) {
  return <View style={s.centro}><Text style={s.detalle}>{texto}</Text></View>;
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  segmento: { flexDirection: 'row', margin: theme.spacing(3), borderRadius: theme.radius.md,
    backgroundColor: theme.colors.borde, padding: theme.spacing(1) },
  segBoton: { flex: 1, padding: theme.spacing(2), borderRadius: theme.radius.sm, alignItems: 'center' },
  segActivo: { backgroundColor: theme.colors.tarjeta },
  segTexto: { color: theme.colors.textoSuave, fontWeight: '600' },
  segTextoActivo: { color: theme.colors.texto },
  busqueda: { marginHorizontal: theme.spacing(3), marginBottom: theme.spacing(2),
    backgroundColor: theme.colors.tarjeta, borderRadius: theme.radius.sm, padding: theme.spacing(3),
    borderWidth: 1, borderColor: theme.colors.borde },
  lista: { padding: theme.spacing(3) },
  filaCliente: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    backgroundColor: theme.colors.tarjeta, padding: theme.spacing(4), borderRadius: theme.radius.md,
    marginBottom: theme.spacing(2), borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing(8) },
  pie: { padding: theme.spacing(3) },
});
```

`app/credito/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { ModalCobrar } from '../../src/components/ModalCobrar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { useCredito } from '../../src/features/creditos/useCredito';
import { encolarAbono, listarAbonosDeCredito } from '../../src/features/movimientos/movimientosService';
import { db } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import type { Movimiento } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function DetalleCredito() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const { credito } = useCredito(id ?? null);
  const [abonos, setAbonos] = useState<Movimiento[]>([]);
  const [modal, setModal] = useState(false);
  const pendientes = usePendientesStore((s) => s.pendientes);
  const montoPendiente = usePendientesStore((s) => s.montoPendienteDeCredito);

  useEffect(() => {
    if (!usuario?.negocioId || !id) return;
    void listarAbonosDeCredito(db, usuario.negocioId, id).then(setAbonos);
  }, [usuario?.negocioId, id, pendientes.length]);

  if (!credito || !usuario?.negocioId || !negocio) return null;
  const tope = credito.saldoPendiente - montoPendiente(credito.id);

  function cobrar(monto: number) {
    const { movId } = encolarAbono(db, {
      negocioId: usuario!.negocioId!, credito: credito!, monto,
      uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
    });
    usePendientesStore.getState().agregar({
      movId, tipo: 'ABONO', monto, etiqueta: `Abono ${credito!.nombreCliente}`,
      negocioId: usuario!.negocioId!, rutaId: credito!.rutaId, creditoId: credito!.id,
      capturadoEn: Date.now(),
    });
    setModal(false);
  }

  const pendientesDeEste = pendientes.filter((p) => p.creditoId === credito.id);

  return (
    <View style={s.caja}>
      <Card style={{ margin: theme.spacing(3) }}>
        <Text style={s.nombre}>{credito.nombreCliente}</Text>
        <Text style={s.detalle}>Prestado {formatearMoneda(credito.montoPrestado)} al {credito.interesPct}% · {credito.numCuotas} cuotas {credito.tipoCobro.toLowerCase().replace('_', ' ')}</Text>
        <View style={s.filaSaldo}>
          <Text style={s.detalle}>Saldo pendiente</Text>
          <Money valor={credito.saldoPendiente} grande />
        </View>
        {credito.estado !== 'ACTIVO' && <Badge texto={credito.estado} tono="neutro" />}
        <Button titulo={`Cobrar (cuota ${formatearMoneda(credito.valorCuota)})`}
          onPress={() => setModal(true)} deshabilitado={credito.estado !== 'ACTIVO' || tope <= 0} />
      </Card>
      <Text style={s.subtitulo}>Abonos</Text>
      <FlatList data={abonos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={pendientesDeEste.length ? (
          <Text style={s.pendiente}>🕓 {pendientesDeEste.length} abono(s) sin sincronizar</Text>) : null}
        renderItem={({ item }) => (
          <View style={s.filaAbono}>
            <Text style={s.detalle}>{item.fechaDia}{item.estado === 'ANULADO' ? ' · ANULADO' : ''}</Text>
            <Money valor={item.monto} />
          </View>
        )}
        ListEmptyComponent={<Text style={[s.detalle, { textAlign: 'center' }]}>Sin abonos aún</Text>} />
      <ModalCobrar visible={modal} credito={credito} tope={tope}
        onCobrar={cobrar} onCerrar={() => setModal(false)} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="Volver" variante="secundario" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  filaSaldo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: theme.spacing(3) },
  subtitulo: { fontSize: theme.fontSize.md, fontWeight: '700', marginHorizontal: theme.spacing(3), color: theme.colors.texto },
  filaAbono: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(3), borderRadius: theme.radius.sm, marginBottom: theme.spacing(1) },
  pendiente: { color: theme.colors.alerta, marginBottom: theme.spacing(2), fontWeight: '600' },
});
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- "FilaCredito|ModalCobrar"` → PASS (4). `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(cobros): lista de créditos con atraso, detalle y cobro encolable"
```

---

### Task 10: Formularios — cliente y crédito (online)

**Files:**
- Create: `src/components/FormCliente.tsx`, `src/components/FormCredito.tsx`, `app/cliente/nuevo.tsx`, `app/cliente/[id].tsx`, `app/credito/nuevo.tsx`
- Test: `src/components/__tests__/FormCliente.test.tsx`, `src/components/__tests__/FormCredito.test.tsx`

**Interfaces:**
- Consumes: `nuevoClienteSchema`, `nuevoCreditoSchema`, `crearCliente`, `editarCliente`, `crearCredito`, `calcularCredito`, `useConectividad`, `useRutaStore`, `hoyISO`
- Produces:
  - `FormCliente({ inicial?: Cliente, conectado: boolean, guardando: boolean, onGuardar: (datos: NuevoCliente, activo: boolean) => void })` — valida con `nuevoClienteSchema.safeParse`, errores en español bajo cada campo, switch «Activo» solo al editar
  - `FormCredito({ conectado: boolean, guardando: boolean, onCrear: (datos: NuevoCredito) => void })` — muestra en vivo «Total a pagar» y «Valor cuota» con `calcularCredito`; selector de `tipoCobro` (DIARIO / CADA_DOS_DIAS / SEMANAL); `fechaInicio` default hoy; botón deshabilitado sin conexión con aviso «Necesitas conexión»

- [ ] **Step 1: Tests que fallan**

`FormCliente.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormCliente } from '../FormCliente';

it('valida campos obligatorios y entrega datos parseados', () => {
  const onGuardar = jest.fn();
  const { getByText, getByTestId, queryByText } = render(
    <FormCliente conectado guardando={false} onGuardar={onGuardar} />);
  fireEvent.press(getByText('Guardar'));
  expect(getByText('El nombre es obligatorio')).toBeTruthy();
  expect(onGuardar).not.toHaveBeenCalled();
  fireEvent.changeText(getByTestId('nombre'), 'Ana');
  fireEvent.changeText(getByTestId('apellido'), 'Diaz');
  fireEvent.changeText(getByTestId('documento'), '111');
  fireEvent.changeText(getByTestId('direccionCasa'), 'Cll 1');
  fireEvent.changeText(getByTestId('telefono'), '300');
  fireEvent.press(getByText('Guardar'));
  expect(queryByText('El nombre es obligatorio')).toBeNull();
  expect(onGuardar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Ana', telefono2: null }), true);
});

it('sin conexión no permite guardar', () => {
  const { getByText } = render(<FormCliente conectado={false} guardando={false} onGuardar={jest.fn()} />);
  expect(getByText('Necesitas conexión')).toBeTruthy();
});
```

`FormCredito.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormCredito } from '../FormCredito';

it('calcula total y cuota en vivo y entrega datos válidos', () => {
  const onCrear = jest.fn();
  const { getByTestId, getByText } = render(
    <FormCredito conectado guardando={false} onCrear={onCrear} />);
  fireEvent.changeText(getByTestId('money-input'), '100000');
  fireEvent.changeText(getByTestId('interes'), '20');
  fireEvent.changeText(getByTestId('cuotas'), '24');
  expect(getByText('$120.000')).toBeTruthy(); // total a pagar
  expect(getByText('$5.000')).toBeTruthy();   // valor cuota
  fireEvent.press(getByText('Crear crédito'));
  expect(onCrear).toHaveBeenCalledWith(expect.objectContaining({
    montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO',
  }));
});
```

- [ ] **Step 2: Verificar que fallan** — Run: `npm test -- "FormCliente|FormCredito"` → FAIL

- [ ] **Step 3: Implementar `FormCliente.tsx`**

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { nuevoClienteSchema, type NuevoCliente } from '../features/clientes/clientesSchema';
import type { Cliente } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

const CAMPOS = [
  ['nombre', 'Nombre'], ['apellido', 'Apellido'], ['documento', 'Documento'],
  ['direccionCasa', 'Dirección casa'], ['direccionNegocio', 'Dirección negocio (opcional)'],
  ['telefono', 'Teléfono'], ['telefono2', 'Teléfono opcional'], ['observacion', 'Observación'],
] as const;

export function FormCliente(p: {
  inicial?: Cliente; conectado: boolean; guardando: boolean;
  onGuardar: (datos: NuevoCliente, activo: boolean) => void;
}) {
  const [valores, setValores] = useState<Record<string, string>>({
    nombre: p.inicial?.nombre ?? '', apellido: p.inicial?.apellido ?? '',
    documento: p.inicial?.documento ?? '', direccionCasa: p.inicial?.direccionCasa ?? '',
    direccionNegocio: p.inicial?.direccionNegocio ?? '', telefono: p.inicial?.telefono ?? '',
    telefono2: p.inicial?.telefono2 ?? '', observacion: p.inicial?.observacion ?? '',
  });
  const [activo, setActivo] = useState(p.inicial?.activo ?? true);
  const [errores, setErrores] = useState<Record<string, string>>({});

  function guardar() {
    const r = nuevoClienteSchema.safeParse({ ...valores, telefono2: valores.telefono2 || null });
    if (!r.success) {
      const e: Record<string, string> = {};
      r.error.issues.forEach((i) => { e[String(i.path[0])] = i.message; });
      setErrores(e);
      return;
    }
    setErrores({});
    p.onGuardar(r.data, activo);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      {CAMPOS.map(([campo, etiqueta]) => (
        <TextField key={campo} etiqueta={etiqueta} testID={campo}
          value={valores[campo]} error={errores[campo]}
          onChangeText={(t) => setValores((v) => ({ ...v, [campo]: t }))} />
      ))}
      {!!p.inicial && (
        <View style={s.filaActivo}>
          <Text style={{ color: theme.colors.texto }}>Cliente activo</Text>
          <Switch value={activo} onValueChange={setActivo} />
        </View>
      )}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Guardar" onPress={guardar} cargando={p.guardando} deshabilitado={!p.conectado} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  filaActivo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(3) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
```

- [ ] **Step 4: Implementar `FormCredito.tsx`**

```tsx
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { nuevoCreditoSchema, type NuevoCredito } from '../features/creditos/creditosSchema';
import { calcularCredito } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import { hoyISO } from '../utils/fecha';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { MoneyInput } from './ui/MoneyInput';
import { TextField } from './ui/TextField';

const TIPOS = [['DIARIO', 'Diario'], ['CADA_DOS_DIAS', 'Cada 2 días'], ['SEMANAL', 'Semanal']] as const;

export function FormCredito(p: {
  conectado: boolean; guardando: boolean; onCrear: (datos: NuevoCredito) => void;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  const [interes, setInteres] = useState('20');
  const [cuotas, setCuotas] = useState('24');
  const [tipo, setTipo] = useState<'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'>('DIARIO');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState('');

  const interesNum = Number(interes);
  const cuotasNum = Number(cuotas);
  const calculo = monto && interesNum >= 0 && cuotasNum > 0
    ? calcularCredito(monto, interesNum, cuotasNum) : null;

  function crear() {
    const r = nuevoCreditoSchema.safeParse({
      montoPrestado: monto ?? 0, interesPct: interesNum, numCuotas: cuotasNum,
      tipoCobro: tipo, fechaInicio, observacion,
    });
    if (!r.success) { setError(r.error.issues[0].message); return; }
    setError('');
    p.onCrear(r.data);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <MoneyInput etiqueta="Monto a prestar" valor={monto} onCambio={setMonto} />
      <TextField etiqueta="Interés %" testID="interes" keyboardType="number-pad"
        value={interes} onChangeText={setInteres} />
      <TextField etiqueta="Número de cuotas" testID="cuotas" keyboardType="number-pad"
        value={cuotas} onChangeText={setCuotas} />
      <View style={s.tipos}>
        {TIPOS.map(([valor, etiqueta]) => (
          <Pressable key={valor} onPress={() => setTipo(valor)}
            style={[s.tipo, tipo === valor && s.tipoActivo]}>
            <Text style={[s.tipoTexto, tipo === valor && { color: '#fff' }]}>{etiqueta}</Text>
          </Pressable>
        ))}
      </View>
      <TextField etiqueta="Fecha primer cobro (AAAA-MM-DD)" value={fechaInicio} onChangeText={setFechaInicio} />
      <TextField etiqueta="Observación" value={observacion} onChangeText={setObservacion} />
      {calculo && (
        <Card style={{ marginBottom: theme.spacing(3) }}>
          <View style={s.filaCalc}><Text style={s.calcEtiqueta}>Total a pagar</Text>
            <Text style={s.calcValor}>{formatearMoneda(calculo.totalAPagar)}</Text></View>
          <View style={s.filaCalc}><Text style={s.calcEtiqueta}>Valor cuota</Text>
            <Text style={s.calcValor}>{formatearMoneda(calculo.valorCuota)}</Text></View>
        </Card>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Crear crédito" onPress={crear} cargando={p.guardando} deshabilitado={!p.conectado} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  tipos: { flexDirection: 'row', gap: theme.spacing(2), marginBottom: theme.spacing(3) },
  tipo: { flex: 1, padding: theme.spacing(2), borderRadius: theme.radius.sm, alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.tarjeta },
  tipoActivo: { backgroundColor: theme.colors.primario, borderColor: theme.colors.primario },
  tipoTexto: { color: theme.colors.texto, fontWeight: '600', fontSize: theme.fontSize.sm },
  filaCalc: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: theme.spacing(1) },
  calcEtiqueta: { color: theme.colors.textoSuave },
  calcValor: { fontWeight: '700', fontSize: theme.fontSize.md, color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
```

- [ ] **Step 5: Pantallas que envuelven los formularios**

`app/cliente/nuevo.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { FormCliente } from '../../src/components/FormCliente';
import { crearCliente } from '../../src/features/clientes/clientesService';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { NuevoCliente } from '../../src/features/clientes/clientesSchema';

export default function NuevoCliente() {
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);

  async function guardar(datos: NuevoCliente) {
    if (!usuario?.negocioId || !ruta) return;
    setGuardando(true);
    try {
      await crearCliente(db, usuario.negocioId, ruta.id, datos, usuario.uid);
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return <FormCliente conectado={conectado} guardando={guardando} onGuardar={(d) => { void guardar(d); }} />;
}
```

`app/cliente/[id].tsx` (editar + botón «Nuevo crédito»):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { FormCliente } from '../../src/components/FormCliente';
import { Button } from '../../src/components/ui/Button';
import { editarCliente } from '../../src/features/clientes/clientesService';
import { useClientesRuta } from '../../src/features/clientes/useClientesRuta';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';
import type { NuevoCliente } from '../../src/features/clientes/clientesSchema';

export default function EditarCliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);
  const { clientes } = useClientesRuta(ruta?.id ?? null, 'todos');
  const cliente = clientes.find((c) => c.id === id);
  if (!cliente || !usuario?.negocioId) return null;

  async function guardar(datos: NuevoCliente, activo: boolean) {
    setGuardando(true);
    try {
      await editarCliente(db, usuario!.negocioId!, cliente!.id, { ...datos, activo });
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <FormCliente inicial={cliente} conectado={conectado} guardando={guardando}
        onGuardar={(d, a) => { void guardar(d, a); }} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="+ Nuevo crédito para este cliente" variante="secundario"
          onPress={() => router.push({ pathname: '/credito/nuevo', params: { clienteId: cliente.id, nombre: `${cliente.nombre} ${cliente.apellido}` } })} />
      </View>
    </View>
  );
}
```

`app/credito/nuevo.tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { FormCredito } from '../../src/components/FormCredito';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { crearCredito } from '../../src/features/creditos/creditosService';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { NuevoCredito } from '../../src/features/creditos/creditosSchema';

export default function NuevoCredito() {
  const { clienteId, nombre } = useLocalSearchParams<{ clienteId: string; nombre: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);

  async function crear(datos: NuevoCredito) {
    if (!usuario?.negocioId || !negocio || !ruta || !clienteId) return;
    setGuardando(true);
    try {
      await crearCredito(db, { negocioId: usuario.negocioId, rutaId: ruta.id, clienteId,
        nombreCliente: nombre ?? '', datos, uid: usuario.uid, zonaHoraria: negocio.zonaHoraria });
      router.back();
    } catch (e) {
      Alert.alert('No se pudo crear', (e as Error).message); // p. ej. «La caja no tiene saldo para este préstamo»
    } finally {
      setGuardando(false);
    }
  }

  return <FormCredito conectado={conectado} guardando={guardando} onCrear={(d) => { void crear(d); }} />;
}
```

- [ ] **Step 6: Verificar + commit**

Run: `npm test -- "FormCliente|FormCredito"` → PASS (3). `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(clientes,creditos): formularios validados con zod y originación online"
```

---

### Task 11: Caja y Resumen diario

**Files:**
- Create: `src/features/auth/permisos.ts`, `src/components/ModalMovimiento.tsx`
- Modify: `app/(tabs)/caja.tsx`, `app/(tabs)/resumen.tsx` (reemplazan placeholders)
- Test: `src/features/auth/__tests__/permisos.test.ts`, `src/components/__tests__/ModalMovimiento.test.tsx`

**Interfaces:**
- Consumes: `encolarMovimientoCaja`, `useMovimientosDia`, `useResumenDia`, `usePendientesStore`, `useConectividad`, `useRutaStore`, `useRutas`, `agregarDias`, `hoyISO`
- Produces:
  - `tienePermiso(usuario: Usuario | null, negocio: Negocio | null, permiso: keyof PermisosRol): boolean` — admin/superadmin siempre true; supervisor/trabajador según matriz
  - `ModalMovimiento({ visible, titulo, onRegistrar: (monto: number, descripcion: string) => void, onCerrar })` — descripción obligatoria
  - Reintento de fallidos: GASTO/INGRESO fallidos muestran botón «Reintentar» (re-encola con movId nuevo y retira el viejo); ABONO fallido muestra «Ir al crédito» (`router.push('/credito/<creditoId>')`) para re-cobrar con datos frescos

- [ ] **Step 1: Tests que fallan**

`permisos.test.ts`:

```ts
import { tienePermiso } from '../permisos';

const negocio = { permisos: { trabajador: { registrarGastos: true, verSaldoCaja: false },
  supervisor: { verSaldoCaja: true } } } as never;

it('admin siempre puede; supervisor/trabajador según matriz', () => {
  expect(tienePermiso({ rol: 'admin' } as never, negocio, 'verSaldoCaja')).toBe(true);
  expect(tienePermiso({ rol: 'trabajador' } as never, negocio, 'registrarGastos')).toBe(true);
  expect(tienePermiso({ rol: 'trabajador' } as never, negocio, 'verSaldoCaja')).toBe(false);
  expect(tienePermiso({ rol: 'supervisor' } as never, negocio, 'verSaldoCaja')).toBe(true);
  expect(tienePermiso(null, negocio, 'verSaldoCaja')).toBe(false);
});
```

`ModalMovimiento.test.tsx`:

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { ModalMovimiento } from '../ModalMovimiento';

it('exige descripción y monto', () => {
  const onRegistrar = jest.fn();
  const { getByTestId, getByText } = render(
    <ModalMovimiento visible titulo="Registrar gasto" onRegistrar={onRegistrar} onCerrar={() => {}} />);
  fireEvent.changeText(getByTestId('money-input'), '10000');
  fireEvent.press(getByText('Registrar'));
  expect(onRegistrar).not.toHaveBeenCalled(); // falta descripción
  fireEvent.changeText(getByTestId('descripcion'), 'gasolina');
  fireEvent.press(getByText('Registrar'));
  expect(onRegistrar).toHaveBeenCalledWith(10000, 'gasolina');
});
```

- [ ] **Step 2: Verificar que fallan** — Run: `npm test -- "permisos|ModalMovimiento"` → FAIL

- [ ] **Step 3: Implementar `permisos.ts` y `ModalMovimiento.tsx`**

`src/features/auth/permisos.ts`:

```ts
import type { Negocio, PermisosRol, Usuario } from '../../types/models';

export function tienePermiso(
  usuario: Usuario | null, negocio: Negocio | null, permiso: keyof PermisosRol,
): boolean {
  if (!usuario) return false;
  if (usuario.rol === 'admin' || usuario.rol === 'superadmin') return true;
  if (usuario.rol !== 'supervisor' && usuario.rol !== 'trabajador') return false;
  return negocio?.permisos?.[usuario.rol]?.[permiso] === true;
}
```

`src/components/ModalMovimiento.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { MoneyInput } from './ui/MoneyInput';
import { TextField } from './ui/TextField';

export function ModalMovimiento(p: {
  visible: boolean; titulo: string;
  onRegistrar: (monto: number, descripcion: string) => void; onCerrar: () => void;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (p.visible) { setMonto(null); setDescripcion(''); setError(''); } }, [p.visible]);

  function registrar() {
    if (!monto || monto <= 0) { setError('Ingresa el monto'); return; }
    if (!descripcion.trim()) { setError('La descripción es obligatoria'); return; }
    p.onRegistrar(monto, descripcion.trim());
  }

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>{p.titulo}</Text>
          <MoneyInput etiqueta="Monto" valor={monto} onCambio={setMonto} />
          <TextField etiqueta="Descripción" testID="descripcion" value={descripcion} onChangeText={setDescripcion} />
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button titulo="Registrar" onPress={registrar} />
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
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '700', marginBottom: theme.spacing(3), color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center' },
});
```

- [ ] **Step 4: Pantalla `app/(tabs)/caja.tsx`** (reemplazo del placeholder)

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { BannerConexion } from '../../src/components/BannerConexion';
import { ModalMovimiento } from '../../src/components/ModalMovimiento';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { encolarMovimientoCaja } from '../../src/features/movimientos/movimientosService';
import { useMovimientosDia } from '../../src/features/movimientos/useMovimientosDia';
import { useRutas } from '../../src/features/rutas/useRutas';
import { db } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import { hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

type TipoCaja = 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
const TITULOS: Record<TipoCaja, string> = {
  GASTO: 'Registrar gasto', INGRESO: 'Registrar ingreso',
  INVERSION: 'Registrar inversión', RETIRO: 'Registrar retiro',
};

export default function Caja() {
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const rutaSel = useRutaStore((s) => s.ruta);
  const { rutas } = useRutas();
  const ruta = rutas.find((r) => r.id === rutaSel?.id) ?? rutaSel; // saldo en vivo
  const conectado = useConectividad();
  const [modal, setModal] = useState<TipoCaja | null>(null);
  const hoy = hoyISO(negocio?.zonaHoraria);
  const { movimientos } = useMovimientosDia(ruta?.id ?? null, hoy);
  const pendientes = usePendientesStore((s) => s.pendientes);

  if (!ruta || !usuario || !negocio) return <View style={s.caja} />;
  const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO' && p.rutaId === ruta.id);
  const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE' && p.rutaId === ruta.id);
  const puedeVerSaldo = tienePermiso(usuario, negocio, 'verSaldoCaja');

  function registrar(tipo: TipoCaja, monto: number, descripcion: string) {
    const { movId } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
      tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
    if (tipo === 'GASTO' || tipo === 'INGRESO') {
      usePendientesStore.getState().agregar({ movId, tipo, monto, etiqueta: `${TITULOS[tipo]}: ${descripcion}`,
        negocioId: usuario!.negocioId!, rutaId: ruta!.id, creditoId: null, capturadoEn: Date.now() });
    }
    setModal(null);
  }

  function reintentar(movIdViejo: string) {
    const p = pendientes.find((x) => x.movId === movIdViejo);
    if (!p) return;
    if (p.tipo === 'ABONO') { router.push(`/credito/${p.creditoId}`); return; }
    usePendientesStore.getState().retirar(movIdViejo);
    registrar(p.tipo, p.monto, p.etiqueta.split(': ').slice(1).join(': ') || p.etiqueta);
  }

  return (
    <View style={s.caja}>
      <BannerConexion />
      {puedeVerSaldo && (
        <Card style={{ margin: theme.spacing(3) }}>
          <Text style={s.detalle}>Saldo de la caja — {ruta.nombre}</Text>
          <Money valor={ruta.saldoActual} grande />
        </Card>
      )}
      <View style={s.botones}>
        <Button titulo="− Gasto" variante="peligro" onPress={() => setModal('GASTO')} />
        <Button titulo="+ Ingreso" onPress={() => setModal('INGRESO')} />
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="+ Inversión" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="− Retiro" variante="secundario" deshabilitado={!conectado} onPress={() => setModal('RETIRO')} />)}
      </View>
      {fallidos.map((f) => (
        <Card key={f.movId} style={s.fallido}>
          <Text style={s.fallidoTexto}>⚠️ {f.etiqueta} — {formatearMoneda(f.monto)} NO se sincronizó</Text>
          <Button titulo={f.tipo === 'ABONO' ? 'Ir al crédito' : 'Reintentar'} onPress={() => reintentar(f.movId)} />
        </Card>
      ))}
      <Text style={s.subtitulo}>Movimientos de hoy</Text>
      <FlatList data={movimientos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={enCola.length ? <Text style={s.pendiente}>🕓 {enCola.length} por sincronizar</Text> : null}
        renderItem={({ item }) => (
          <View style={s.fila}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.tipo}{item.descripcion ? ` · ${item.descripcion}` : ''}</Text>
              {item.estado === 'ANULADO' && <Badge texto="ANULADO" tono="neutro" />}
            </View>
            <Money valor={item.monto} />
          </View>
        )}
        ListEmptyComponent={<Text style={[s.detalle, { textAlign: 'center' }]}>Sin movimientos hoy</Text>} />
      <ModalMovimiento visible={modal !== null} titulo={modal ? TITULOS[modal] : ''}
        onRegistrar={(m, d) => modal && registrar(modal, m, d)} onCerrar={() => setModal(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), paddingHorizontal: theme.spacing(3) },
  subtitulo: { fontSize: theme.fontSize.md, fontWeight: '700', margin: theme.spacing(3), color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(3), borderRadius: theme.radius.sm, marginBottom: theme.spacing(1) },
  nombre: { fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.texto },
  pendiente: { color: theme.colors.alerta, marginBottom: theme.spacing(2), fontWeight: '600' },
  fallido: { marginHorizontal: theme.spacing(3), marginTop: theme.spacing(2), borderColor: theme.colors.peligro },
  fallidoTexto: { color: theme.colors.peligro, fontWeight: '600', marginBottom: theme.spacing(2) },
});
```

- [ ] **Step 5: Pantalla `app/(tabs)/resumen.tsx`** (reemplazo del placeholder)

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { Button } from '../../src/components/ui/Button';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useResumenDia } from '../../src/features/movimientos/useResumenDia';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { agregarDias, hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

const FILAS = [
  ['cobrado', 'Cobrado', 'numAbonos'], ['prestado', 'Prestado', 'numDesembolsos'],
  ['gastado', 'Gastado', 'numGastos'], ['ingresado', 'Ingresado', 'numIngresos'],
  ['invertido', 'Invertido', 'numInversiones'], ['retirado', 'Retirado', 'numRetiros'],
] as const;

export default function Resumen() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const ruta = useRutaStore((s) => s.ruta);
  const [fecha, setFecha] = useState(hoyISO(negocio?.zonaHoraria));
  const { resumen } = useResumenDia(ruta?.id ?? null, fecha);

  if (!tienePermiso(usuario, negocio, 'verResumenDiario')) {
    return <View style={s.centro}><Text style={s.detalle}>No tienes permiso para ver el resumen diario</Text></View>;
  }
  if (!ruta) return <View style={s.centro}><Text style={s.detalle}>Selecciona una ruta</Text></View>;

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing(3) }} style={{ backgroundColor: theme.colors.fondo }}>
      <View style={s.nav}>
        <Button titulo="←" variante="secundario" onPress={() => setFecha(agregarDias(fecha, -1))} />
        <Text style={s.fecha}>{fecha}</Text>
        <Button titulo="→" variante="secundario" onPress={() => setFecha(agregarDias(fecha, 1))} />
      </View>
      {FILAS.map(([campo, etiqueta, contador]) => (
        <Card key={campo} style={{ marginBottom: theme.spacing(2) }}>
          <View style={s.fila}>
            <View>
              <Text style={s.etiqueta}>{etiqueta}</Text>
              <Text style={s.detalle}>{resumen[contador]} movimiento(s)</Text>
            </View>
            <Money valor={resumen[campo]} />
          </View>
        </Card>
      ))}
      <Card>
        <View style={s.fila}><Text style={s.etiqueta}>Saldo inicio del día</Text><Money valor={resumen.saldoInicioDia} /></View>
        <View style={s.fila}><Text style={s.etiqueta}>Saldo fin del día</Text><Money valor={resumen.saldoFinDia} /></View>
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing(3) },
  fecha: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  etiqueta: { fontSize: theme.fontSize.md, color: theme.colors.texto, fontWeight: '600' },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
});
```

- [ ] **Step 6: Verificar + commit**

Run: `npm test -- "permisos|ModalMovimiento"` → PASS (2). `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(caja,resumen): caja con movimientos encolables, reintento de fallidos y resumen diario"
```

---

### Task 12: Rutas y Cuadre

**Files:**
- Create: `src/features/cuadres/cuadresService.ts`, `src/features/cuadres/useCuadreVigente.ts`
- Modify: `app/(tabs)/rutas.tsx`, `app/(tabs)/cuadre.tsx` (reemplazan placeholders), `firestore.indexes.json` (índice de cuadres)
- Test: `src/features/cuadres/__tests__/cuadres.emulator.test.ts`

**Interfaces:**
- Consumes: `functions` de `src/lib/firebase.ts`, `useResumenDia`, `useRutas`, `useRutaStore`, `tienePermiso`, `MoneyInput`
- Produces:
  - `cerrarCuadre(fns: Functions, p: { negocioId; rutaId; fechaDia; efectivoContado: number; observacion?: string }): Promise<{ cuadreId: string; diferencia: number }>` (envoltura de `httpsCallable`)
  - `consultarCuadreVigente(db, negocioId, rutaId, fechaDia): Promise<Cuadre | null>` · `useCuadreVigente(rutaId: string | null, fechaDia: string): { cuadre: Cuadre | null }` (onSnapshot de la misma query)
  - Índice nuevo: `cuadres (rutaId ASC, fechaDia ASC, esVigente ASC)`

- [ ] **Step 1: Índice en `firestore.indexes.json`** (agregar al array)

```json
    { "collectionGroup": "cuadres", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "rutaId", "order": "ASCENDING" }, { "fieldPath": "fechaDia", "order": "ASCENDING" }, { "fieldPath": "esVigente", "order": "ASCENDING" } ] },
```

- [ ] **Step 2: Test que falla — `cuadres.emulator.test.ts`**

```ts
import {
  initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { consultarCuadreVigente } from '../cuadresService';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

it('devuelve el cuadre vigente del día (y null si no hay)', async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'negocios/n1'), { nombre: 'N', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: {}, trabajador: {} }, creadoEn: 1, creadoPor: 'sa' });
    await setDoc(doc(fs, 'negocios/n1/rutas/r1'), { nombre: 'R1', trabajadorId: 't1',
      supervisorId: 's1', activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'a' });
    const base = { rutaId: 'r1', fechaDia: '2026-07-27', cobrado: 5000, gastado: 0, ingresado: 0,
      invertido: 0, retirado: 0, prestado: 0, saldoEsperado: 100000, efectivoContado: 98000,
      diferencia: -2000, observacion: '', cerradoPor: 's1', creadoEn: 1 };
    await setDoc(doc(fs, 'negocios/n1/cuadres/q1'), { ...base, version: 1, esVigente: false });
    await setDoc(doc(fs, 'negocios/n1/cuadres/q2'), { ...base, efectivoContado: 100000, diferencia: 0, version: 2, esVigente: true });
  });
  const adminDb = env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
  const vigente = await consultarCuadreVigente(adminDb, 'n1', 'r1', '2026-07-27');
  expect(vigente).toMatchObject({ version: 2, diferencia: 0, esVigente: true });
  expect(await consultarCuadreVigente(adminDb, 'n1', 'r1', '2026-07-28')).toBeNull();
});
```

- [ ] **Step 3: Verificar que falla** — Run: `npm run test:emulator -- cuadres.emulator` → FAIL

- [ ] **Step 4: Implementar `cuadresService.ts` y `useCuadreVigente.ts`**

`src/features/cuadres/cuadresService.ts`:

```ts
import { collection, getDocs, limit, onSnapshot, query, where, type Firestore } from 'firebase/firestore';
import { httpsCallable, type Functions } from 'firebase/functions';
import type { Cuadre } from '../../types/models';

export async function cerrarCuadre(fns: Functions, p: {
  negocioId: string; rutaId: string; fechaDia: string; efectivoContado: number; observacion?: string;
}): Promise<{ cuadreId: string; diferencia: number }> {
  const fn = httpsCallable(fns, 'cerrarCuadre');
  const r = await fn(p);
  return r.data as { cuadreId: string; diferencia: number };
}

function queryVigente(db: Firestore, negocioId: string, rutaId: string, fechaDia: string) {
  return query(collection(db, 'negocios', negocioId, 'cuadres'),
    where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia),
    where('esVigente', '==', true), limit(1));
}

export async function consultarCuadreVigente(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
): Promise<Cuadre | null> {
  const snap = await getDocs(queryVigente(db, negocioId, rutaId, fechaDia));
  return snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as Cuadre);
}

export function observarCuadreVigente(
  db: Firestore, negocioId: string, rutaId: string, fechaDia: string,
  cb: (c: Cuadre | null) => void,
): () => void {
  return onSnapshot(queryVigente(db, negocioId, rutaId, fechaDia), (snap) => {
    cb(snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as Cuadre));
  });
}
```

`src/features/cuadres/useCuadreVigente.ts`:

```ts
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Cuadre } from '../../types/models';
import { observarCuadreVigente } from './cuadresService';

export function useCuadreVigente(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [cuadre, setCuadre] = useState<Cuadre | null>(null);
  useEffect(() => {
    if (!negocioId || !rutaId) { setCuadre(null); return; }
    return observarCuadreVigente(db, negocioId, rutaId, fechaDia, setCuadre);
  }, [negocioId, rutaId, fechaDia]);
  return { cuadre };
}
```

- [ ] **Step 5: Pantallas**

`app/(tabs)/rutas.tsx` (reemplazo):

```tsx
import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Money } from '../../src/components/ui/Money';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

export default function Rutas() {
  const router = useRouter();
  const { rutas, cargando } = useRutas();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const seleccionar = useRutaStore((s) => s.seleccionar);
  const puedeVerSaldo = tienePermiso(usuario, negocio, 'verSaldoCaja');

  return (
    <View style={s.caja}>
      <Text style={s.titulo}>Rutas</Text>
      <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => { seleccionar(item); router.push('/(tabs)'); }}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.nombre}</Text>
              {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
            </View>
            {puedeVerSaldo && <Money valor={item.saldoActual} />}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={s.detalle}>{cargando ? 'Cargando…' : 'Sin rutas asignadas'}</Text>} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '800', margin: theme.spacing(3), color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
```

`app/(tabs)/cuadre.tsx` (reemplazo):

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { MoneyInput } from '../../src/components/ui/MoneyInput';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { cerrarCuadre } from '../../src/features/cuadres/cuadresService';
import { useCuadreVigente } from '../../src/features/cuadres/useCuadreVigente';
import { useResumenDia } from '../../src/features/movimientos/useResumenDia';
import { useRutas } from '../../src/features/rutas/useRutas';
import { functions } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import { agregarDias, hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

export default function CuadreScreen() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const rutaSel = useRutaStore((s) => s.ruta);
  const { rutas } = useRutas();
  const ruta = rutas.find((r) => r.id === rutaSel?.id) ?? rutaSel;
  const conectado = useConectividad();
  const [fecha, setFecha] = useState(hoyISO(negocio?.zonaHoraria));
  const [contado, setContado] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [cerrando, setCerrando] = useState(false);
  const { resumen } = useResumenDia(ruta?.id ?? null, fecha);
  const { cuadre } = useCuadreVigente(ruta?.id ?? null, fecha);

  if (!tienePermiso(usuario, negocio, 'hacerCuadre')) {
    return <View style={s.centro}><Text style={s.detalle}>No tienes permiso para hacer cuadres</Text></View>;
  }
  if (!ruta) return <View style={s.centro}><Text style={s.detalle}>Selecciona una ruta en Rutas</Text></View>;

  const saldoEsperado = ruta.saldoActual; // válido para el cuadre del día en curso
  const diferencia = contado !== null ? contado - saldoEsperado : null;

  async function cerrar() {
    if (contado === null || !usuario?.negocioId) return;
    setCerrando(true); setMensaje('');
    try {
      const r = await cerrarCuadre(functions, { negocioId: usuario.negocioId, rutaId: ruta!.id,
        fechaDia: fecha, efectivoContado: contado });
      setMensaje(`Cuadre v${cuadre ? cuadre.version + 1 : 1} cerrado. Diferencia: ${formatearMoneda(r.diferencia)}`);
      setContado(null);
    } catch (e) {
      setMensaje(`Error: ${(e as Error).message}`);
    } finally {
      setCerrando(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing(3) }} style={{ backgroundColor: theme.colors.fondo }}>
      <View style={s.nav}>
        <Button titulo="←" variante="secundario" onPress={() => setFecha(agregarDias(fecha, -1))} />
        <Text style={s.fecha}>{ruta.nombre} · {fecha}</Text>
        <Button titulo="→" variante="secundario" onPress={() => setFecha(agregarDias(fecha, 1))} />
      </View>
      <Card style={{ marginBottom: theme.spacing(3) }}>
        <Fila etiqueta="Cobrado" valor={resumen.cobrado} />
        <Fila etiqueta="Ingresado" valor={resumen.ingresado} />
        <Fila etiqueta="Invertido" valor={resumen.invertido} />
        <Fila etiqueta="Gastado" valor={resumen.gastado} />
        <Fila etiqueta="Retirado" valor={resumen.retirado} />
        <Fila etiqueta="Prestado" valor={resumen.prestado} />
        <View style={[s.fila, { borderTopWidth: 1, borderColor: theme.colors.borde, paddingTop: theme.spacing(2) }]}>
          <Text style={s.etiquetaFuerte}>Efectivo esperado</Text><Money valor={saldoEsperado} grande />
        </View>
      </Card>
      <MoneyInput etiqueta="Efectivo contado" valor={contado} onCambio={setContado} />
      {diferencia !== null && (
        <Text style={[s.diferencia, { color: diferencia === 0 ? theme.colors.exito : theme.colors.peligro }]}>
          Diferencia: {formatearMoneda(diferencia)}{diferencia === 0 ? ' ✓ cuadra' : diferencia > 0 ? ' (sobra)' : ' (falta)'}
        </Text>
      )}
      {!!mensaje && <Text style={s.mensaje}>{mensaje}</Text>}
      <Button titulo={cuadre ? `Re-cuadrar (hay v${cuadre.version})` : 'Cerrar cuadre'}
        onPress={() => { void cerrar(); }} cargando={cerrando}
        deshabilitado={contado === null || !conectado} />
      {cuadre && (
        <Card style={{ marginTop: theme.spacing(3) }}>
          <Text style={s.detalle}>Cuadre vigente v{cuadre.version} · contado {formatearMoneda(cuadre.efectivoContado)} · diferencia {formatearMoneda(cuadre.diferencia)}</Text>
        </Card>
      )}
      {!conectado && <Text style={s.aviso}>El cuadre requiere conexión</Text>}
    </ScrollView>
  );
}

function Fila(p: { etiqueta: string; valor: number }) {
  return <View style={s.fila}><Text style={s.detalle}>{p.etiqueta}</Text><Money valor={p.valor} /></View>;
}

const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing(3) },
  fecha: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: theme.spacing(1) },
  etiquetaFuerte: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
  diferencia: { fontSize: theme.fontSize.lg, fontWeight: '800', textAlign: 'center', marginVertical: theme.spacing(2) },
  mensaje: { textAlign: 'center', marginVertical: theme.spacing(2), color: theme.colors.texto },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginTop: theme.spacing(2), fontWeight: '600' },
});
```

- [ ] **Step 6: Verificar + commit**

Run: `npm run test:emulator -- cuadres.emulator` → PASS. `npm test` → verde. `npm run typecheck` → limpio. Validar JSON: `node -e "JSON.parse(require('fs').readFileSync('firestore.indexes.json','utf8'))"`.

```bash
git add -A
git commit -m "feat(cuadre,rutas): selector de rutas y cierre de cuadre con diferencia en vivo"
```

---

### Task 13: Configuración de build, README y verificación integral

**Files:**
- Create: `app.config.js`, `eas.json`
- Delete: `app.json` (reemplazado por app.config.js — migrar los campos del template)
- Modify: `README.md` (sección de la app + protocolo de prueba manual)

**Interfaces:**
- Consumes: todo lo anterior

- [ ] **Step 1: `app.config.js`**

```js
export default {
  expo: {
    name: 'HugoCobro',
    slug: 'hugocobro',
    scheme: 'hugocobro',
    version: '0.1.0',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    android: {
      package: 'com.hugocobro.app',
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
    },
    plugins: ['expo-router'],
  },
};
```

(Si el template dejó `icon`/`splash` en `app.json`, migrarlos tal cual a este objeto antes de borrar `app.json`.)

- [ ] **Step 2: `eas.json`**

```json
{
  "cli": { "version": ">= 12.0.0", "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "android": { "buildType": "apk" } },
    "preview": { "distribution": "internal", "android": { "buildType": "apk" } },
    "production": { "autoIncrement": true, "android": { "buildType": "app-bundle" } }
  }
}
```

- [ ] **Step 3: Ampliar `README.md`** — agregar al final:

```markdown
## App (Fase 2A)

- Roles: el trabajador ve Cobros/Caja/Resumen; supervisor y admin además Rutas y Cuadre.
- Offline: cobrar, gastos e ingresos funcionan sin señal (cola del SDK). El banner
  muestra lo pendiente; si el servidor rechaza un movimiento al sincronizar, aparece
  en Caja como FALLIDO con acción de reintento. Crear clientes/créditos, inversiones,
  retiros y cuadres requieren conexión.
- Build de prueba: `npx eas build --profile preview --platform android`.

### Protocolo de prueba manual offline (antes de cada release)

1. Con emuladores corriendo y la app en un dispositivo/emulador Android (`npm run android`
   con `EXPO_PUBLIC_USAR_EMULADORES=true` y bootstrap del README hecho):
2. Activar modo avión → cobrar 2 cuotas y registrar 1 gasto → ver banner «3 por sincronizar».
3. Desactivar modo avión → el banner desaparece; verificar en la UI del emulador
   (http://127.0.0.1:4000) los 3 movimientos, el saldo de la ruta y el resumen del día.
4. Caso de rechazo: en modo avión cobrar una cuota; desde la UI del emulador saldar el
   crédito a mano (totalAbonado = totalAPagar, saldoPendiente = 0); reconectar → el cobro
   debe aparecer como FALLIDO en Caja con «Ir al crédito».
```

- [ ] **Step 4: Verificación integral**

Run (todas):
- `npm test` → verde (unit + componentes)
- `npm run test:emulator` → verde
- `npm run test:functions:emulator` → verde
- `npm run test:triggers` → verde
- `npm run typecheck` y `npm --prefix functions run build` → limpios
- `npx expo export --platform android` → el bundle compila (verifica imports/rutas de expo-router sin arrancar dispositivo)

Si algo falla: arreglar ANTES de cerrar, commit `fix: ...` aparte.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore(build): app.config, eas.json y protocolo de prueba manual offline"
```

---

## Agrupación en fases (para `progress.md`)

- **F1 UI base:** Tasks 1-2
- **F2 Offline:** Tasks 3-6 (reglas, servicios encolables, trigger, pendientes)
- **F3 Esqueleto:** Tasks 7-8 (auth, tabs, hooks)
- **F4 Pantallas:** Tasks 9-12
- **F5 Cierre:** Task 13

## Verificación end-to-end de la fase

1. Las 6 suites/gates del Step 4 de la Task 13 en verde.
2. Protocolo manual offline del README ejecutado en dispositivo real o emulador Android.
3. Flujo completo con emuladores: bootstrap → login admin → crear cliente → crear crédito → cobrar (online y offline) → gasto → resumen → cuadre con diferencia 0.

## Qué queda para la Fase 2B

Administración (rutas/usuarios/matriz de permisos), refinanciar/anular desde la app, UI de alertas del admin, historiales (cuadres pasados, pagos suscripción), beforeSignIn, pulido visual con mockups.



