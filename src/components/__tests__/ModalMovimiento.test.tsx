import { fireEvent, render } from '@testing-library/react-native';
import { ModalMovimiento } from '../ModalMovimiento';

it('exige descripción y monto', async () => {
  const onRegistrar = jest.fn();
  const { getByTestId, getByText } = await render(
    <ModalMovimiento visible titulo="Registrar gasto" onRegistrar={onRegistrar} onCerrar={() => {}} />);
  await fireEvent.changeText(getByTestId('money-input'), '10000');
  await fireEvent.press(getByText('Registrar'));
  expect(onRegistrar).not.toHaveBeenCalled(); // falta descripción
  await fireEvent.changeText(getByTestId('descripcion'), 'gasolina');
  await fireEvent.press(getByText('Registrar'));
  expect(onRegistrar).toHaveBeenCalledWith(10000, 'gasolina');
});

it('con enviando no permite registrar de nuevo', async () => {
  const onRegistrar = jest.fn();
  const { queryByText } = await render(
    <ModalMovimiento visible titulo="Registrar gasto" onRegistrar={onRegistrar} onCerrar={() => {}} enviando />);
  expect(queryByText('Registrar')).toBeNull();
  expect(onRegistrar).not.toHaveBeenCalled();
});
