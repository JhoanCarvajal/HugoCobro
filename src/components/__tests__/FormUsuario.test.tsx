import { fireEvent, render } from '@testing-library/react-native';
import { FormUsuario } from '../FormUsuario';

it('crear: valida obligatorios y entrega datos con rol', async () => {
  const onCrear = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormUsuario guardando={false} onCrear={onCrear} onEditar={jest.fn()} />);
  await fireEvent.press(getByText('Crear usuario'));
  expect(onCrear).not.toHaveBeenCalled();
  await fireEvent.changeText(getByTestId('email'), 'c@d.com');
  await fireEvent.changeText(getByTestId('contrasena'), '12345678');
  await fireEvent.changeText(getByTestId('nombre'), 'Ana');
  await fireEvent.changeText(getByTestId('apellido'), 'Díaz');
  await fireEvent.press(getByTestId('sel-rol-trabajador'));
  await fireEvent.press(getByText('Crear usuario'));
  expect(onCrear).toHaveBeenCalledWith(expect.objectContaining({
    email: 'c@d.com', contrasena: '12345678', nombre: 'Ana', rol: 'trabajador' }));
});

it('editar: solo rol y estado', async () => {
  const onEditar = jest.fn();
  const inicial = { uid: 'u1', nombre: 'Ana', apellido: 'Díaz', rol: 'trabajador', activo: true } as never;
  const { getByText, getByTestId, queryByTestId } = await render(
    <FormUsuario inicial={inicial} guardando={false} onCrear={jest.fn()} onEditar={onEditar} />);
  expect(queryByTestId('email')).toBeNull(); // no se edita el correo
  await fireEvent.press(getByTestId('sel-rol-supervisor'));
  await fireEvent.press(getByText('Guardar cambios'));
  expect(onEditar).toHaveBeenCalledWith(expect.objectContaining({ rol: 'supervisor' }));
});
