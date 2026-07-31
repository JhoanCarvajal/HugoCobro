import { act, render } from '@testing-library/react-native';
import { ToastHost } from '../ToastHost';
import { toast, useToastStore } from '../../../stores/toastStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  useToastStore.getState().ocultar();
});
afterEach(() => jest.useRealTimers());

it('muestra el mensaje y se auto-oculta a los 3s', async () => {
  const { queryByText } = await render(<ToastHost />);
  expect(queryByText('Cobro registrado')).toBeNull();

  await act(async () => { toast.exito('Cobro registrado'); });
  expect(queryByText('Cobro registrado')).toBeTruthy();

  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(queryByText('Cobro registrado')).toBeNull();
});
