# HugoCobro

App móvil de cobros de microcréditos por rutas (multi-negocio). Expo/RN + Firebase.

## Desarrollo

- `npm start` — Expo dev server
- `npm test` — tests unitarios
- `npm run test:emulator` — integración app contra emuladores (auth+firestore)
- `npm run test:functions:emulator` — integración de Cloud Functions
- `npm run typecheck` — TypeScript

### Requisitos del entorno

- Node 20+ y JDK **21+** para los emuladores (`firebase-tools` 15 lo exige).
  En macOS con Homebrew: `brew install openjdk` y antepón a los comandos de emulador:
  `JAVA_HOME=/opt/homebrew/opt/openjdk PATH="/opt/homebrew/opt/openjdk/bin:$PATH"`
- Instalación de dependencias: `npm install --legacy-peer-deps` (conflicto de peers
  conocido de expo-router con react 19).

## Bootstrap de un entorno nuevo (orden obligatorio)

1. `node scripts/superadmin.mjs crear-superadmin <email> <clave>`
2. `node scripts/superadmin.mjs crear-negocio "<nombre>"` → copia el id
3. `node scripts/superadmin.mjs crear-admin <negocioId> <email> <clave> <nombre> <apellido>`
4. El admin entra a la app y crea supervisores/trabajadores/rutas.
5. Mensualidad: `node scripts/superadmin.mjs activar <negocioId> <monto> [dias] [referencia]`

Contra emulador, exportar antes: `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085`,
`FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `GCLOUD_PROJECT=demo-hugocobro`.
En producción: `GOOGLE_APPLICATION_CREDENTIALS=<service-account.json>`.

NOTA: si cambias el rol de un usuario, sus claims cambian; el usuario debe
cerrar sesión y volver a entrar para que el token se refresque.

Antes de pasar a producción: `firebase deploy --only firestore:rules,firestore:indexes`
(el emulador NO valida índices compuestos — sin el deploy, varias consultas fallarán
con FAILED_PRECONDITION).

## Documentación

- Spec del esquema: `docs/superpowers/specs/2026-07-23-esquema-bd-cobros-design.md`
- Stack y convenciones: `docs/TECH_STACK.md`
- Planes: `docs/superpowers/plans/`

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
