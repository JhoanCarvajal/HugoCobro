import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AdminPermisos from '../permisos';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockGuardarPermisos = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  doc: jest.fn((..._args: unknown[]) => ({})),
  onSnapshot: jest.fn((_ref: unknown, callback: (snap: unknown) => void) => {
    callback({
      data: () => ({
        permisos: {
          supervisor: {
            crearClientes: true, editarClientes: true, crearCreditos: true, refinanciarCreditos: true,
            registrarGastos: true, registrarIngresos: true, registrarInversiones: true, registrarRetiros: true,
            verSaldoCaja: true, verResumenDiario: true, anularMovimientos: true, hacerCuadre: true,
          },
          trabajador: {
            crearClientes: false, editarClientes: false, crearCreditos: false, refinanciarCreditos: false,
            registrarGastos: false, registrarIngresos: false, registrarInversiones: false, registrarRetiros: false,
            verSaldoCaja: false, verResumenDiario: false, anularMovimientos: false, hacerCuadre: false,
          },
        },
      }),
    });
    return jest.fn();
  }),
  updateDoc: (...a: unknown[]) => mockGuardarPermisos(...a),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

beforeEach(() => {
  mockGuardarPermisos.mockReset();
  mockToastExito.mockClear();
  mockToastError.mockClear();
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('AdminPermisos — feedback por toast', () => {
  it('en éxito llama toast.exito', async () => {
    mockGuardarPermisos.mockResolvedValue(undefined);
    const { getByText } = await render(<AdminPermisos />);
    await fireEvent.press(getByText('Guardar permisos'));
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Permisos actualizados'));
  });

  it('en error llama toast.error', async () => {
    const rechazado = Promise.reject(new Error('sin permiso'));
    rechazado.catch(() => {});
    mockGuardarPermisos.mockReturnValue(rechazado);
    const { getByText } = await render(<AdminPermisos />);
    await fireEvent.press(getByText('Guardar permisos'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('sin permiso'));
  });
});
