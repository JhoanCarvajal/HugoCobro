import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Caja from '../caja';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarMovimientoCaja = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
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
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarMovimientoCaja.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('sin conexión deshabilita Gasto e Ingreso y no encola', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  expect(queryByText('Registrar gasto')).toBeNull();
  await fireEvent.press(getByText('Ingreso'));
  expect(queryByText('Registrar ingreso')).toBeNull();
  expect(mockEncolarMovimientoCaja).not.toHaveBeenCalled();
});

it('con conexión, registrar GASTO mantiene el modal hasta el commit y luego lo cierra con toast', async () => {
  let resolver!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  const { getByText, getByTestId, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(mockEncolarMovimientoCaja).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'GASTO', monto: 5000 }));
  expect(queryByText('Registrar gasto')).not.toBeNull(); // modal SIGUE abierto durante el await
  resolver();
  await waitFor(() => expect(queryByText('Registrar gasto')).toBeNull()); // se cierra tras el éxito
  expect(mockToastExito).toHaveBeenCalled();
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, si el commit es rechazado, muestra toast.error y no cierra el modal', async () => {
  const rechazado = Promise.reject(new Error('saldo insuficiente en el servidor'));
  rechazado.catch(() => {});
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm2', confirmado: rechazado });
  const { getByText, getByTestId, queryByText } = await render(<Caja />);
  await fireEvent.press(getByText('Ingreso'));
  await fireEvent.changeText(getByTestId('descripcion'), 'venta');
  await fireEvent.changeText(getByTestId('money-input'), '3000');
  await fireEvent.press(getByText('Registrar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('saldo insuficiente en el servidor'));
  expect(queryByText('Registrar ingreso')).not.toBeNull(); // NO se cierra en error
});

it('con el flag en false, un FALLIDO forzado en el store no muestra la tarjeta ni el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'm9', uid: 'u1', tipo: 'GASTO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: null, capturadoEn: 1, estado: 'FALLIDO' }],
  });
  const { queryByText } = await render(<Caja />);
  expect(queryByText(/NO se sincronizó/)).toBeNull();
  expect(queryByText(/por sincronizar/)).toBeNull();
});

it('durante el envío, Inversión y Retiro también quedan deshabilitados', async () => {
  let resolver!: () => void;
  mockEncolarMovimientoCaja.mockReturnValue({ movId: 'm1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  const { getByText, getByTestId } = await render(<Caja />);
  await fireEvent.press(getByText('Gasto'));
  await fireEvent.changeText(getByTestId('descripcion'), 'combustible');
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  await fireEvent.press(getByText('Registrar'));
  expect(getByText('Inversión')).toBeDisabled();
  expect(getByText('Retiro')).toBeDisabled();
  resolver();
  await waitFor(() => expect(getByText('Inversión')).not.toBeDisabled());
});
