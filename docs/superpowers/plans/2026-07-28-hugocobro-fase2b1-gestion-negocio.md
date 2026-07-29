# HugoCobro — Fase 2B-1: Gestión del negocio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar al admin la gestión de su negocio desde la app: CRUD de rutas, crear/editar/desactivar usuarios, y editar la matriz de permisos — todo dentro de Perfil, solo para el admin.

**Architecture:** Una Cloud Function nueva (`editarUsuario`) para cambiar rol/estado (claims + Auth), con anti-escalada server-side. Las pantallas (expo-router, bajo `app/admin/`) consumen hooks/servicios; rutas y permisos son escritura cliente (las reglas ya autorizan al admin). Patrón de Fases 1-2A: pantalla → hook → service; services sin React.

**Tech Stack:** Lo de Fases 1-2A (Expo 57, RN 0.86, Firebase Web SDK 12, Cloud Functions v2, Zod 4, Zustand 5, Jest 29 + emuladores en 8085).

**Spec:** `docs/superpowers/specs/2026-07-28-fase2b1-gestion-negocio-design.md` — leerlo antes de ejecutar.

## Global Constraints

- **Solo el admin** accede a la administración. El guard de UI es conveniencia; la seguridad real la imponen las reglas y `editarUsuario`.
- **Anti-escalada** en `editarUsuario`: admin solo edita usuarios `supervisor`/`trabajador` de SU negocio; no puede editar a otro admin/superadmin, ni promover a admin/superadmin, ni auto-editarse.
- Las pantallas NUNCA llaman a Firestore directo: pantalla → hook → service. Los services no importan React.
- **API async de Testing Library v14**: `render`, `rerender`, `renderHook`, `fireEvent.*` con `await`; `it` async.
- Emulador de Firestore/Auth/Functions en **8085/9099/5001**; anteponer `JAVA_HOME=/opt/homebrew/opt/openjdk PATH="/opt/homebrew/opt/openjdk/bin:$PATH"` a comandos de emulador. Los tests del trigger corren aparte (`test:triggers`).
- Tokens de `src/theme.ts` (sin colores/tamaños sueltos), textos en español, montos enteros.
- Reutilizar lo existente: `crearRuta`/`actualizarRuta` (rutasService), `crearUsuario`/`caller`/`ejecutar` (functions), `nuevaRutaSchema`, componentes UI.
- Suites existentes verdes en toda tarea. TDD; un commit por tarea; Conventional Commits en español.

## File Structure

```
functions/src/
  handlers/usuarios.ts          + editarUsuarioImpl (Task 1)
  index.ts                      + export editarUsuario (Task 1)
  __tests__/usuarios.emulator.test.ts   + tests de editarUsuario (Task 1)
firestore.rules                 (sin cambios; Task 2 solo agrega tests)
firestore.indexes.json          + índice usuarios(negocioId,nombre) (Task 2)
src/__tests__/rules.emulator.test.ts    + tests admin lee usuarios / edita permisos (Task 2)
src/features/usuarios/
  usuariosService.ts            crearUsuario/editarUsuario (httpsCallable) (Task 3)
  useUsuariosNegocio.ts         onSnapshot usuarios del negocio (Task 3)
src/components/
  Selector.tsx                  dropdown simple (Task 4)
  FormRuta.tsx                  (Task 4)
  FormUsuario.tsx               (Task 5)
app/admin/
  _layout.tsx                   guard admin-only (Task 7)
  rutas.tsx                     (Task 4)
  usuarios.tsx                  (Task 5)
  permisos.tsx                  (Task 6)
app/(tabs)/perfil.tsx           + sección Administración (Task 7)
```

---

### Task 1: Cloud Function `editarUsuario` (rol + estado, anti-escalada)

**Files:**
- Modify: `functions/src/handlers/usuarios.ts`, `functions/src/index.ts`
- Test: `functions/src/__tests__/usuarios.emulator.test.ts`

**Interfaces:**
- Consumes: `Caller` (`functions/src/tipos.ts`); `caller()`/`ejecutar()` (`index.ts`)
- Produces: `editarUsuarioImpl(deps: { db: Firestore; auth: Auth }, data: { uid: string; rol?: 'supervisor' | 'trabajador'; activo?: boolean }, caller: Caller): Promise<void>`; callable `editarUsuario` en `index.ts`.

- [ ] **Step 1: Test que falla — agregar a `functions/src/__tests__/usuarios.emulator.test.ts`**

Al final del archivo (reutiliza el `app`/`deps`/`SA`/`ADMIN` ya definidos arriba en ese archivo; si no existe `ADMIN` con negocioId 'n1', usa el patrón del archivo):

