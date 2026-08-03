import { render } from '@testing-library/react-native';
import Cobros from '../index';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockCreditos = jest.fn(() => ({ creditos: [], cargando: false }));
const mockClientes = jest.fn(() => ({ clientes: [], cargando: false }));

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/creditos/useCreditosRuta', () => ({ useCreditosRuta: () => mockCreditos() }));
jest.mock('../../../src/features/clientes/useClientesRuta', () => ({ useClientesRuta: () => mockClientes() }));

beforeEach(() => {
  mockCreditos.mockReturnValue({ creditos: [], cargando: false });
  mockClientes.mockReturnValue({ clientes: [], cargando: false });
  useRutaStore.setState({ ruta: { id: 'r1', nombre: 'Ruta 1' } } as never);
  useSessionStore.setState({ negocio: { zonaHoraria: 'America/Bogota' } } as never);
});

it('muestra spinner mientras cargan los créditos', async () => {
  mockCreditos.mockReturnValue({ creditos: [], cargando: true });
  const { getByTestId } = await render(<Cobros />);
  expect(getByTestId('cargando-pantalla')).toBeTruthy();
});

it('muestra EmptyState cuando no hay créditos y ya cargó', async () => {
  const { getByText } = await render(<Cobros />);
  expect(getByText('Sin créditos activos')).toBeTruthy();
});

it('sin ruta seleccionada muestra el EmptyState de ruta', async () => {
  useRutaStore.setState({ ruta: null } as never);
  const { getByText } = await render(<Cobros />);
  expect(getByText(/Selecciona una ruta/)).toBeTruthy();
});
