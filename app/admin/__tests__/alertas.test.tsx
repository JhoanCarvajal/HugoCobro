import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AdminAlertas from '../alertas';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockResolverAlerta = jest.fn();
const mockUseAlertas = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/alertas/alertasService', () => ({
  resolverAlerta: (...a: unknown[]) => mockResolverAlerta(...a),
}));
jest.mock('../../../src/features/alertas/useAlertas', () => ({
  useAlertas: () => mockUseAlertas(),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const alerta = {
  id: 'a1',
  tipo: 'SOBREPAGO' as const,
  movimientoId: 'm1',
  creditoId: null,
  detalle: 'Anomalía detectada',
  creadoEn: 1,
  resuelta: false,
};

beforeEach(() => {
  mockResolverAlerta.mockReset();
  mockUseAlertas.mockReset();
  mockToastExito.mockClear();
  mockToastError.mockClear();
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('AdminAlertas — Marcar resuelta', () => {
  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseAlertas.mockReturnValue({ alertas: [], cargando: true });
    const { getByTestId } = await render(<AdminAlertas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin alertas muestra EmptyState', async () => {
    mockUseAlertas.mockReturnValue({ alertas: [], cargando: false });
    const { getByTestId, getByText } = await render(<AdminAlertas />);
    expect(getByTestId('empty-state')).toBeTruthy();
    expect(getByText('Sin alertas')).toBeTruthy();
  });

  it('un segundo tap mientras resuelve NO dispara una segunda escritura', async () => {
    let resolver!: () => void;
    mockResolverAlerta.mockReturnValue(new Promise<void>((r) => { resolver = r; }));
    mockUseAlertas.mockReturnValue({ alertas: [alerta], cargando: false });
    const { getByText, queryByText } = await render(<AdminAlertas />);
    await fireEvent.press(getByText('Marcar resuelta'));
    expect(mockResolverAlerta).toHaveBeenCalledTimes(1);
    expect(queryByText('Marcar resuelta')).toBeNull(); // botón en spinner, no re-disparable
    resolver();
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Alerta resuelta'));
  });

  it('si falla, muestra toast.error y no lanza', async () => {
    const rechazado = Promise.reject(new Error('sin permisos'));
    rechazado.catch(() => {});
    mockResolverAlerta.mockReturnValue(rechazado);
    mockUseAlertas.mockReturnValue({ alertas: [alerta], cargando: false });
    const { getByText } = await render(<AdminAlertas />);
    await fireEvent.press(getByText('Marcar resuelta'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('sin permisos'));
  });
});