```ts
import { editarUsuarioImpl } from '../handlers/usuarios';

describe('editarUsuarioImpl', () => {
  async function sembrarTrabajador(negocioId: string) {
    const { uid } = await crearUsuarioImpl(deps, datos('trabajador', negocioId), ADMIN);
    return uid;
  }

  it('admin cambia rol de trabajador a supervisor (claims + doc)', async () => {
    const uid = await sembrarTrabajador('n1');
    await editarUsuarioImpl(deps, { uid, rol: 'supervisor' }, ADMIN);
    expect((await deps.auth.getUser(uid)).customClaims).toEqual({ rol: 'supervisor', negocioId: 'n1' });
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.rol).toBe('supervisor');
  });

  it('admin desactiva y reactiva (Auth disabled + doc.activo)', async () => {
    const uid = await sembrarTrabajador('n1');
    await editarUsuarioImpl(deps, { uid, activo: false }, ADMIN);
    expect((await deps.auth.getUser(uid)).disabled).toBe(true);
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.activo).toBe(false);
    await editarUsuarioImpl(deps, { uid, activo: true }, ADMIN);
    expect((await deps.auth.getUser(uid)).disabled).toBe(false);
    expect((await deps.db.doc(`usuarios/${uid}`).get()).data()!.activo).toBe(true);
  });

  it('anti-escalada: no promover a admin, no editar admin/otro negocio/uno mismo, no trabajador', async () => {
    const uid = await sembrarTrabajador('n1');
    // promover a admin/superadmin → rechazado por el tipo en runtime
    await expect(editarUsuarioImpl(deps, { uid, rol: 'admin' as never }, ADMIN)).rejects.toThrow();
    // editar usuario de otro negocio: sembrar directo por Admin SDK (crearUsuarioImpl no crea en otro negocio)
    const ajeno = await deps.auth.createUser({ email: `ajeno-${Date.now()}@test.com`, password: 'clave12345' });
    await deps.auth.setCustomUserClaims(ajeno.uid, { rol: 'trabajador', negocioId: 'n2' });
    await deps.db.doc(`usuarios/${ajeno.uid}`).set({ nombre: 'X', apellido: 'Y', telefono: '', documento: '',
      rol: 'trabajador', negocioId: 'n2', activo: true, creadoEn: 1, creadoPor: 'seed' });
    await expect(editarUsuarioImpl(deps, { uid: ajeno.uid, activo: false }, ADMIN)).rejects.toThrow(/negocio/i);
    // editarse a sí mismo
    await expect(editarUsuarioImpl(deps, { uid: ADMIN.uid, activo: false }, ADMIN)).rejects.toThrow();
    // trabajador no autorizado
    await expect(editarUsuarioImpl(deps, { uid, activo: false },
      { uid: 't1', rol: 'trabajador', negocioId: 'n1' })).rejects.toThrow(/autorizado/i);
  });
});
```

Nota: `ADMIN` en ese archivo es `{ uid: 'adm1', rol: 'admin', negocioId: 'n1' }`, y `datos(rol, negocioId)` genera un input de `crearUsuarioImpl`. El `usuarios/${uid}` del admin (`adm1`) no existe como doc de Auth real en el emulador; para el caso "editarse a sí mismo" el rechazo debe ocurrir por la regla `data.uid === caller.uid` ANTES de leer Auth/Firestore.

- [ ] **Step 2: Verificar que falla**

Run: `npm run test:functions:emulator`
Expected: FAIL — `editarUsuarioImpl` no existe

- [ ] **Step 3: Implementar en `functions/src/handlers/usuarios.ts`** (agregar al final)

```ts
export interface EditarUsuarioInput {
  uid: string;
  rol?: 'supervisor' | 'trabajador';
  activo?: boolean;
}

export async function editarUsuarioImpl(
  deps: { db: Firestore; auth: Auth }, data: EditarUsuarioInput, caller: Caller,
): Promise<void> {
  if (caller.rol !== 'admin' && caller.rol !== 'superadmin') throw new Error('No autorizado');
  if (data.uid === caller.uid) throw new Error('No puedes editarte a ti mismo');
  if (data.rol !== undefined && data.rol !== 'supervisor' && data.rol !== 'trabajador') {
    throw new Error('Rol inválido: solo supervisor o trabajador');
  }
  if (data.rol === undefined && data.activo === undefined) throw new Error('Nada que editar');

  const snap = await deps.db.doc(`usuarios/${data.uid}`).get();
  if (!snap.exists) throw new Error('El usuario no existe');
  const objetivo = snap.data()!;
  if (caller.rol === 'admin' && objetivo.negocioId !== caller.negocioId) {
    throw new Error('El usuario no pertenece a tu negocio');
  }
  if (objetivo.rol !== 'supervisor' && objetivo.rol !== 'trabajador') {
    throw new Error('Solo se pueden editar supervisores y trabajadores');
  }

  if (data.rol !== undefined) {
    await deps.auth.setCustomUserClaims(data.uid, { rol: data.rol, negocioId: objetivo.negocioId });
    await deps.db.doc(`usuarios/${data.uid}`).update({ rol: data.rol });
  }
  if (data.activo !== undefined) {
    await deps.auth.updateUser(data.uid, { disabled: !data.activo });
    await deps.db.doc(`usuarios/${data.uid}`).update({ activo: data.activo });
  }
}
```

- [ ] **Step 4: Exportar la callable en `functions/src/index.ts`**

Agregar el import y el export (junto a los demás):

```ts
import { crearUsuarioImpl, editarUsuarioImpl } from './handlers/usuarios';
// ...
export const editarUsuario = onCall((req) =>
  ejecutar(() => editarUsuarioImpl({ db, auth }, req.data, caller(req))));
```

(reemplaza la línea `import { crearUsuarioImpl } from './handlers/usuarios';` por la de arriba con ambos.)

- [ ] **Step 5: Verificar + commit**

Run: `npm --prefix functions run build` → limpio
Run: `npm run test:functions:emulator` → PASS (3 tests nuevos + los previos)

```bash
git add -A
git commit -m "feat(functions): editarUsuario — cambiar rol y estado con anti-escalada"
```

---

### Task 2: Índice de usuarios + tests de reglas (admin lee usuarios / edita permisos)

**Files:**
- Modify: `firestore.indexes.json`
- Test: `src/__tests__/rules.emulator.test.ts`

**Interfaces:**
- Consumes: reglas existentes (`usuarios` read por admin del negocio; `negocios` update `permisos` por adminVigente)
- Produces: índice `usuarios(negocioId, nombre)`; confirmación por test de que el admin puede listar usuarios de su negocio y editar `permisos`, y que no-admin no.

