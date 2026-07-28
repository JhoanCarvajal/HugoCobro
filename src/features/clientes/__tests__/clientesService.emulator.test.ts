import {
  assertFails, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc } from 'firebase/firestore';
import { crearCliente, editarCliente, listarClientes } from '../clientesService';
import { crearRuta, listarRutas } from '../../rutas/rutasService';

let env: RulesTestEnvironment;
const PERMISOS = {
  crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: false,
  registrarGastos: true, registrarIngresos: true, registrarInversiones: false, registrarRetiros: false,
  verSaldoCaja: true, verResumenDiario: true, anularMovimientos: false, hacerCuadre: false,
};
const CLIENTE = {
  nombre: 'Ana', apellido: 'Diaz', documento: '111', direccionCasa: 'Cll 1',
  direccionNegocio: 'Cra 2', telefono: '300', telefono2: null, observacion: '',
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hugocobro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'negocios/n1'), { nombre: 'N1', activo: true,
      activoHasta: new Date(Date.now() + 86400000), zonaHoraria: 'America/Bogota',
      permisos: { supervisor: PERMISOS, trabajador: PERMISOS }, creadoEn: 1, creadoPor: 'sa' });
  });
});

const adminDb = () => env.authenticatedContext('adm1', { rol: 'admin', negocioId: 'n1' }).firestore() as never;
const trabDb = () => env.authenticatedContext('t1', { rol: 'trabajador', negocioId: 'n1' }).firestore() as never;

it('admin crea ruta; el trabajador solo lista la suya', async () => {
  const r1 = await crearRuta(adminDb(), 'n1', { nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }, 'adm1');
  await crearRuta(adminDb(), 'n1', { nombre: 'Norte', trabajadorId: 't2', supervisorId: 's1' }, 'adm1');
  expect((await listarRutas(adminDb(), 'n1', { uid: 'adm1', rol: 'admin' })).length).toBe(2);
  const mias = await listarRutas(trabDb(), 'n1', { uid: 't1', rol: 'trabajador' });
  expect(mias.map((r) => r.id)).toEqual([r1]);
});

it('crear/editar/listar clientes con filtros', async () => {
  const rutaId = await crearRuta(adminDb(), 'n1', { nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }, 'adm1');
  const c1 = await crearCliente(trabDb(), 'n1', rutaId, CLIENTE, 't1');
  const c2 = await crearCliente(trabDb(), 'n1', rutaId, { ...CLIENTE, nombre: 'Beto', documento: '222' }, 't1');
  await editarCliente(trabDb(), 'n1', c2, { activo: false });
  expect((await listarClientes(trabDb(), 'n1', rutaId, 'todos')).length).toBe(2);
  const activos = await listarClientes(trabDb(), 'n1', rutaId, 'activos');
  expect(activos.map((c) => c.id)).toEqual([c1]);
  expect((await listarClientes(trabDb(), 'n1', rutaId, 'conCredito')).length).toBe(0);
});

it('las reglas frenan a un trabajador creando cliente en ruta ajena', async () => {
  const rutaAjena = await crearRuta(adminDb(), 'n1', { nombre: 'Norte', trabajadorId: 't2', supervisorId: 's2' }, 'adm1');
  await assertFails(crearCliente(trabDb(), 'n1', rutaAjena, CLIENTE, 't1') as never);
});
