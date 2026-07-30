import { render } from '@testing-library/react-native';
import { BannerConexion } from '../BannerConexion';
import { usePendientesStore } from '../../stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);

jest.mock('../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../../features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));

const pendiente = (estado: 'PENDIENTE' | 'FALLIDO') => ({
  movId: 'm1', uid: 'u1', tipo: 'GASTO' as const, monto: 100, etiqueta: 'x',
  negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado,
});

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  usePendientesStore.setState({ pendientes: [] });
});

it('con fallidos, muestra el banner rojo con el contador', async () => {
  usePendientesStore.setState({ pendientes: [pendiente('FALLIDO')] });
  const { getByText } = await render(<BannerConexion />);
  expect(getByText('⚠️ 1 movimiento(s) NO sincronizados — revisar en Caja')).toBeTruthy();
});

it('sin conexión y con pendientes en cola, muestra el banner ámbar con el contador', async () => {
  mockUseConectividad.mockReturnValue(false);
  usePendientesStore.setState({ pendientes: [pendiente('PENDIENTE')] });
  const { getByText } = await render(<BannerConexion />);
  expect(getByText('📴 Sin conexión — 1 por sincronizar')).toBeTruthy();
});