- [ ] **Step 1: Agregar el índice a `firestore.indexes.json`** (al array `indexes`)

```json
    { "collectionGroup": "usuarios", "queryScope": "COLLECTION", "fields": [
      { "fieldPath": "negocioId", "order": "ASCENDING" }, { "fieldPath": "nombre", "order": "ASCENDING" } ] },
```

Validar: `node -e "JSON.parse(require('fs').readFileSync('firestore.indexes.json','utf8'))"`.

- [ ] **Step 2: Tests que fallan — agregar a `src/__tests__/rules.emulator.test.ts`**

Usa el patrón del archivo (`env`, `NEG`, contextos). Agrega al final:

Asegura que el import de `firebase/firestore` al inicio del archivo incluya `collection, getDocs, query, where` (agrégalos al import existente si faltan — NO uses `await import(...)`, la config de Jest no lo soporta).

```ts
it('admin lista usuarios de su negocio; trabajador no; ni de otro negocio', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'usuarios/u-n1'), { nombre: 'Ana', rol: 'trabajador', negocioId: 'n1', activo: true });
    await setDoc(doc(fs, 'usuarios/u-n2'), { nombre: 'Beto', rol: 'trabajador', negocioId: 'n2', activo: true });
  });
  const adminDb = env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore();
  const q = query(collection(adminDb, 'usuarios'), where('negocioId', '==', 'n1'));
  await assertSucceeds(getDocs(q));
  // de otro negocio: denegado
  const q2 = query(collection(adminDb, 'usuarios'), where('negocioId', '==', 'n2'));
  await assertFails(getDocs(q2));
  // trabajador no lista usuarios
  const qt = query(collection(trab(), 'usuarios'), where('negocioId', '==', 'n1'));
  await assertFails(getDocs(qt));
});

it('admin edita permisos del negocio; trabajador no', async () => {
  await assertSucceeds(updateDoc(doc(admin1(), NEG), {
    permisos: { supervisor: { hacerCuadre: false }, trabajador: { crearClientes: true } },
  }));
  await assertFails(updateDoc(doc(trab(), NEG), {
    permisos: { supervisor: {}, trabajador: {} },
  }));
});
```

(Si `admin1()`/`trab()` no existen como helpers en el archivo, créalos con el patrón `env.authenticatedContext(uid, { rol, negocioId: 'n1' }).firestore()`; `NEG` es `negocios/n1`.)

- [ ] **Step 3: Verificar**

Run: `npm run test:emulator -- rules.emulator`
Expected: PASS (los previos + 2 nuevos). Si el índice compuesto hiciera falta en el emulador, no aplica (el emulador no valida índices); el índice es para producción.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat(admin): índice de usuarios y tests de reglas para gestión del negocio"
```

---

### Task 3: Servicios y hook de usuarios

**Files:**
- Create: `src/features/usuarios/usuariosService.ts`, `src/features/usuarios/useUsuariosNegocio.ts`
- Test: `src/features/usuarios/__tests__/usuariosService.test.ts`

**Interfaces:**
- Consumes: `functions` (`src/lib/firebase.ts`), `useSessionStore`, tipos `Usuario`, `Rol`
- Produces:
  - `crearUsuario(fns: Functions, datos: { email; contrasena; nombre; apellido; telefono; documento; rol: 'supervisor' | 'trabajador'; negocioId: string }): Promise<{ uid: string }>`
  - `editarUsuario(fns: Functions, datos: { uid: string; rol?: 'supervisor' | 'trabajador'; activo?: boolean }): Promise<void>`
  - `useUsuariosNegocio(): { usuarios: Usuario[]; cargando: boolean }` — onSnapshot de `usuarios` `where('negocioId','==', negocioId)`, `orderBy('nombre')`

- [ ] **Step 1: Test que falla — `src/features/usuarios/__tests__/usuariosService.test.ts`**

```ts
import { crearUsuario, editarUsuario } from '../usuariosService';

// El spy debe llevar prefijo `mock` para poder usarse dentro del factory de jest.mock (regla de babel-plugin-jest-hoist).
const mockHttpsCallable = jest.fn();
jest.mock('firebase/functions', () => ({
  httpsCallable: (_fns: unknown, nombre: string) => {
    mockHttpsCallable(nombre);
    return (data: unknown) => Promise.resolve({ data: { uid: 'nuevo', echo: data } });
  },
}));

it('crearUsuario llama la callable crearUsuario y devuelve el uid', async () => {
  const r = await crearUsuario({} as never, { email: 'a@b.com', contrasena: '12345678', nombre: 'A',
    apellido: 'B', telefono: '3', documento: '1', rol: 'trabajador', negocioId: 'n1' });
  expect(mockHttpsCallable).toHaveBeenCalledWith('crearUsuario');
  expect(r.uid).toBe('nuevo');
});

