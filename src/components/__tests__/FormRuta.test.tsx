import { fireEvent, render } from '@testing-library/react-native';
import { FormRuta } from '../FormRuta';

const usuarios = [
  { uid: 't1', nombre: 'Carlos', apellido: 'C', rol: 'trabajador' },
  { uid: 's1', nombre: 'Sofía', apellido: 'S', rol: 'supervisor' },
] as never;

it('exige nombre y asignaciones antes de guardar', async () => {
  const onGuardar = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormRuta usuarios={usuarios} guardando={false} onGuardar={onGuardar} />);
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).not.toHaveBeenCalled(); // falta nombre + asignaciones
  await fireEvent.changeText(getByTestId('nombre-ruta'), 'Centro');
  await fireEvent.press(getByTestId('sel-trabajador-t1'));
  await fireEvent.press(getByTestId('sel-supervisor-s1'));
  await fireEvent.press(getByText('Guardar'));
  expect(onGuardar).toHaveBeenCalledWith(
    expect.objectContaining({ nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1' }), true);
});
