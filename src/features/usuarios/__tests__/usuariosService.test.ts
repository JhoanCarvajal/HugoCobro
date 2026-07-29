import { crearUsuario, editarUsuario } from '../usuariosService';

const mockHttpsCallable = jest.fn();
jest.mock('firebase/functions', () => ({
  httpsCallable: (_fns: unknown, nombre: string) => {
    mockHttpsCallable(nombre);
    return (data: unknown) => Promise.resolve({ data: { uid: 'nuevo', echo: data } });
  },
}));

it('crearUsuario llama la callable crearUsuario y devuelve el uid', async () => {
  const r = await crearUsuario({} as never, { email: 'a@b.com', contrasena: '12345678', nombre: 'A',
    apellido: 'B', telefono: '3', documento: '1', rol: 'trabajador', negocioId: 'n1' });
  expect(mockHttpsCallable).toHaveBeenCalledWith('crearUsuario');
  expect(r.uid).toBe('nuevo');
});

it('editarUsuario llama la callable editarUsuario', async () => {
  await editarUsuario({} as never, { uid: 'u1', activo: false });
  expect(mockHttpsCallable).toHaveBeenCalledWith('editarUsuario');
});
