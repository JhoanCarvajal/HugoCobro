# Diseño — Fase 2B-1: Gestión del negocio (admin)

**Fecha:** 2026-07-28
**Estado:** Aprobado en brainstorming, pendiente de revisión final del spec
**Base:** Fases 1 y 2A en `main`; app en producción (proyecto `hugocobro-42dce`) con las 5 Cloud Functions + el trigger desplegados (Blaze).

## 1. Contexto y alcance

Hoy el admin no puede gestionar su negocio desde la app: crear rutas y usuarios se hace por script (`scripts/bootstrap-negocio.mjs`). La Fase 2B-1 lleva esa gestión a la app: **rutas, usuarios y matriz de permisos**, exclusivo del admin. Es la primera de tres sub-fases de administración; quedan fuera (2B-2 y 2B-3): refinanciar/anular, UI de alertas, historiales y superadmin.

## 2. Decisiones (del brainstorming)

| Decisión | Elección |
|---|---|
| Acceso | Solo el **admin** del negocio |
| Ubicación UI | Pestaña **Perfil → sección «Administración»** → Rutas / Usuarios / Permisos |
| Gestión de usuarios | Crear + editar (rol) + desactivar |
| Backend de edición | Una Cloud Function nueva **`editarUsuario`** (rol + estado); crear usa la `crearUsuario` existente |
| Rutas y permisos | Cliente puro (las reglas ya autorizan al admin) |

## 3. Backend — Cloud Function `editarUsuario`

Nueva callable, misma estructura que las de Fase 1 (`handlers/usuarios.ts`, wrapper en `index.ts`).

`editarUsuarioImpl(deps: { db, auth }, data: { uid: string; rol?: 'supervisor' | 'trabajador'; activo?: boolean }, caller: Caller): Promise<void>`

Reglas de negocio (anti-escalada):
- Solo `caller.rol === 'admin'` (o superadmin); el objetivo debe pertenecer al **mismo negocio** que el admin.
- El objetivo debe ser `supervisor` o `trabajador` — **no** se puede editar a otro admin ni a un superadmin, ni promover a `admin`/`superadmin`, ni el admin editarse a sí mismo.
- Si viene `rol`: `auth.setCustomUserClaims(uid, { rol, negocioId })` + actualiza `usuarios/{uid}.rol`. (El usuario afectado debe **reautenticarse** para que el nuevo rol aplique — se avisa en la UI.)
- Si viene `activo`: `auth.updateUser(uid, { disabled: !activo })` + actualiza `usuarios/{uid}.activo`. Deshabilitar en Auth impide nuevos inicios de sesión y la renovación del token; una sesión ya abierta se corta al renovar el token o al reabrir la app (`useAuth`/`cargarPerfil` verifica `activo`), igual que el bloqueo por suscripción. No es un corte instantáneo de una sesión viva.
- Reutiliza el helper `caller()`/`ejecutar()` de `index.ts`.

**Duplicación controlada de lógica:** ninguna fórmula nueva; solo orquestación de Auth + Firestore.

## 4. Pantallas (en `app/admin/`, accesibles desde Perfil, guard admin-only)

Perfil (`app/(tabs)/perfil.tsx`) gana una sección «Administración» (visible solo si `usuario.rol === 'admin'`) con tres accesos que navegan a:

