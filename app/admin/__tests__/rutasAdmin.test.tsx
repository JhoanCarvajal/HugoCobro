import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AdminRutas from '../rutas';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseRutas = jest.fn();
const mockUseUsuariosNegocio = jest.fn();
const mockCrearRuta = jest.fn();
const mockActualizarRuta = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => mockUseRutas(),
}));
jest.mock('../../../src/features/usuarios/useUsuariosNegocio', () => ({
  useUsuariosNegocio: () => mockUseUsuariosNegocio(),
}));
jest.mock('../../../src/features/rutas/rutasService', () => ({
  crearRuta: (...args: unknown[]) => mockCrearRuta(...args),
  actualizarRuta: (...args: unknown[]) => mockActualizarRuta(...args),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 0, creadoEn: 1, creadoPor: 'adm1',
} as never;
const mockTrabajador = { uid: 't1', nombre: 'Juan', apellido: 'Perez', rol: 'trabajador', negocioId: 'n1' } as never;
const mockSupervisor = { uid: 's1', nombre: 'Ana', apellido: 'Gomez', rol: 'supervisor', negocioId: 'n1' } as never;

beforeEach(() => {
  mockUseRutas.mockReset();
  mockUseUsuariosNegocio.mockReset();
  mockUseUsuariosNegocio.mockReturnValue({ usuarios: [mockTrabajador, mockSupervisor], cargando: false });
  mockCrearRuta.mockReset();
  mockActualizarRuta.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('AdminRutas', () => {
  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: true });
    const { getByTestId } = await render(<AdminRutas />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin rutas muestra EmptyState', async () => {
    mockUseRutas.mockReturnValue({ rutas: [], cargando: false });
    const { getByTestId, getByText } = await render(<AdminRutas />);
    expect(getByTestId('empty-state')).toBeTruthy();
    expect(getByText('Sin rutas')).toBeTruthy();
  });

  it('al guardar con éxito llama toast.exito', async () => {
    mockUseRutas.mockReturnValue({ rutas: [mockRuta], cargando: false });
    mockCrearRuta.mockResolvedValue('r2');
    const { getByText, getByTestId } = await render(<AdminRutas />);
    await fireEvent.press(getByText('Nueva ruta'));
    await fireEvent.changeText(getByTestId('nombre-ruta'), 'Ruta Test');
    await fireEvent.press(getByTestId('sel-trabajador-t1'));
    await fireEvent.press(getByTestId('sel-supervisor-s1'));
    await fireEvent.press(getByText('Guardar'));
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Ruta guardada'));
    expect(mockCrearRuta).toHaveBeenCalled();
  });

  it('al guardar con error llama toast.error', async () => {
    mockUseRutas.mockReturnValue({ rutas: [mockRuta], cargando: false });
    const rechazado = Promise.reject(new Error('fallo de red'));
    rechazado.catch(() => {});
    mockCrearRuta.mockReturnValue(rechazado);
    const { getByText, getByTestId } = await render(<AdminRutas />);
    await fireEvent.press(getByText('Nueva ruta'));
    await fireEvent.changeText(getByTestId('nombre-ruta'), 'Ruta Test');
    await fireEvent.press(getByTestId('sel-trabajador-t1'));
    await fireEvent.press(getByTestId('sel-supervisor-s1'));
    await fireEvent.press(getByText('Guardar'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('fallo de red'));
  });
});
