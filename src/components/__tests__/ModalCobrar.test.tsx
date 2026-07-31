import { fireEvent, render } from '@testing-library/react-native';
import { ModalCobrar } from '../ModalCobrar';

const credito = { valorCuota: 5000, nombreCliente: 'Ana Diaz', saldoPendiente: 105000 } as never;

it('sugiere la cuota y cobra', async () => {
  const onCobrar = jest.fn();
  const { getByTestId, getByText } = await render(
    <ModalCobrar visible credito={credito} tope={105000} onCobrar={onCobrar} onCerrar={() => {}} />);
  expect(getByTestId('money-input').props.value).toBe('$5.000');
  await fireEvent.press(getByText('Cobrar'));
  expect(onCobrar).toHaveBeenCalledWith(5000);
});

it('bloquea montos por encima del tope', async () => {
  const onCobrar = jest.fn();
  const { getByTestId, getByText } = await render(
    <ModalCobrar visible credito={credito} tope={4000} onCobrar={onCobrar} onCerrar={() => {}} />);
  await fireEvent.changeText(getByTestId('money-input'), '5000');
  expect(getByText(/supera el saldo/i)).toBeTruthy();
  await fireEvent.press(getByText('Cobrar'));
  expect(onCobrar).not.toHaveBeenCalled();
});

it('con enviando no dispara onCobrar y oculta el título del botón', async () => {
  const onCobrar = jest.fn();
  const { queryByText } = await render(
    <ModalCobrar visible credito={credito} tope={105000} onCobrar={onCobrar} onCerrar={() => {}} enviando />);
  expect(queryByText('Cobrar')).toBeNull(); // reemplazado por spinner
  expect(onCobrar).not.toHaveBeenCalled();
});
