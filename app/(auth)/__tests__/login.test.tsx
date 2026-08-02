import { fireEvent, render, waitFor } from '@testing-library/react-native';
import Login from '../login';

jest.mock('../../../src/features/auth/authService', () => ({
  login: jest.fn(() => Promise.reject({ code: 'auth/invalid-credential' })),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));

it('muestra error en español con credenciales inválidas', async () => {
  const { getByTestId, getByText } = await render(<Login />);
  await fireEvent.changeText(getByTestId('email'), 'x@y.com');
  await fireEvent.changeText(getByTestId('clave'), 'malaclave');
  await fireEvent.press(getByText('Entrar'));
  await waitFor(() => expect(getByText('Correo o contraseña incorrectos')).toBeTruthy());
});
