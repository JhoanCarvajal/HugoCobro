import { render } from '@testing-library/react-native';
import { BannerConexion } from '../BannerConexion';
import { usePendientesStore } from '../../stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);

jest.mock('../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../../features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  usePendientesStore.setState({ pendientes: [] });
});

it('sin conexión muestra el mensaje colapsado, sin contadores', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<BannerConexion />);
  expect(getByText('📴 Sin conexión — las operaciones están deshabilitadas')).toBeTruthy();
  expect(queryByText(/por sincronizar/)).toBeNull();
});

it('con conexión no muestra nada, aunque haya pendientes/fallidos en el store', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm1', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { queryByText } = await render(<BannerConexion />);
  expect(queryByText(/Sin conexión/)).toBeNull();
  expect(queryByText(/NO sincronizados/)).toBeNull();
});
