import { render } from '@testing-library/react-native';
import Rutas from '../rutas';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseRutas = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => mockUseRutas(),
}));

beforeEach(() => {
  mockUseRutas.mockReset();
  useRutaStore.setState({ ruta: null });
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('Rutas (tab)', () => {
  it('muestra CargandoPantalla mientras carga el primer snapshot', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: true });
    const { getByTestId, queryByTestId } = await render(<Rutas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
    expect(queryByTestId('empty-state')).toBeNull();
  });

  it('muestra EmptyState cuando no hay rutas', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByTestId } = await render(<Rutas />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });

  it('muestra el header "Rutas"', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByText } = await render(<Rutas />);
    expect(getByText('Rutas')).toBeTruthy();
  });
});
