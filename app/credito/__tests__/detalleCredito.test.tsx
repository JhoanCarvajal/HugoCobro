import { fireEvent, render, waitFor } from '@testing-library/react-native';
import DetalleCredito from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarAbono = jest.fn();
const mockListarAbonosDeCredito = jest.fn((..._args: unknown[]) => Promise.resolve([]));
const mockAnularMovimiento = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({
  useConectividad: () => mockUseConectividad(),
}));
jest.mock('../../../src/features/creditos/useCredito', () => ({
  useCredito: () => ({ credito: mockCredito, cargando: false }),
}));
jest.mock('../../../src/features/movimientos/movimientosService', () => ({
  encolarAbono: (...args: unknown[]) => mockEncolarAbono(...args),
  listarAbonosDeCredito: (...args: unknown[]) => mockListarAbonosDeCredito(...args),
}));
jest.mock('../../../src/features/operaciones/operacionesService', () => ({
  anularMovimiento: (...args: unknown[]) => mockAnularMovimiento(...args),
  refinanciarCredito: jest.fn(),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockCredito = {
  id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana', montoPrestado: 100000,
  interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000, tipoCobro: 'DIARIO',
  fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '', estado: 'ACTIVO',
  totalAbonado: 0, saldoPendiente: 100000, refinanciaDeId: null, saldoTransferido: null,
  dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
} as never;

const mockAbono = {
  id: 'm1', negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', clienteId: 'cl1',
  tipo: 'ABONO', monto: 5000, fecha: 1, fechaDia: '2026-07-15', descripcion: '',
  registradoPor: 'u1', estado: 'VIGENTE', anulaMovimientoId: null, creadoEn: 1,
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarAbono.mockReset();
  mockListarAbonosDeCredito.mockClear();
  mockAnularMovimiento.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('sin conexión no permite abonar', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  expect(queryByText('Cobrar a Ana')).toBeNull();
  expect(mockEncolarAbono).not.toHaveBeenCalled();
});

it('con conexión, cobrar mantiene el modal hasta el commit y luego cierra con toast', async () => {
  let resolver!: () => void;
  mockEncolarAbono.mockReturnValue({ movId: 'a1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  mockListarAbonosDeCredito.mockResolvedValue([]);
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar')); // botón del modal
  expect(mockEncolarAbono).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ monto: 5000 }));
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
  expect(queryByText('Cobrar a Ana')).not.toBeNull(); // modal SIGUE abierto durante el await
  resolver();
  await waitFor(() => expect(mockToastExito).toHaveBeenCalled());
  await waitFor(() => expect(queryByText('Cobrar a Ana')).toBeNull()); // se cierra tras el éxito
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, si el commit es rechazado, muestra toast.error y no cierra', async () => {
  const rechazado = Promise.reject(new Error('el saldo cambió'));
  rechazado.catch(() => {}); // evita el falso positivo de unhandledRejection en Jest
  mockEncolarAbono.mockReturnValue({ movId: 'a2', confirmado: rechazado });
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('el saldo cambió'));
  expect(queryByText('Cobrar a Ana')).not.toBeNull(); // NO se cierra en error
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, tras cobrar refresca la lista de abonos', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1)); // carga inicial
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  resolverConfirmado();
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(2)); // refetch tras cobrar
});

it('con conexión, si el commit tiene éxito pero el refetch falla, no muestra toast.error', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a3', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  mockListarAbonosDeCredito
    .mockResolvedValueOnce([]) // carga inicial
    .mockRejectedValueOnce(new Error('sin conexión')); // refetch tras cobrar
  const { getByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1));
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  resolverConfirmado();
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Cobro registrado'));
  expect(mockToastError).not.toHaveBeenCalled();
});

it('durante el envío, el botón Cancelar del modal queda deshabilitado', async () => {
  let resolver!: () => void;
  mockEncolarAbono.mockReturnValue({ movId: 'a1', confirmado: new Promise<void>((r) => { resolver = r; }) });
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  expect(getByText('Cancelar')).toBeDisabled();
  resolver();
  await waitFor(() => expect(mockToastExito).toHaveBeenCalled());
});

it('con el flag en false, un pendiente forzado del mismo crédito no muestra el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'p9', uid: 'u1', tipo: 'ABONO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1, estado: 'PENDIENTE' }],
  });
  const { queryByText } = await render(<DetalleCredito />);
  expect(queryByText(/sin sincronizar/)).toBeNull();
});

it('anular abono mantiene el modal hasta el commit y luego cierra con toast', async () => {
  let resolver!: () => void;
  mockAnularMovimiento.mockReturnValue(new Promise<{ anulacionId: string }>((r) => {
    resolver = () => r({ anulacionId: 'an1' });
  }));
  mockListarAbonosDeCredito.mockResolvedValue([mockAbono]);
  const { getByText, getAllByText, getByTestId, queryByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1));
  await fireEvent.press(getByText('Anular'));
  await fireEvent.changeText(getByTestId('motivo'), 'Error de digitación');
  await fireEvent.press(getAllByText('Anular')[1]); // botón del modal
  expect(mockAnularMovimiento).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ negocioId: 'n1', movimientoId: 'm1', motivo: 'Error de digitación' }),
  );
  expect(queryByText('Anular movimiento')).not.toBeNull(); // modal SIGUE abierto durante el await
  resolver();
  await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Abono anulado'));
  await waitFor(() => expect(queryByText('Anular movimiento')).toBeNull()); // se cierra tras el éxito
});

it('si el commit de anular es rechazado, muestra toast.error y no cierra', async () => {
  const rechazado = Promise.reject(new Error('el abono ya fue anulado'));
  rechazado.catch(() => {}); // evita el falso positivo de unhandledRejection en Jest
  mockAnularMovimiento.mockReturnValue(rechazado);
  mockListarAbonosDeCredito.mockResolvedValue([mockAbono]);
  const { getByText, getAllByText, getByTestId, queryByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1));
  await fireEvent.press(getByText('Anular'));
  await fireEvent.changeText(getByTestId('motivo'), 'Error de digitación');
  await fireEvent.press(getAllByText('Anular')[1]);
  await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('el abono ya fue anulado'));
  expect(queryByText('Anular movimiento')).not.toBeNull(); // NO se cierra en error
});

it('durante el envío de anular, el botón Cancelar del modal queda deshabilitado', async () => {
  let resolver!: () => void;
  mockAnularMovimiento.mockReturnValue(new Promise<{ anulacionId: string }>((r) => {
    resolver = () => r({ anulacionId: 'an1' });
  }));
  mockListarAbonosDeCredito.mockResolvedValue([mockAbono]);
  const { getByText, getAllByText, getByTestId } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1));
  await fireEvent.press(getByText('Anular'));
  await fireEvent.changeText(getByTestId('motivo'), 'Error de digitación');
  await fireEvent.press(getAllByText('Anular')[1]);
  expect(getByText('Cancelar')).toBeDisabled();
  resolver();
  await waitFor(() => expect(mockToastExito).toHaveBeenCalled());
});