it('editarUsuario llama la callable editarUsuario', async () => {
  await editarUsuario({} as never, { uid: 'u1', activo: false });
  expect(mockHttpsCallable).toHaveBeenCalledWith('editarUsuario');
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- usuariosService` → FAIL

- [ ] **Step 3: Implementar `src/features/usuarios/usuariosService.ts`**

```ts
import { httpsCallable, type Functions } from 'firebase/functions';

export async function crearUsuario(fns: Functions, datos: {
  email: string; contrasena: string; nombre: string; apellido: string;
  telefono: string; documento: string; rol: 'supervisor' | 'trabajador'; negocioId: string;
}): Promise<{ uid: string }> {
  const fn = httpsCallable(fns, 'crearUsuario');
  const r = await fn(datos);
  return r.data as { uid: string };
}

export async function editarUsuario(fns: Functions, datos: {
  uid: string; rol?: 'supervisor' | 'trabajador'; activo?: boolean;
}): Promise<void> {
  const fn = httpsCallable(fns, 'editarUsuario');
  await fn(datos);
}
```

- [ ] **Step 4: Implementar `src/features/usuarios/useUsuariosNegocio.ts`**

```ts
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Usuario } from '../../types/models';

export function useUsuariosNegocio(): { usuarios: Usuario[]; cargando: boolean } {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId) { setUsuarios([]); setCargando(false); return; }
    const q = query(collection(db, 'usuarios'), where('negocioId', '==', negocioId), orderBy('nombre'));
    return onSnapshot(q, (snap) => {
      setUsuarios(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Usuario));
      setCargando(false);
    });
  }, [negocioId]);
  return { usuarios, cargando };
}
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- usuariosService` → PASS. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(usuarios): servicios (crear/editar) y hook de usuarios del negocio"
```

---

### Task 4: Selector, FormRuta y pantalla admin de Rutas

**Files:**
- Create: `src/components/Selector.tsx`, `src/components/FormRuta.tsx`, `app/admin/rutas.tsx`
- Test: `src/components/__tests__/FormRuta.test.tsx`

**Interfaces:**
- Consumes: `useRutas` (Fase 2A), `useUsuariosNegocio` (Task 3), `crearRuta`/`actualizarRuta` (Fase 1 rutasService), `nuevaRutaSchema` (Fase 1), UI
- Produces:
  - `Selector({ etiqueta, valor, opciones, onCambio })` — dropdown simple: `opciones: { valor: string; texto: string }[]`, `valor: string | null`, `onCambio(v: string): void`
  - `FormRuta({ inicial?, usuarios, guardando, onGuardar })` — `onGuardar(datos: { nombre; trabajadorId; supervisorId }, activa: boolean)`; valida con `nuevaRutaSchema`; switch «activa» solo al editar
  - Pantalla `app/admin/rutas.tsx`

- [ ] **Step 1: Test que falla — `src/components/__tests__/FormRuta.test.tsx`**

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormRuta } from '../FormRuta';

const usuarios = [
  { uid: 't1', nombre: 'Carlos', apellido: 'C', rol: 'trabajador' },
  { uid: 's1', nombre: 'Sofía', apellido: 'S', rol: 'supervisor' },
] as never;

it('exige nombre y asignaciones antes de guardar', async () => {
  const onGuardar = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormRuta usuarios={usuarios} guardando={false} onGuardar={onGuardar} />);
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).not.toHaveBeenCalled(); // falta nombre + asignaciones
  await fireEvent.changeText(getByTestId('nombre-ruta'), 'Centro');
  await fireEvent.press(getByTestId('sel-trabajador-t1'));
  await fireEvent.press(getByTestId('sel-supervisor-s1'));
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).toHaveBeenCalledWith(
    expect.objectContaining({ nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }), true);
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- FormRuta` → FAIL

- [ ] **Step 3: Implementar `src/components/Selector.tsx`**

```tsx
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

