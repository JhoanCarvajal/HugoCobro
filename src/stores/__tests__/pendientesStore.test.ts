import { usePendientesStore } from '../pendientesStore';

const p = (movId: string, monto = 5000, creditoId: string | null = 'c1') => ({
  movId, uid: 'u1', tipo: 'ABONO' as const, monto, etiqueta: 'Abono Ana', negocioId: 'n1',
  rutaId: 'r1', creditoId, capturadoEn: 1,
});

beforeEach(() => usePendientesStore.setState({ pendientes: [] }));

it('agrega, retira y marca fallidos', () => {
  const s = usePendientesStore.getState();
  s.agregar(p('m1'));
  s.agregar(p('m2', 3000));
  expect(usePendientesStore.getState().pendientes).toHaveLength(2);
  usePendientesStore.getState().marcarFallido('m2');
  expect(usePendientesStore.getState().pendientes.find((x) => x.movId === 'm2')!.estado).toBe('FALLIDO');
  usePendientesStore.getState().retirar('m1');
  expect(usePendientesStore.getState().pendientes).toHaveLength(1);
});

it('suma lo pendiente por crédito (para topar el próximo abono)', () => {
  const s = usePendientesStore.getState();
  s.agregar(p('m1', 5000));
  s.agregar(p('m2', 3000));
  s.agregar(p('m3', 999, null));
  expect(usePendientesStore.getState().montoPendienteDeCredito('c1')).toBe(8000);
});
