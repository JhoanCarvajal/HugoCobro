import { fireEvent, render } from '@testing-library/react-native';
import { FormCliente } from '../FormCliente';

it('valida campos obligatorios y entrega datos parseados', async () => {
  const onGuardar = jest.fn();
  const { getByText, getByTestId, queryByText } = await render(
    <FormCliente conectado guardando={false} onGuardar={onGuardar} />);
  await fireEvent.press(getByText('Guardar'));
  expect(getByText('El nombre es obligatorio')).toBeTruthy();
  expect(onGuardar).not.toHaveBeenCalled();
  await fireEvent.changeText(getByTestId('nombre'), 'Ana');
  await fireEvent.changeText(getByTestId('apellido'), 'Diaz');
  await fireEvent.changeText(getByTestId('documento'), '111');
  await fireEvent.changeText(getByTestId('direccionCasa'), 'Cll 1');
  await fireEvent.changeText(getByTestId('telefono'), '300');
  await fireEvent.press(getByText('Guardar'));
  expect(queryByText('El nombre es obligatorio')).toBeNull();
  expect(onGuardar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Ana', telefono2: null }), true);
});

it('sin conexión no permite guardar', async () => {
  const onGuardar = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormCliente conectado={false} guardando={false} onGuardar={onGuardar} />);
  expect(getByText('Necesitas conexión')).toBeTruthy();
  await fireEvent.changeText(getByTestId('nombre'), 'Ana');
  await fireEvent.changeText(getByTestId('apellido'), 'Diaz');
  await fireEvent.changeText(getByTestId('documento'), '111');
  await fireEvent.changeText(getByTestId('direccionCasa'), 'Cll 1');
  await fireEvent.changeText(getByTestId('telefono'), '300');
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).not.toHaveBeenCalled();
});
