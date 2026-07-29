import { ETIQUETA_PERMISO, LLAVES_PERMISOS } from '../etiquetas';

it('cubre las 12 llaves de PermisosRol con etiqueta en español', () => {
  expect(LLAVES_PERMISOS).toHaveLength(12);
  expect(LLAVES_PERMISOS).toEqual(expect.arrayContaining([
    'crearClientes', 'editarClientes', 'crearCreditos', 'refinanciarCreditos',
    'registrarGastos', 'registrarIngresos', 'registrarInversiones', 'registrarRetiros',
    'verSaldoCaja', 'verResumenDiario', 'anularMovimientos', 'hacerCuadre']));
  for (const k of LLAVES_PERMISOS) {
    expect(typeof ETIQUETA_PERMISO[k]).toBe('string');
    expect(ETIQUETA_PERMISO[k].length).toBeGreaterThan(0);
  }
});