1. **`app/admin/rutas.tsx`** — lista de rutas (`useRutas`); botón «+ Nueva ruta» y tocar una ruta para editar. Formulario `FormRuta` (nuevo): nombre + selector de trabajador y de supervisor (de `useUsuariosNegocio`), y switch activa. Usa `crearRuta`/`actualizarRuta` (Fase 1). Valida con `nuevaRutaSchema` (ya existe).
2. **`app/admin/usuarios.tsx`** — lista de usuarios del negocio (`useUsuariosNegocio`); «+ Nuevo usuario» y tocar para editar. Formulario `FormUsuario` (nuevo): al crear pide correo, contraseña, nombre, apellido, teléfono, documento, rol (supervisor/trabajador); al editar solo rol + switch activo (correo/contraseña no editables aquí). Usa `crearUsuario`/`editarUsuario` (CF). Aviso al cambiar rol: «El usuario debe cerrar sesión y volver a entrar para que aplique».
3. **`app/admin/permisos.tsx`** — editor de la matriz: dos columnas (Supervisor, Trabajador), un interruptor por cada llave de `PermisosRol` (`crearClientes`, `editarClientes`, `crearCreditos`, `refinanciarCreditos`, `registrarGastos`, `registrarIngresos`, `registrarInversiones`, `registrarRetiros`, `verSaldoCaja`, `verResumenDiario`, `anularMovimientos`, `hacerCuadre`). Carga `negocio.permisos`, el admin ajusta y guarda con `updateDoc(negocio, { permisos })` (las reglas ya permiten al admin actualizar `permisos`).

Guard: las rutas `app/admin/*` verifican `usuario.rol === 'admin'` (si no, redirigen/ocultan). Las etiquetas de permisos se muestran en español legible (mapa etiqueta→llave).

## 5. Datos y servicios

- **`useUsuariosNegocio(): { usuarios, cargando }`** (nuevo hook) — `onSnapshot` de la colección raíz `usuarios` con `where('negocioId','==', negocioId)`, `orderBy('nombre')`. Las reglas ya permiten al admin leer los usuarios de su negocio.
- **`usuariosService`** (cliente, nuevo) — `crearUsuario(fns, datos)` y `editarUsuario(fns, {uid, rol?, activo?})` como wrappers de `httpsCallable`.
- Reutiliza `useRutas`, `crearRuta`, `actualizarRuta` (Fase 1) y `useSessionStore`.
- Componentes UI reutilizados: `Button`, `TextField`, `Card`, `Badge`, `FormCliente`-style patterns. Selector desplegable simple (nuevo `Selector`/picker) para asignar usuarios a rutas.

## 6. Seguridad

- `editarUsuario` valida autorización server-side (admin, mismo negocio, objetivo supervisor/trabajador, anti-escalada, no auto-edición).
- Las reglas de `negocios` ya restringen la actualización de `permisos` al admin vigente (`adminVigente` + `hasOnly(['nombre','zonaHoraria','permisos'])`).
- Las reglas de `rutas` ya permiten create/update al admin vigente.
- La lectura de `usuarios` por el admin de su negocio ya está permitida.
- El guard de UI (admin-only) es una capa de conveniencia; la seguridad real la imponen las reglas y la CF.

## 7. Testing

- **Emulador (functions):** `editarUsuario` — admin cambia rol (claims + doc), desactiva (Auth disabled + doc), anti-escalada (rechaza promover a admin, editar a otro admin, auto-editarse, editar usuario de otro negocio).
- **Emulador (reglas):** admin lee `usuarios` de su negocio (y no de otro); admin actualiza `negocio.permisos`; trabajador/supervisor NO pueden leer la lista de usuarios ni editar permisos.
- **Componentes:** `FormRuta` (validación + selección de usuarios), `FormUsuario` (crear vs editar, validación), editor de permisos (toggles cargan y guardan el estado correcto), guard admin-only.
- Suites existentes verdes; índice `(negocioId, nombre)` agregado a `firestore.indexes.json`.

## 8. Índices

- Nuevo: `usuarios (negocioId ASC, nombre ASC)` para el listado ordenado de `useUsuariosNegocio`.

## 9. Checklist contra el alcance

- [x] Acceso solo admin, dentro de Perfil (§4)
- [x] CRUD de rutas con asignación de trabajador/supervisor (§4.1)
- [x] Crear/editar/desactivar usuarios (§3, §4.2)
- [x] Editor de matriz de permisos (§4.3)
- [x] Anti-escalada de privilegios en `editarUsuario` (§3, §6)
- [x] Índice para listar usuarios (§8)
