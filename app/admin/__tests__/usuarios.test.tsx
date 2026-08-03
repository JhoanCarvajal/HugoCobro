import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AdminUsuarios from '../usuarios';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockUseUsuariosNegocio = jest.fn();
const mockCrearUsuario = jest.fn();
const mockEditarUsuario = jest.fn();
const mockToastError = jest.fn();
const mockToastExito = jest.fn();

jest.mock('../../../src/lib/firebase', () => ({ db: {}, functions: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/usuarios/useUsuariosNegocio', () => ({
  useUsuariosNegocio: () => mockUseUsuariosNegocio(),
}));
jest.mock('../../../src/features/usuarios/usuariosService', () => ({
  crearUsuario: (...args: unknown[]) => mockCrearUsuario(...args),
  editarUsuario: (...args: unknown[]) => mockEditarUsuario(...args),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: (m: string) => mockToastExito(m), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

const mockUsuario = {
  uid: 'u1', nombre: 'Juan', apellido: 'Perez', rol: 'trabajador', activo: true, negocioId: 'n1',
} as never;

beforeEach(() => {
  mockUseUsuariosNegocio.mockReset();
  mockCrearUsuario.mockReset();
  mockEditarUsuario.mockReset();
  mockToastError.mockReset();
  mockToastExito.mockReset();
  useSessionStore.setState({
    usuario: { uid: 'adm1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

describe('AdminUsuarios', () => {
  it('muestra CargandoPantalla mientras carga', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [], cargando: true });
    const { getByTestId } = await render(<AdminUsuarios />);
    expect(getByTestId('cargando-pantalla')).toBeTruthy();
  });

  it('sin usuarios muestra EmptyState', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [], cargando: false });
    const { getByTestId, getByText } = await render(<AdminUsuarios />);
    expect(getByTestId('empty-state')).toBeTruthy();
    expect(getByText('Sin usuarios')).toBeTruthy();
  });

  it('al crear con éxito llama toast.exito', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [mockUsuario], cargando: false });
    mockCrearUsuario.mockResolvedValue({ uid: 'u2' });
    const { getByText, getByTestId } = await render(<AdminUsuarios />);
    await fireEvent.press(getByText('Nuevo usuario'));
    await fireEvent.changeText(getByTestId('email'), 'nuevo@test.com');
    await fireEvent.changeText(getByTestId('contrasena'), 'password123');
    await fireEvent.changeText(getByTestId('nombre'), 'Ana');
    await fireEvent.changeText(getByTestId('apellido'), 'Lopez');
    await fireEvent.press(getByText('Crear usuario'));
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Usuario creado'));
    expect(mockCrearUsuario).toHaveBeenCalled();
  });

  it('al crear con error llama toast.error', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [mockUsuario], cargando: false });
    const rechazado = Promise.reject(new Error('fallo de red'));
    rechazado.catch(() => {});
    mockCrearUsuario.mockReturnValue(rechazado);
    const { getByText, getByTestId } = await render(<AdminUsuarios />);
    await fireEvent.press(getByText('Nuevo usuario'));
    await fireEvent.changeText(getByTestId('email'), 'nuevo@test.com');
    await fireEvent.changeText(getByTestId('contrasena'), 'password123');
    await fireEvent.changeText(getByTestId('nombre'), 'Ana');
    await fireEvent.changeText(getByTestId('apellido'), 'Lopez');
    await fireEvent.press(getByText('Crear usuario'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('fallo de red'));
  });

  it('al editar con éxito llama toast.exito', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [mockUsuario], cargando: false });
    mockEditarUsuario.mockResolvedValue({ uid: 'u1' });
    const { getByText } = await render(<AdminUsuarios />);
    await fireEvent.press(getByText('Juan Perez'));
    await fireEvent.press(getByText('Guardar cambios'));
    await waitFor(() => expect(mockToastExito).toHaveBeenCalledWith('Usuario actualizado'));
    expect(mockEditarUsuario).toHaveBeenCalled();
  });

  it('al editar con error llama toast.error', async () => {
    mockUseUsuariosNegocio.mockReturnValue({ usuarios: [mockUsuario], cargando: false });
    const rechazado = Promise.reject(new Error('fallo al editar'));
    rechazado.catch(() => {});
    mockEditarUsuario.mockReturnValue(rechazado);
    const { getByText } = await render(<AdminUsuarios />);
    await fireEvent.press(getByText('Juan Perez'));
    await fireEvent.press(getByText('Guardar cambios'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('fallo al editar'));
  });
});
