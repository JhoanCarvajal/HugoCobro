import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
const NEG = 'negocios/n1';
const EN_UN_ANO = Date.now() + 365 * 86400000;

const PERMISOS_BASE = {
  crearClientes: true, editarClientes: true, crearCreditos: false, refinanciarCreditos: false,
  registrarGastos: false, registrarIngresos: true, registrarInversiones: false,
  registrarRetiros: false, verSaldoCaja: false, verResumenDiario: true,
  anularMovimientos: false, hacerCuadre: false,
};

function mov(extra: Record<string, unknown> = {}) {
  return {
    tipo: 'ABONO', rutaId: 'r1', monto: 5000, afectaCaja: true,
    fecha: serverTimestamp(), fechaDia: '2026-07-23', descripcion: '',
    creditoId: 'c1', clienteId: 'cl1', creditoNuevoId: null,
    registradoPor: 'trab1', estado: 'VIGENTE',
    anulaMovimientoId: null, motivoAnulacion: null, creadoEn: serverTimestamp(), ...extra,
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, NEG), {
      nombre: 'Negocio 1', activo: true, activoHasta: new Date(EN_UN_ANO),
      zonaHoraria: 'America/Bogota',
      permisos: { supervisor: { ...PERMISOS_BASE, registrarGastos: true, hacerCuadre: true }, trabajador: PERMISOS_BASE },
      creadoEn: 1, creadoPor: 'sa',
    });
    await setDoc(doc(fs, `${NEG}/rutas/r1`), {
      nombre: 'Ruta 1', trabajadorId: 'trab1', supervisorId: 'sup1',
      activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/clientes/cl1`), {
      rutaId: 'r1', nombre: 'Ana', apellido: 'Diaz', documento: '1', direccionCasa: '',
      direccionNegocio: '', telefono: '', telefono2: null, observacion: '',
      activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1',
    });
    await setDoc(doc(fs, `${NEG}/movimientos/m1`), mov());
  });
});

const trab = () => env.authenticatedContext('trab1', { rol: 'trabajador', negocioId: 'n1' }).firestore();
const ajeno = () => env.authenticatedContext('x9', { rol: 'trabajador', negocioId: 'n2' }).firestore();
const admin1 = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore();

it('trabajador de la ruta crea un ABONO', async () => {
  await assertSucceeds(setDoc(doc(trab(), `${NEG}/movimientos/m2`), mov({ registradoPor: 'trab1' })));
});

it('trabajador sin permiso no crea GASTO; supervisor con permiso sí', async () => {
  await assertFails(setDoc(doc(trab(), `${NEG}/movimientos/m3`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null })));
  const sup = env.authenticatedContext('sup1', { rol: 'supervisor', negocioId: 'n1' }).firestore();
  await assertSucceeds(setDoc(doc(sup, `${NEG}/movimientos/m4`),
    mov({ tipo: 'GASTO', descripcion: 'gasolina', creditoId: null, clienteId: null, registradoPor: 'sup1' })));
});

it('NADIE borra ni edita movimientos (ni el admin)', async () => {
  await assertFails(deleteDoc(doc(admin1(), `${NEG}/movimientos/m1`)));
  await assertFails(updateDoc(doc(admin1(), `${NEG}/movimientos/m1`), { monto: 1 }));
  await assertFails(deleteDoc(doc(trab(), `${NEG}/movimientos/m1`)));
});

it('usuario de otro negocio no lee nada de n1', async () => {
  await assertFails(getDoc(doc(ajeno(), `${NEG}/clientes/cl1`)));
  await assertFails(getDoc(doc(ajeno(), NEG)));
});

it('trabajador que no pertenece a la ruta no crea ABONO en ella', async () => {
  const otro = env.authenticatedContext('otro', { rol: 'trabajador', negocioId: 'n1' }).firestore();
  await assertFails(setDoc(doc(otro, `${NEG}/movimientos/m5`), mov({ registradoPor: 'otro' })));
});

it('negocio con suscripción vencida bloquea lectura (pero permite leer el negocio para mostrar aviso)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) =>
    updateDoc(doc(ctx.firestore(), NEG), { activoHasta: new Date(Date.now() - 1000) }));
  await assertFails(getDoc(doc(trab(), `${NEG}/clientes/cl1`)));
  await assertSucceeds(getDoc(doc(trab(), NEG)));
});

it('superadmin lee todo', async () => {
  const sa = env.authenticatedContext('sa', { rol: 'superadmin', negocioId: null }).firestore();
  await assertSucceeds(getDoc(doc(sa, `${NEG}/clientes/cl1`)));
});