export function Selector(p: {
  etiqueta: string; valor: string | null;
  opciones: { valor: string; texto: string }[];
  onCambio: (v: string) => void; testIDPrefijo?: string;
}) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{p.etiqueta}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.fila}>
        {p.opciones.map((o) => (
          <Pressable key={o.valor} testID={`${p.testIDPrefijo ?? 'sel'}-${o.valor}`}
            onPress={() => p.onCambio(o.valor)}
            style={[s.chip, p.valor === o.valor && s.chipActivo]}>
            <Text style={[s.chipTexto, p.valor === o.valor && { color: '#fff' }]}>{o.texto}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  fila: { gap: theme.spacing(2) },
  chip: { paddingHorizontal: theme.spacing(3), paddingVertical: theme.spacing(2), borderRadius: theme.radius.sm,
    borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.tarjeta },
  chipActivo: { backgroundColor: theme.colors.primario, borderColor: theme.colors.primario },
  chipTexto: { color: theme.colors.texto, fontWeight: '600', fontSize: theme.fontSize.sm },
});
```

- [ ] **Step 4: Implementar `src/components/FormRuta.tsx`**

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { nuevaRutaSchema } from '../features/rutas/rutasSchema';
import type { Ruta, Usuario } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

export function FormRuta(p: {
  inicial?: Ruta; usuarios: Usuario[]; guardando: boolean;
  onGuardar: (datos: { nombre: string; trabajadorId: string; supervisorId: string }, activa: boolean) => void;
}) {
  const [nombre, setNombre] = useState(p.inicial?.nombre ?? '');
  const [trabajadorId, setTrabajadorId] = useState<string | null>(p.inicial?.trabajadorId ?? null);
  const [supervisorId, setSupervisorId] = useState<string | null>(p.inicial?.supervisorId ?? null);
  const [activa, setActiva] = useState(p.inicial?.activa ?? true);
  const [error, setError] = useState('');

  const opcion = (u: Usuario) => ({ valor: u.uid, texto: `${u.nombre} ${u.apellido}` });
  const trabajadores = p.usuarios.filter((u) => u.rol === 'trabajador').map(opcion);
  const supervisores = p.usuarios.filter((u) => u.rol === 'supervisor').map(opcion);

  function guardar() {
    const r = nuevaRutaSchema.safeParse({ nombre, trabajadorId: trabajadorId ?? '', supervisorId: supervisorId ?? '' });
    if (!r.success) { setError(r.error.issues[0].message); return; }
    setError('');
    p.onGuardar(r.data, activa);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <TextField etiqueta="Nombre de la ruta" testID="nombre-ruta" value={nombre} onChangeText={setNombre} />
      <Selector etiqueta="Trabajador asignado" valor={trabajadorId} opciones={trabajadores}
        onCambio={setTrabajadorId} testIDPrefijo="sel-trabajador" />
      <Selector etiqueta="Supervisor asignado" valor={supervisorId} opciones={supervisores}
        onCambio={setSupervisorId} testIDPrefijo="sel-supervisor" />
      {!!p.inicial && (
        <View style={s.filaActiva}>
          <Text style={{ color: theme.colors.texto }}>Ruta activa</Text>
          <Switch value={activa} onValueChange={setActiva} />
        </View>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo="Guardar" onPress={guardar} cargando={p.guardando} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  filaActiva: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(3) },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
});
```

- [ ] **Step 5: Implementar `app/admin/rutas.tsx`**

```tsx
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { FormRuta } from '../../src/components/FormRuta';
import { actualizarRuta, crearRuta } from '../../src/features/rutas/rutasService';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useUsuariosNegocio } from '../../src/features/usuarios/useUsuariosNegocio';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { Ruta } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function AdminRutas() {
  const usuario = useSessionStore((s) => s.usuario);
  const { rutas } = useRutas();
  const { usuarios } = useUsuariosNegocio();
  const [editando, setEditando] = useState<Ruta | 'nueva' | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!usuario?.negocioId) return null;

  async function guardar(datos: { nombre: string; trabajadorId: string; supervisorId: string }, activa: boolean) {
    setGuardando(true);
    try {
      if (editando === 'nueva') {
        await crearRuta(db, usuario!.negocioId!, datos, usuario!.uid);
      } else if (editando) {
        await actualizarRuta(db, usuario!.negocioId!, editando.id, { ...datos, activa });
      }
      setEditando(null);
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally { setGuardando(false); }
  }

  if (editando) {
    return <FormRuta inicial={editando === 'nueva' ? undefined : editando} usuarios={usuarios}
      guardando={guardando} onGuardar={(d, a) => { void guardar(d, a); }} />;
  }

  return (
    <View style={s.caja}>
      <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => setEditando(item)}>
            <Text style={s.nombre}>{item.nombre}</Text>
            {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={s.vacio}>Sin rutas. Crea la primera.</Text>} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="+ Nueva ruta" onPress={() => setEditando('nueva')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: theme.colors.tarjeta, padding: theme.spacing(4), borderRadius: theme.radius.md,
    marginBottom: theme.spacing(2), borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  vacio: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
```

- [ ] **Step 6: Verificar + commit**

Run: `npm test -- FormRuta` → PASS. `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(admin): pantalla de rutas con selector y formulario de asignación"
```

---

### Task 5: FormUsuario y pantalla admin de Usuarios

**Files:**
- Create: `src/components/FormUsuario.tsx`, `app/admin/usuarios.tsx`
- Test: `src/components/__tests__/FormUsuario.test.tsx`

**Interfaces:**
- Consumes: `useUsuariosNegocio`, `crearUsuario`/`editarUsuario` (usuariosService), `functions`, `useSessionStore`, UI, `Selector`
- Produces:
  - `FormUsuario({ inicial?, guardando, onCrear, onEditar })` — al crear: `onCrear({ email; contrasena; nombre; apellido; telefono; documento; rol })`; al editar (`inicial` presente): solo rol + switch activo → `onEditar({ rol?, activo? })`. Valida campos obligatorios en crear.
  - Pantalla `app/admin/usuarios.tsx`

- [ ] **Step 1: Test que falla — `src/components/__tests__/FormUsuario.test.tsx`**

```tsx
import { fireEvent, render } from '@testing-library/react-native';
import { FormUsuario } from '../FormUsuario';

it('crear: valida obligatorios y entrega datos con rol', async () => {
  const onCrear = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormUsuario guardando={false} onCrear={onCrear} onEditar={jest.fn()} />);
  await fireEvent.press(getByText('Crear usuario'));
  expect(onCrear).not.toHaveBeenCalled();
  await fireEvent.changeText(getByTestId('email'), 'c@d.com');
  await fireEvent.changeText(getByTestId('contrasena'), '12345678');
  await fireEvent.changeText(getByTestId('nombre'), 'Ana');
  await fireEvent.changeText(getByTestId('apellido'), 'Díaz');
  await fireEvent.press(getByTestId('sel-rol-trabajador'));
  await fireEvent.press(getByText('Crear usuario'));
  expect(onCrear).toHaveBeenCalledWith(expect.objectContaining({
    email: 'c@d.com', contrasena: '12345678', nombre: 'Ana', rol: 'trabajador' }));
});

it('editar: solo rol y estado', async () => {
  const onEditar = jest.fn();
  const inicial = { uid: 'u1', nombre: 'Ana', apellido: 'Díaz', rol: 'trabajador', activo: true } as never;
  const { getByText, getByTestId, queryByTestId } = await render(
    <FormUsuario inicial={inicial} guardando={false} onCrear={jest.fn()} onEditar={onEditar} />);
  expect(queryByTestId('email')).toBeNull(); // no se edita el correo
  await fireEvent.press(getByTestId('sel-rol-supervisor'));
  await fireEvent.press(getByText('Guardar cambios'));
  expect(onEditar).toHaveBeenCalledWith(expect.objectContaining({ rol: 'supervisor' }));
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- FormUsuario` → FAIL

- [ ] **Step 3: Implementar `src/components/FormUsuario.tsx`**

```tsx
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { Usuario } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

const ROLES = [{ valor: 'trabajador', texto: 'Trabajador' }, { valor: 'supervisor', texto: 'Supervisor' }];

export function FormUsuario(p: {
  inicial?: Usuario; guardando: boolean;
  onCrear: (d: { email: string; contrasena: string; nombre: string; apellido: string;
    telefono: string; documento: string; rol: 'supervisor' | 'trabajador' }) => void;
  onEditar: (d: { rol?: 'supervisor' | 'trabajador'; activo?: boolean }) => void;
}) {
  const editar = !!p.inicial;
  const [email, setEmail] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [nombre, setNombre] = useState(p.inicial?.nombre ?? '');
  const [apellido, setApellido] = useState(p.inicial?.apellido ?? '');
  const [telefono, setTelefono] = useState('');
  const [documento, setDocumento] = useState('');
  const [rol, setRol] = useState<'supervisor' | 'trabajador'>(
    (p.inicial?.rol as 'supervisor' | 'trabajador') ?? 'trabajador');
  const [activo, setActivo] = useState(p.inicial?.activo ?? true);
  const [error, setError] = useState('');

  function enviar() {
    if (editar) { p.onEditar({ rol, activo }); return; }
    if (!email.trim() || contrasena.length < 8 || !nombre.trim() || !apellido.trim()) {
      setError('Correo, contraseña (mín. 8), nombre y apellido son obligatorios'); return;
    }
    setError('');
    p.onCrear({ email: email.trim(), contrasena, nombre: nombre.trim(), apellido: apellido.trim(),
      telefono: telefono.trim(), documento: documento.trim(), rol });
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      {!editar && (
        <>
          <TextField etiqueta="Correo" testID="email" autoCapitalize="none" keyboardType="email-address"
            value={email} onChangeText={setEmail} />
          <TextField etiqueta="Contraseña (mín. 8)" testID="contrasena" secureTextEntry
            value={contrasena} onChangeText={setContrasena} />
        </>
      )}
      <TextField etiqueta="Nombre" testID="nombre" value={nombre} onChangeText={setNombre} editable={!editar} />
      <TextField etiqueta="Apellido" testID="apellido" value={apellido} onChangeText={setApellido} editable={!editar} />
      {!editar && <TextField etiqueta="Teléfono" testID="telefono" value={telefono} onChangeText={setTelefono} />}
      {!editar && <TextField etiqueta="Documento" testID="documento" value={documento} onChangeText={setDocumento} />}
      <Selector etiqueta="Rol" valor={rol} opciones={ROLES}
        onCambio={(v) => setRol(v as 'supervisor' | 'trabajador')} testIDPrefijo="sel-rol" />
      {editar && (
        <View style={s.fila}>
          <Text style={{ color: theme.colors.texto }}>Usuario activo</Text>
          <Switch value={activo} onValueChange={setActivo} />
        </View>
      )}
      {editar && <Text style={s.aviso}>Si cambias el rol, el usuario debe cerrar sesión y volver a entrar.</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo={editar ? 'Guardar cambios' : 'Crear usuario'} onPress={enviar} cargando={p.guardando} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, fontSize: theme.fontSize.xs, marginBottom: theme.spacing(2) },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
});
```

- [ ] **Step 4: Implementar `app/admin/usuarios.tsx`**

```tsx
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { FormUsuario } from '../../src/components/FormUsuario';
import { crearUsuario, editarUsuario } from '../../src/features/usuarios/usuariosService';
import { useUsuariosNegocio } from '../../src/features/usuarios/useUsuariosNegocio';
import { functions } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { Usuario } from '../../src/types/models';
import { theme } from '../../src/theme';

const ROLES: Record<string, string> = { admin: 'Administrador', supervisor: 'Supervisor', trabajador: 'Trabajador' };

export default function AdminUsuarios() {
  const usuario = useSessionStore((s) => s.usuario);
  const { usuarios } = useUsuariosNegocio();
  const [editando, setEditando] = useState<Usuario | 'nuevo' | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!usuario?.negocioId) return null;

  async function crear(d: {
    email: string; contrasena: string; nombre: string; apellido: string;
    telefono: string; documento: string; rol: 'supervisor' | 'trabajador';
  }) {
    setGuardando(true);
    try { await crearUsuario(functions, { ...d, negocioId: usuario!.negocioId! }); setEditando(null); }
    catch (e) { Alert.alert('No se pudo crear', (e as Error).message); }
    finally { setGuardando(false); }
  }
  async function editar(uid: string, d: { rol?: 'supervisor' | 'trabajador'; activo?: boolean }) {
    setGuardando(true);
    try { await editarUsuario(functions, { uid, ...d }); setEditando(null); }
    catch (e) { Alert.alert('No se pudo guardar', (e as Error).message); }
    finally { setGuardando(false); }
  }

  if (editando) {
    return <FormUsuario inicial={editando === 'nuevo' ? undefined : editando} guardando={guardando}
      onCrear={(d) => { void crear(d); }}
      onEditar={(d) => { if (editando !== 'nuevo') void editar(editando.uid, d); }} />;
  }

  return (
    <View style={s.caja}>
      <FlatList data={usuarios} keyExtractor={(u) => u.uid} contentContainerStyle={{ padding: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => item.rol !== 'admin' && setEditando(item)}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.nombre} {item.apellido}</Text>
              <Text style={s.detalle}>{ROLES[item.rol] ?? item.rol}</Text>
            </View>
            {!item.activo && <Badge texto="INACTIVO" tono="peligro" />}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={s.vacio}>Sin usuarios.</Text>} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="+ Nuevo usuario" onPress={() => setEditando('nuevo')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  vacio: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- FormUsuario` → PASS. `npm test` → verde. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(admin): pantalla de usuarios con crear, editar rol y desactivar"
```

---

### Task 6: Editor de la matriz de permisos

**Files:**
- Create: `src/features/permisos/etiquetas.ts`, `app/admin/permisos.tsx`
- Test: `src/features/permisos/__tests__/etiquetas.test.ts`

**Interfaces:**
- Consumes: `useSessionStore` (negocio), `db`, tipos `PermisosRol`, componentes UI
- Produces:
  - `LLAVES_PERMISOS: (keyof PermisosRol)[]` y `ETIQUETA_PERMISO: Record<keyof PermisosRol, string>` (español)
  - Pantalla `app/admin/permisos.tsx` — carga `negocio.permisos`, toggles por permiso y por rol (supervisor/trabajador), guarda con `updateDoc`

- [ ] **Step 1: Test que falla — `src/features/permisos/__tests__/etiquetas.test.ts`**

```ts
import { ETIQUETA_PERMISO, LLAVES_PERMISOS } from '../etiquetas';

it('cubre las 12 llaves de PermisosRol con etiqueta en español', () => {
  expect(LLAVES_PERMISOS).toHaveLength(12);
  expect(LLAVES_PERMISOS).toEqual(expect.arrayContaining([
    'crearClientes', 'editarClientes', 'crearCreditos', 'refinanciarCreditos',
    'registrarGastos', 'registrarIngresos', 'registrarInversiones', 'registrarRetiros',
    'verSaldoCaja', 'verResumenDiario', 'anularMovimientos', 'hacerCuadre']));
  for (const k of LLAVES_PERMISOS) {
    expect(typeof ETIQUETA_PERMISO[k]).toBe('string');
    expect(ETIQUETA_PERMISO[k].length).toBeGreaterThan(0);
  }
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- etiquetas` → FAIL

- [ ] **Step 3: Implementar `src/features/permisos/etiquetas.ts`**

```ts
import type { PermisosRol } from '../../types/models';

export const LLAVES_PERMISOS: (keyof PermisosRol)[] = [
  'crearClientes', 'editarClientes', 'crearCreditos', 'refinanciarCreditos',
  'registrarGastos', 'registrarIngresos', 'registrarInversiones', 'registrarRetiros',
  'verSaldoCaja', 'verResumenDiario', 'anularMovimientos', 'hacerCuadre',
];

export const ETIQUETA_PERMISO: Record<keyof PermisosRol, string> = {
  crearClientes: 'Crear clientes',
  editarClientes: 'Editar clientes',
  crearCreditos: 'Crear créditos',
  refinanciarCreditos: 'Refinanciar créditos',
  registrarGastos: 'Registrar gastos',
  registrarIngresos: 'Registrar ingresos',
  registrarInversiones: 'Registrar inversiones',
  registrarRetiros: 'Registrar retiros',
  verSaldoCaja: 'Ver saldo de caja',
  verResumenDiario: 'Ver resumen diario',
  anularMovimientos: 'Anular movimientos',
  hacerCuadre: 'Hacer cuadre',
};
```

- [ ] **Step 4: Implementar `app/admin/permisos.tsx`**

```tsx
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ETIQUETA_PERMISO, LLAVES_PERMISOS } from '../../src/features/permisos/etiquetas';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { PermisosRol } from '../../src/types/models';
import { theme } from '../../src/theme';

type Matriz = { supervisor: PermisosRol; trabajador: PermisosRol };

export default function AdminPermisos() {
  const usuario = useSessionStore((s) => s.usuario);
  const [matriz, setMatriz] = useState<Matriz | null>(null);
  const [guardando, setGuardando] = useState(false);
  const negocioId = usuario?.negocioId ?? null;

  useEffect(() => {
    if (!negocioId) return;
    return onSnapshot(doc(db, 'negocios', negocioId), (snap) => {
      const p = snap.data()?.permisos as Matriz | undefined;
      if (p) setMatriz(p);
    });
  }, [negocioId]);

  if (!negocioId || !matriz) return null;

  function alternar(rol: 'supervisor' | 'trabajador', llave: keyof PermisosRol) {
    setMatriz((m) => m && ({ ...m, [rol]: { ...m[rol], [llave]: !m[rol][llave] } }));
  }

  async function guardar() {
    setGuardando(true);
    try { await updateDoc(doc(db, 'negocios', negocioId!), { permisos: matriz }); Alert.alert('Guardado', 'Permisos actualizados'); }
    catch (e) { Alert.alert('No se pudo guardar', (e as Error).message); }
    finally { setGuardando(false); }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}>
      <View style={s.cabecera}>
        <Text style={[s.colPermiso, s.th]}>Permiso</Text>
        <Text style={s.th}>Superv.</Text>
        <Text style={s.th}>Trabaj.</Text>
      </View>
      <Card>
        {LLAVES_PERMISOS.map((llave) => (
          <View key={llave} style={s.fila}>
            <Text style={s.colPermiso}>{ETIQUETA_PERMISO[llave]}</Text>
            <Switch value={matriz.supervisor[llave]} onValueChange={() => alternar('supervisor', llave)} />
            <Switch value={matriz.trabajador[llave]} onValueChange={() => alternar('trabajador', llave)} />
          </View>
        ))}
      </Card>
      <View style={{ marginTop: theme.spacing(4) }}>
        <Button titulo="Guardar permisos" onPress={() => { void guardar(); }} cargando={guardando} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing(2), marginBottom: theme.spacing(2) },
  th: { width: 64, textAlign: 'center', fontSize: theme.fontSize.xs, fontWeight: '700', color: theme.colors.textoSuave },
  colPermiso: { flex: 1, fontSize: theme.fontSize.sm, color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: theme.spacing(2), borderBottomWidth: 1, borderColor: theme.colors.borde },
});
```

- [ ] **Step 5: Verificar + commit**

Run: `npm test -- etiquetas` → PASS. `npm run typecheck` → limpio.

```bash
git add -A
git commit -m "feat(admin): editor de la matriz de permisos por rol"
```

---

### Task 7: Sección Administración en Perfil, guard admin-only y verificación integral

**Files:**
- Create: `app/admin/_layout.tsx`
- Modify: `app/(tabs)/perfil.tsx`
- Test: `app/admin/__tests__/guard.test.tsx`

**Interfaces:**
- Consumes: `useSessionStore`, todas las pantallas de Tasks 4-6
- Produces: navegación admin completa; Perfil con la sección «Administración» solo para admin.

- [ ] **Step 1: Test que falla — `app/admin/__tests__/guard.test.tsx`**

```tsx
import { render } from '@testing-library/react-native';
import AdminLayout from '../_layout';
import { useSessionStore } from '../../../src/stores/sessionStore';

