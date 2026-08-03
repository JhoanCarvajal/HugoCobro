import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Caja from '../caja';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarMovimientoCaja = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => ({ rutas: [mockRuta], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/useMovimientosDia', () => ({
  useMovimientosDia: () => ({ movimientos: [], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarMovimientoCaja: (...args: unknown[]) => mockEncolarMovimientoCaja(...args),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarMovimientoCaja.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('con el flag en true, GASTO preserva el camino offline: agrega, encola y retira al confirmar', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({
    movId: 'm1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(usePendientesStore.getState().pendientes).toEqual([
    expect.objectContaining({ movId: 'm1', tipo: 'GASTO', estado: 'PENDIENTE' }),
  ]);
  resolverConfirmado();
  await waitFor(() => expect(usePendientesStore.getState().pendientes).toHaveLength(0));
});

it('con el flag en true, Gasto sigue habilitado sin conexión (permite encolar offline)', async () => {
  mockUseConectividad.mockReturnValue(false);
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm3', confirmado: new Promise<void>(() => {}) });
  const { getByText, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  expect(queryByText('Registrar gasto')).toBeTruthy();
});

it('con el flag en true, un FALLIDO en el store muestra la tarjeta y el botón Reintentar', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm9', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'Registrar gasto: x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { getByText } = await render(<Caja />);
  expect(getByText(/NO se sincronizó/)).toBeTruthy();
  expect(getByText('Reintentar')).toBeTruthy();
});
