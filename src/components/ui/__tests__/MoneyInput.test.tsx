import { fireEvent, render } from '@testing-library/react-native';
import { MoneyInput } from '../MoneyInput';

it('parsea lo tecleado y muestra formateado', async () => {
  const onCambio = jest.fn();
  const { getByTestId, rerender } = await render(
    <MoneyInput etiqueta="Monto" valor={null} onCambio={onCambio} />);
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  expect(onCambio).toHaveBeenCalledWith(5000);
  await rerender(<MoneyInput etiqueta="Monto" valor={5000} onCambio={onCambio} />);
  expect(getByTestId('money-input').props.value).toBe('$5.000');
  await fireEvent.changeText(getByTestId('money-input'), '');
  expect(onCambio).toHaveBeenCalledWith(null);
});
