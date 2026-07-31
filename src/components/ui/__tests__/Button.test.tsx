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

it('muestra el icono cuando se pasa la prop icono', async () => {
  const { getByTestId, getByText } = await render(
    <Button titulo="Cobrar" onPress={() => {}} icono="cobrar" />,
  );
  expect(getByTestId('btn-icono')).toBeTruthy();
  expect(getByText('Cobrar')).toBeTruthy();
});

it('oculta título e icono mientras carga', async () => {
  const { queryByText, queryByTestId } = await render(
    <Button titulo="Cobrar" onPress={() => {}} icono="cobrar" cargando />,
  );
  expect(queryByText('Cobrar')).toBeNull();
  expect(queryByTestId('btn-icono')).toBeNull();
});
