// Diseño §4.4: si una suscripción realtime (onSnapshot) falla, se muestra un toast.error
// discreto y la pantalla sale del estado de carga (no queda colgada) en vez de romperse.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRutas } from '../rutas/useRutas';
import { useResumenDia } from '../movimientos/useResumenDia';
import { useAlertas } from '../alertas/useAlertas';
import { useUsuariosNegocio } from '../usuarios/useUsuariosNegocio';
import { useCreditosRuta } from '../creditos/useCreditosRuta';
import { useCredito } from '../creditos/useCredito';
import { useClientesRuta } from '../clientes/useClientesRuta';
import { useCliente } from '../clientes/useCliente';
import { useMovimientosDia } from '../movimientos/useMovimientosDia';
import { observarCuadreVigente } from '../cuadres/cuadresService';
import { useSessionStore } from '../../stores/sessionStore';
import type { Usuario } from '../../types/models';

const MENSAJE = 'No se pudieron cargar los datos en tiempo real';

const mockToastError = jest.fn();
jest.mock('../../stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: jest.fn(), info: jest.fn() },
}));

jest.mock('../../lib/firebase', () => ({ db: {} }));

type OnErrorFn = (e: Error) => void;
let mockOnErrorCallbacks: OnErrorFn[] = [];

// Mock completo (no jest.requireActual): las funciones reales de firebase/firestore validan
// que `db` sea una instancia real de Firestore y lanzarían con el `db: {}` de arriba.
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(() => ({})),
  doc: jest.fn(() => ({})),
  query: jest.fn(() => ({})),
  where: jest.fn(() => ({})),
  or: jest.fn(() => ({})),
  orderBy: jest.fn(() => ({})),
  limit: jest.fn(() => ({})),
  getDocs: jest.fn(() => Promise.resolve({ empty: true, docs: [] })),
  onSnapshot: jest.fn((_ref: unknown, _onNext: unknown, onError: OnErrorFn) => {
    mockOnErrorCallbacks.push(onError);
    return () => {};
  }),
}));

const usuario = (rol: Usuario['rol'] = 'admin'): Usuario => ({
  uid: 'u1',
  nombre: 'A',
  apellido: 'B',
  telefono: '',
  documento: '',
  rol,
  negocioId: 'n1',
  activo: true,
  creadoEn: 0,
  creadoPor: 'u1',
});

beforeEach(() => {
  mockOnErrorCallbacks = [];
  mockToastError.mockClear();
  useSessionStore.setState({ usuario: usuario() });
});

const ultimoOnError = () => mockOnErrorCallbacks[mockOnErrorCallbacks.length - 1];

it('useRutas: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useRutas());
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useResumenDia: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useResumenDia('r1', '2024-01-01'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useAlertas: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useAlertas());
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useUsuariosNegocio: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useUsuariosNegocio());
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('cuadresService.observarCuadreVigente: si la suscripción falla, emite toast.error', () => {
  const cb = jest.fn();
  observarCuadreVigente({} as never, 'n1', 'r1', '2024-01-01', cb);
  ultimoOnError()(new Error('permiso denegado'));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
});

it('useCreditosRuta: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useCreditosRuta('r1'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useClientesRuta: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useClientesRuta('r1', 'todos'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useMovimientosDia: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useMovimientosDia('r1', '2024-01-01'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useCredito: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useCredito('c1'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});

it('useCliente: si la suscripción falla, emite toast.error y deja cargando=false', async () => {
  const { result } = await renderHook(() => useCliente('cl1'));
  await waitFor(() => expect(ultimoOnError()).toBeDefined());
  await act(async () => ultimoOnError()(new Error('permiso denegado')));
  expect(mockToastError).toHaveBeenCalledWith(MENSAJE);
  expect(result.current.cargando).toBe(false);
});
