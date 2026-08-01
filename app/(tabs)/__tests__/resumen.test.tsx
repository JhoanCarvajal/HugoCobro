import { render } from '@testing-library/react-native';
import Resumen from '../resumen';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseResumenDia = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/movimientos/useResumenDia', () => ({
  useResumenDia: (...a: unknown[]) => mockUseResumenDia(...a),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

const resumenValido = {
  cobrado: 1000, prestado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0,
  numAbonos: 1, numDesembolsos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0,
  saldoInicioDia: 5000, saldoFinDia: 6000,
} as never;

beforeEach(() => {
  mockUseResumenDia.mockReset();
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('Resumen (tab)', () => {
  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseResumenDia.mockReturnValue({ resumen: null, cargando: true });
    const { getByTestId } = await render(<Resumen />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin ruta seleccionada muestra EmptyState', async () => {
    useRutaStore.setState({ ruta: null } as never);
    mockUseResumenDia.mockReturnValue({ resumen: null, cargando: false });
    const { getByTestId } = await render(<Resumen />);
    expect(getByTestId('empty-state')).toBeTruthy();
  });

  it('muestra header "Resumen"', async () => {
    mockUseResumenDia.mockReturnValue({ resumen: resumenValido, cargando: false });
    const { getByText } = await render(<Resumen />);
    expect(getByText('Resumen')).toBeTruthy();
  });
});
