import { fireEvent, render } from '@testing-library/react-native';
import { Button } from '../Button';

it('dispara onPress y respeta deshabilitado', async () => {
  const onPress = jest.fn();
  const { getByText, rerender } = await render(<Button titulo="Cobrar" onPress={onPress} />);
  await fireEvent.press(getByText('Cobrar'));
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(<Button titulo="Cobrar" onPress={onPress} deshabilitado />);
  await fireEvent.press(getByText('Cobrar'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
