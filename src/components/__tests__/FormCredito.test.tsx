import { fireEvent, render } from '@testing-library/react-native';
import { FormCredito } from '../FormCredito';

it('calcula total y cuota en vivo y entrega datos válidos', async () => {
  const onCrear = jest.fn();
  const { getByTestId, getByText } = await render(
    <FormCredito conectado guardando={false} onCrear={onCrear} />);
  await fireEvent.changeText(getByTestId('money-input'), '100000');
  await fireEvent.changeText(getByTestId('interes'), '20');
  await fireEvent.changeText(getByTestId('cuotas'), '24');
  expect(getByText('$120.000')).toBeTruthy(); // total a pagar
  expect(getByText('$5.000')).toBeTruthy();   // valor cuota
  await fireEvent.press(getByText('Crear crédito'));
  expect(onCrear).toHaveBeenCalledWith(expect.objectContaining({
    montoPrestado: 100000, interesPct: 20, numCuotas: 24, tipoCobro: 'DIARIO',
  }));
});
