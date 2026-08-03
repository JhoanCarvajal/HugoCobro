import { fireEvent, render, waitFor } from '@testing-library/react-native';
import NuevoCliente from '../nuevo';
import EditarCliente from '../[id]';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseConectividad = jest.fn(() => true);
const mockCrearCliente = jest.fn();
const mockEditarCliente = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();
const mockBack = jest.fn();
const mockUseLocalSearchParams = jest.fn(() => ({ id: 'c1' }));
const mockUseCliente = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: () => mockBack(), push: jest.fn() }),
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/clientes/clientesService', () => ({
  crearCliente: (...args: unknown[]) => mockCrearCliente(...args),
  editarCliente: (...args: unknown[]) => mockEditarCliente(...args),
}));
jest.mock('../../../src/features/clientes/useCliente', () => ({
  useCliente: (...args: unknown[]) => mockUseCliente(...args),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

const mockCliente = {
  id: 'c1', rutaId: 'r1', nombre: 'Juan', apellido: 'Pérez', documento: '123',
  direccionCasa: 'Calle 1', direccionNegocio: '', telefono: '3000000000', telefono2: null,
  observacion: '', activo: true, creditosActivos: 0, creadoEn: 1, creadoPor: 'adm1',
} as never;

async function llenarCamposNuevo(getByTestId: Awaited<ReturnType<typeof render>>['getByTestId']) {
  await fireEvent.changeText(getByTestId('nombre'), 'Juan');
  await fireEvent.changeText(getByTestId('apellido'), 'Pérez');
  await fireEvent.changeText(getByTestId('documento'), '123');
  await fireEvent.changeText(getByTestId('direccionCasa'), 'Calle 1');
  await fireEvent.changeText(getByTestId('telefono'), '3000000000');
}

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockCrearCliente.mockReset();
  mockEditarCliente.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  mockBack.mockReset();
  mockUseLocalSearchParams.mockReturnValue({ id: 'c1' });
  mockUseCliente.mockReset();
  mockUseCliente.mockReturnValue({ cliente: mockCliente, cargando: false });
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
  });
});

it('cliente/nuevo: éxito muestra toast.exito(\'Cliente guardado\') y navega atrás', async () => {
  mockCrearCliente.mockResolvedValue(undefined);
  const { getByTestId, getByText } = await render(<NuevoCliente />);
  await llenarCamposNuevo(getByTestId);
  await fireEvent.press(getByText('Guardar'));
  await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Cliente guardado'));
  expect(mockBack).toHaveBeenCalled();
  expect(mockToastError).not.toHaveBeenCalled();
});

it('cliente/nuevo: error muestra toast.error(msg) y NO navega', async () => {
  const rechazado = Promise.reject(new Error('documento duplicado'));
  rechazado.catch(() => {});
  mockCrearCliente.mockReturnValue(rechazado);
  const { getByTestId, getByText } = await render(<NuevoCliente />);
  await llenarCamposNuevo(getByTestId);
  await fireEvent.press(getByText('Guardar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('documento duplicado'));
  expect(mockBack).not.toHaveBeenCalled();
});

it('cliente/[id]: éxito muestra toast.exito(\'Cliente actualizado\') y navega atrás', async () => {
  mockEditarCliente.mockResolvedValue(undefined);
  const { getByText } = await render(<EditarCliente />);
  await fireEvent.press(getByText('Guardar'));
  await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Cliente actualizado'));
  expect(mockBack).toHaveBeenCalled();
  expect(mockToastError).not.toHaveBeenCalled();
});

it('cliente/[id]: error muestra toast.error(msg) y NO navega', async () => {
  const rechazado = Promise.reject(new Error('sin conexión con el servidor'));
  rechazado.catch(() => {});
  mockEditarCliente.mockReturnValue(rechazado);
  const { getByText } = await render(<EditarCliente />);
  await fireEvent.press(getByText('Guardar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('sin conexión con el servidor'));
  expect(mockBack).not.toHaveBeenCalled();
});
