import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import DetalleCredito from '../[id]';
import { useSessionStore } from '../../../src/stores/sessionStore';
import { usePendientesStore } from '../../../src/stores/pendientesStore';

const mockUseConectividad = jest.fn(() => true);
const mockEncolarAbono = jest.fn();
const mockListarAbonosDeCredito = jest.fn((..._args: unknown[]) => Promise.resolve([]));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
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

const mockCredito = {
  id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana', montoPrestado: 100000,
  interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000, tipoCobro: 'DIARIO',
  fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24', observacion: '', estado: 'ACTIVO',
  totalAbonado: 0, saldoPendiente: 100000, refinanciaDeId: null, saldoTransferido: null,
  dineroAdicional: null, refinanciadoPorId: null, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  mockUseConectividad.mockReturnValue(true);
  mockEncolarAbono.mockReset();
  mockListarAbonosDeCredito.mockClear();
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

it('con conexión, cobrar hace await del commit y no encola en pendientesStore', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  expect(mockEncolarAbono).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ monto: 5000 }));
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
  resolverConfirmado();
  await waitFor(() => expect(alertSpy).not.toHaveBeenCalled());
  expect(usePendientesStore.getState().pendientes).toHaveLength(0);
});

it('con conexión, si el commit es rechazado, muestra el motivo', async () => {
  const confirmadoRechazado = Promise.reject(new Error('saldo cambió'));
  confirmadoRechazado.catch(() => {}); // evita el falso positivo de unhandledRejection en Jest
  mockEncolarAbono.mockReturnValue({ movId: 'a2', confirmado: confirmadoRechazado });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('No se registró el abono', 'saldo cambió'));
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

it('con conexión, si el commit tiene éxito pero el refetch falla, no muestra "No se registró el abono"', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a3', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  mockListarAbonosDeCredito
    .mockResolvedValueOnce([]) // carga inicial
    .mockRejectedValueOnce(new Error('sin conexión')); // refetch tras cobrar
  // jest.spyOn no se restaura entre tests en este archivo, así que reutiliza el mismo mock
  // acumulado; se limpia el historial para no arrastrar llamadas de tests previos.
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  alertSpy.mockClear();
  const { getByText } = await render(<DetalleCredito />);
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(1));
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  resolverConfirmado();
  await waitFor(() => expect(mockListarAbonosDeCredito).toHaveBeenCalledTimes(2));
  expect(alertSpy).not.toHaveBeenCalledWith('No se registró el abono', expect.anything());
});

it('con el flag en false, un pendiente forzado del mismo crédito no muestra el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'p9', uid: 'u1', tipo: 'ABONO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1, estado: 'PENDIENTE' }],
  });
  const { queryByText } = await render(<DetalleCredito />);
  expect(queryByText(/sin sincronizar/)).toBeNull();
});
