import { anularMovimiento, refinanciarCredito } from '../operacionesService';

const mockHttpsCallable = jest.fn();
jest.mock('firebase/functions', () => ({
  httpsCallable: (_fns: unknown, nombre: string) => {
    mockHttpsCallable(nombre);
    return (data: unknown) => Promise.resolve({ data: { creditoNuevoId: 'cn', anulacionId: 'an', echo: data } });
  },
}));

it('refinanciarCredito llama la callable y devuelve creditoNuevoId', async () => {
  const r = await refinanciarCredito({} as never, { negocioId: 'n1', creditoId: 'c1', interesPct: 20,
    numCuotas: 12, tipoCobro: 'DIARIO', fechaInicio: '2026-08-01', dineroAdicional: 0 });
  expect(mockHttpsCallable).toHaveBeenCalledWith('refinanciarCredito');
  expect(r.creditoNuevoId).toBe('cn');
});

it('anularMovimiento llama la callable y devuelve anulacionId', async () => {
  const r = await anularMovimiento({} as never, { negocioId: 'n1', movimientoId: 'm1', motivo: 'error' });
  expect(mockHttpsCallable).toHaveBeenCalledWith('anularMovimiento');
  expect(r.anulacionId).toBe('an');
});
