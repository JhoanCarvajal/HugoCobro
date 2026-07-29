import { esNegocioVigente } from '../logic/vigencia';

it('vigente solo si activo y activoHasta en el futuro', () => {
  const futuro = { activo: true, activoHasta: { toMillis: () => 2_000 } };
  const vencido = { activo: true, activoHasta: { toMillis: () => 500 } };
  const inactivo = { activo: false, activoHasta: { toMillis: () => 2_000 } };
  expect(esNegocioVigente(futuro, 1_000)).toBe(true);
  expect(esNegocioVigente(vencido, 1_000)).toBe(false);
  expect(esNegocioVigente(inactivo, 1_000)).toBe(false);
  expect(esNegocioVigente(undefined, 1_000)).toBe(false);
});
