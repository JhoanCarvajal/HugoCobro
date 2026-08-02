import { fireEvent, render, waitFor } from '@testing-library/react-native';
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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('../../../src/config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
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
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('con el flag en true, cobrar preserva el camino offline: agrega, encola y retira al confirmar', async () => {
  let resolverConfirmado!: () => void;
  mockEncolarAbono.mockReturnValue({
    movId: 'a1', confirmado: new Promise<void>((res) => { resolverConfirmado = res; }),
  });
  const { getByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  await fireEvent.press(getByText('Cobrar'));
  expect(mockEncolarAbono).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ monto: 5000 }));
  expect(usePendientesStore.getState().pendientes).toEqual([
    expect.objectContaining({ movId: 'a1', estado: 'PENDIENTE', tipo: 'ABONO' }),
  ]);
  resolverConfirmado();
  await waitFor(() => expect(usePendientesStore.getState().pendientes).toHaveLength(0));
});

it('con el flag en true, el botón Cobrar no se deshabilita sin conexión (permite encolar offline)', async () => {
  mockUseConectividad.mockReturnValue(false);
  const { getByText, queryByText } = await render(<DetalleCredito />);
  await fireEvent.press(getByText(/Cobrar \(cuota/));
  expect(queryByText('Cobrar a Ana')).toBeTruthy();
});

it('con el flag en true, un pendiente del mismo crédito muestra el header', async () => {
  usePendientesStore.setState({
    pendientes: [{ movId: 'p9', uid: 'u1', tipo: 'ABONO', monto: 100, etiqueta: 'x',
      negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1, estado: 'PENDIENTE' }],
  });
  const { getByText } = await render(<DetalleCredito />);
  expect(getByText('🕓 1 abono(s) sin sincronizar')).toBeTruthy();
});
