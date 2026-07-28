import { tienePermiso } from '../permisos';

const negocio = { permisos: { trabajador: { registrarGastos: true, verSaldoCaja: false },
  supervisor: { verSaldoCaja: true } } } as never;

it('admin siempre puede; supervisor/trabajador según matriz', () => {
  expect(tienePermiso({ rol: 'admin' } as never, negocio, 'verSaldoCaja')).toBe(true);
  expect(tienePermiso({ rol: 'trabajador' } as never, negocio, 'registrarGastos')).toBe(true);
  expect(tienePermiso({ rol: 'trabajador' } as never, negocio, 'verSaldoCaja')).toBe(false);
  expect(tienePermiso({ rol: 'supervisor' } as never, negocio, 'verSaldoCaja')).toBe(true);
  expect(tienePermiso(null, negocio, 'verSaldoCaja')).toBe(false);
});
