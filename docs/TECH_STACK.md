# Stack tecnológico — HugoCobro

Modelo de referencia: proyecto HugoBox (`~/Documents/cuentas_damian`), adaptado a multi-tenant.

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Expo SDK 57 + React Native 0.86 + React 19, TypeScript estricto |
| Navegación | expo-router (file-based): grupos `(auth)` y `(tabs)`, guard de sesión en `app/_layout.tsx` |
| Backend | Firebase Web SDK 12 (no `@react-native-firebase`): Auth email/contraseña + Firestore (long-polling) + Cloud Functions |
| Estado | Zustand 5 — solo store de sesión; datos de dominio en hooks con `onSnapshot` (Firestore = fuente de verdad) |
| Formularios | react-hook-form 7 + Zod 4 (tipos con `z.infer`) |
| UI | Componentes propios + tokens centralizados en `src/theme.ts` (sin librería de UI) |
| Testing | Jest 29 / jest-expo + Testing Library; integración contra emuladores (`firebase emulators:exec`); reglas con `@firebase/rules-unit-testing` |
| Build | EAS: APK dev/preview, AAB producción con auto-increment |

## Arquitectura

Features verticales: `src/features/<feature>/{<feature>Service.ts, <feature>Schema.ts, use<Feature>.ts}`.

- Los **services** acceden a Firestore y no importan React.
- Los **hooks** consumen services + store y exponen datos reactivos.
- Las **pantallas** (`app/`) consumen hooks; nunca llaman a Firestore directo.
- Operaciones privilegiadas o multi-documento → **Cloud Functions**: `crearUsuario`, `anularMovimiento`, `refinanciarCredito`, `cerrarCuadre`, `activarNegocio`.

## Convenciones

- **Montos en pesos colombianos enteros** (sin decimales ni centavos).
- Escrituras con `writeBatch`/transacciones + `FieldValue.increment` para mantener agregados (`saldoActual`, `resumenesDiarios`) en la misma operación que el movimiento.
- Los movimientos **nunca se borran**: corrección = anulación + movimiento nuevo (ver spec).
- Seguridad multi-tenant con custom claims `{ rol, negocioId }` + matriz de permisos + suscripción vigente; los tests de reglas contra emulador son obligatorios.
- TDD por tarea; mínimo un commit por tarea; Conventional Commits en español (`feat(scope):`, `fix(scope):`, `docs(spec):`).
- El spec se commitea antes que la implementación.

## Esquema de datos

Ver `docs/superpowers/specs/2026-07-23-esquema-bd-cobros-design.md` (colecciones, invariante contable, flujos y seguridad).
