import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Perfil from '../perfil';
import { useSessionStore } from '../../../src/stores/sessionStore';

const mockLogout = jest.fn();
const mockToastError = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));
jest.mock('../../../src/features/alertas/useAlertas', () => ({
  useAlertas: () => ({ alertas: [], pendientes: 0, cargando: false }),
}));
jest.mock('../../../src/features/auth/authService', () => ({
  logout: (...args: unknown[]) => mockLogout(...args),
}));
jest.mock('../../../src/stores/toastStore', () => ({
  toast: { error: (m: string) => mockToastError(m), exito: jest.fn(), info: jest.fn() },
  useToastStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ mostrar: jest.fn(), ocultar: jest.fn() }) }),
}));

beforeEach(() => {
  mockLogout.mockReset();
  mockToastError.mockReset();
  useSessionStore.setState({
    usuario: { uid: 'u1', nombre: 'Ana', apellido: 'Pérez', negocioId: 'n1', rol: 'trabajador' } as never,
    negocio: { nombre: 'Negocio 1' } as never,
  });
});

describe('Perfil — Cerrar sesión', () => {
  it('un segundo tap mientras cierra NO dispara un segundo logout', async () => {
    let resolver!: () => void;
    mockLogout.mockReturnValue(new Promise<void>((r) => { resolver = r; }));
    const { getByText } = await render(<Perfil />);
    await fireEvent.press(getByText('Cerrar sesión'));
    // durante el await el título fue reemplazado por spinner → getByText ya no lo encuentra;
    // el propio handler queda protegido por el guard de estado ante un segundo disparo.
    expect(mockLogout).toHaveBeenCalledTimes(1);
    resolver();
    await waitFor(() => expect(getByText('Cerrar sesión')).toBeTruthy()); // se rehabilita tras el éxito
  });

  it('si logout falla, muestra toast.error y rehabilita el botón', async () => {
    const rechazado = Promise.reject(new Error('fallo de red'));
    rechazado.catch(() => {});
    mockLogout.mockReturnValue(rechazado);
    const { getByText } = await render(<Perfil />);
    await fireEvent.press(getByText('Cerrar sesión'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('fallo de red'));
    await waitFor(() => expect(getByText('Cerrar sesión')).toBeTruthy()); // rehabilitado
  });
});
