import { debeMostrarSelectorRutas } from '../visibilidadSelector';

it('el trabajador con una sola ruta (o ninguna) NO ve el selector', () => {
  expect(debeMostrarSelectorRutas('trabajador', 0)).toBe(false);
  expect(debeMostrarSelectorRutas('trabajador', 1)).toBe(false);
});

it('el trabajador con varias rutas SÍ ve el selector', () => {
  expect(debeMostrarSelectorRutas('trabajador', 2)).toBe(true);
});

it('admin, superadmin y supervisor siempre ven el selector', () => {
  expect(debeMostrarSelectorRutas('admin', 1)).toBe(true);
  expect(debeMostrarSelectorRutas('superadmin', 0)).toBe(true);
  expect(debeMostrarSelectorRutas('supervisor', 1)).toBe(true);
});
