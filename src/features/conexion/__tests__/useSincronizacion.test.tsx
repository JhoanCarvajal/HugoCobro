import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: jest.fn(() => Promise.resolve()),
  getDocFromServer: jest.fn((ref: { id: string }) =>
    Promise.resolve({ exists: () => ref.id !== 'm-perdido' })),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));

const p = (movId: string) => ({ movId, tipo: 'ABONO' as const, monto: 5000, etiqueta: 'Abono',
  negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1 });

it('confirma los entregados y marca FALLIDO lo que el servidor no tiene', async () => {
  usePendientesStore.setState({ pendientes: [] });
  usePendientesStore.getState().agregar(p('m-ok'));
  usePendientesStore.getState().agregar(p('m-perdido'));
  await renderHook(() => useSincronizacion());
  await waitFor(() => {
    const restantes = usePendientesStore.getState().pendientes;
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ movId: 'm-perdido', estado: 'FALLIDO' });
  });
});
