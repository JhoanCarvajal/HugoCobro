import { fireEvent, render, waitFor } from '@testing-library/react-native';
import NuevoCredito from '../nuevo';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseConectividad = jest.fn(() => true);
const mockCrearCredito = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();
const mockBack = jest.fn();
const mockUseLocalSearchParams = jest.fn(() => ({ clienteId: 'c1', nombre: 'Juan' }));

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
jest.mock('../../../src/features/creditos/creditosService', () => ({
  crearCredito: (...args: unknown[]) => mockCrearCredito(...args),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

async function llenarYEnviar(getByTestId: Awaited<ReturnType<typeof render>>['getByTestId'], getByText: Awaited<ReturnType<typeof render>>['getByText']) {
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Crear crédito'));
}

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockCrearCredito.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  mockBack.mockReset();
  mockUseLocalSearchParams.mockReturnValue({ clienteId: 'c1', nombre: 'Juan' });
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('crédito/nuevo: éxito muestra toast.exito(\'Crédito creado\') y navega atrás', async () => {
  mockCrearCredito.mockResolvedValue(undefined);
  const { getByTestId, getByText } = await render(<NuevoCredito />);
  await llenarYEnviar(getByTestId, getByText);
  await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Crédito creado'));
  expect(mockBack).toHaveBeenCalled();
  expect(mockToastError).not.toHaveBeenCalled();
});

it('crédito/nuevo: error muestra toast.error(msg) y NO navega', async () => {
  const rechazado = Promise.reject(new Error('La caja no tiene saldo para este préstamo'));
  rechazado.catch(() => {});
  mockCrearCredito.mockReturnValue(rechazado);
  const { getByTestId, getByText } = await render(<NuevoCredito />);
  await llenarYEnviar(getByTestId, getByText);
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('La caja no tiene saldo para este préstamo'));
  expect(mockBack).not.toHaveBeenCalled();
});