jest.mock('expo-router', () => ({ Stack: ({ children }: never) => children, Redirect: ({ href }: { href: string }) => `REDIRECT:${href}` }));

it('redirige a /(tabs) si no es admin', async () => {
  useSessionStore.setState({ usuario: { rol: 'trabajador', negocioId: 'n1' } as never });
  const { toJSON } = await render(<AdminLayout />);
  expect(JSON.stringify(toJSON())).toContain('REDIRECT:/(tabs)');
});

it('deja pasar al admin', async () => {
  useSessionStore.setState({ usuario: { rol: 'admin', negocioId: 'n1' } as never });
  const { toJSON } = await render(<AdminLayout />);
  expect(JSON.stringify(toJSON() ?? '')).not.toContain('REDIRECT');
});
```

- [ ] **Step 2: Verificar que falla** — Run: `npm test -- guard` → FAIL

- [ ] **Step 3: Implementar `app/admin/_layout.tsx`**

```tsx
import { Redirect, Stack } from 'expo-router';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function AdminLayout() {
  const rol = useSessionStore((s) => s.usuario?.rol);
  if (rol !== 'admin' && rol !== 'superadmin') return <Redirect href="/(tabs)" />;
  return (
    <Stack screenOptions={{ headerShown: true, headerBackTitle: 'Perfil' }}>
      <Stack.Screen name="rutas" options={{ title: 'Rutas' }} />
      <Stack.Screen name="usuarios" options={{ title: 'Usuarios' }} />
      <Stack.Screen name="permisos" options={{ title: 'Permisos' }} />
    </Stack>
  );
}
```

- [ ] **Step 4: Agregar la sección Administración a `app/(tabs)/perfil.tsx`**

Importar `useRouter` de expo-router y `Pressable` de react-native. Después del `<Card>` de datos del usuario y antes del botón «Cerrar sesión», insertar (solo si admin):

```tsx
{usuario.rol === 'admin' && (
  <Card>
    <Text style={s.seccion}>Administración</Text>
    {[
      ['Rutas', '/admin/rutas'], ['Usuarios', '/admin/usuarios'], ['Permisos', '/admin/permisos'],
    ].map(([texto, ruta]) => (
      <Pressable key={ruta} style={s.item} onPress={() => router.push(ruta)}>
        <Text style={s.itemTexto}>{texto}</Text>
        <Text style={s.chevron}>›</Text>
      </Pressable>
    ))}
  </Card>
)}
```

Agregar `const router = useRouter();` al componente y al `StyleSheet` de perfil:

```tsx
  seccion: { fontSize: theme.fontSize.sm, fontWeight: '700', color: theme.colors.textoSuave, marginBottom: theme.spacing(2) },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.spacing(3),
    borderTopWidth: 1, borderColor: theme.colors.borde },
  itemTexto: { fontSize: theme.fontSize.md, color: theme.colors.texto },
  chevron: { fontSize: theme.fontSize.lg, color: theme.colors.textoSuave },
