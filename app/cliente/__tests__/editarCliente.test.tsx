import { render } from '@testing-library/react-native';
import EditarCliente from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseCliente = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'cl1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {} }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../src/features/clientes/useCliente', () => ({ useCliente: () => mockUseCliente() }));

const mockCliente = {
  id: 'cl1', nombre: 'Ana', apellido: 'Gómez', rutaId: 'rX', activo: true,
  creditosActivos: 0, creadoEn: 1, creadoPor: 'a',
} as never;

beforeEach(() => {
  mockUseCliente.mockReset();
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('cliente inexistente muestra "Volver" en vez de pantalla en blanco', async () => {
  mockUseCliente.mockReturnValue({ cliente: null, cargando: false });
  const { getByText } = await render(<EditarCliente />);
  expect(getByText('No se encontró el cliente.')).toBeTruthy();
  expect(getByText('Volver')).toBeTruthy();
});

it('renderiza el cliente aunque no esté en la ruta seleccionada', async () => {
  mockUseCliente.mockReturnValue({ cliente: mockCliente, cargando: false });
  const { getByText } = await render(<EditarCliente />);
  expect(getByText('+ Nuevo crédito para este cliente')).toBeTruthy();
});
