import { fireEvent, render } from '@testing-library/react-native';
import { ModalAnular } from '../ModalAnular';

it('exige motivo antes de anular', async () => {
  const onAnular = jest.fn();
  const { getByText, getByTestId } = await render(
    <ModalAnular visible etiqueta="GASTO · gasolina" onAnular={onAnular} onCerrar={() => {}} />);
  await fireEvent.press(getByText('Anular'));
  expect(onAnular).not.toHaveBeenCalled();
  await fireEvent.changeText(getByTestId('motivo'), 'error de digitación');
  await fireEvent.press(getByText('Anular'));
  expect(onAnular).toHaveBeenCalledWith('error de digitación');
});