```

- [ ] **Step 5: Verificación integral**

Run (todas):
- `npm test` → verde (unit + componentes, incluye FormRuta, FormUsuario, etiquetas, guard, usuariosService)
- `npm run test:emulator` → verde (reglas nuevas)
- `npm run test:functions:emulator` → verde (editarUsuario)
- `npm run test:triggers` → verde
- `npm run typecheck` y `npm --prefix functions run build` → limpios
- `npx expo export --platform android` → el bundle compila (valida imports/rutas admin)

Arreglar lo que falle antes de cerrar (commit `fix:` aparte).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(admin): sección Administración en Perfil, guard admin-only y verificación integral"
```

---

## Agrupación en fases (para `progress.md`)

- **F1 Backend:** Tasks 1-2 (editarUsuario, índice, reglas)
- **F2 Datos:** Task 3 (servicios, hook)
- **F3 Pantallas:** Tasks 4-6 (rutas, usuarios, permisos)
- **F4 Cierre:** Task 7 (Perfil, guard, verificación)

## Verificación end-to-end de la fase

1. Las 6 suites/gates de la Task 7 en verde.
2. Manual (dispositivo/emulador contra el Firebase real o emuladores): login admin → Perfil → Administración → crear una ruta asignando trabajador+supervisor; crear un usuario trabajador; cambiarle el rol a supervisor (verificar el aviso); desactivarlo y verificar que no puede entrar; abrir Permisos, apagar `hacerCuadre` del trabajador y guardar.
3. Anti-escalada: confirmar (vía intento) que el admin no puede promover a nadie a admin.

## Qué queda para las siguientes sub-fases

- **2B-2:** refinanciar y anular desde la app + UI de alertas del admin.
- **2B-3:** historiales (cuadres, pagos de suscripción) e interfaz de superadmin.


