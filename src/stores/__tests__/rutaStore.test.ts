import { useRutaStore } from '../rutaStore';

it('selecciona y limpia la ruta activa', () => {
  const ruta = { id: 'r1', nombre: 'Centro', trabajadorId: 't1', supervisorId: 's1',
    activa: true, saldoActual: 0, creadoEn: 1, creadoPor: 'a' };
  useRutaStore.getState().seleccionar(ruta);
  expect(useRutaStore.getState().ruta?.id).toBe('r1');
  useRutaStore.getState().seleccionar(null);
  expect(useRutaStore.getState().ruta).toBeNull();
});
