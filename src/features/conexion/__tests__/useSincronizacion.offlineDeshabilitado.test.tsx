import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';
import { useSessionStore } from '../../../stores/sessionStore';

const mockWaitForPendingWrites = jest.fn(() => Promise.resolve());
const mockGetDocFromServer = jest.fn((_ref?: { id: string }) => Promise.resolve({ exists: () => true }));

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: () => mockWaitForPendingWrites(),
  getDocFromServer: (ref: { id: string }) => mockGetDocFromServer(ref),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: false }));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));

const p = (movId: string) => ({ movId, uid: 'u1', tipo: 'ABONO' as const, monto: 5000, etiqueta: 'Abono',
  negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1 });

beforeEach(() => {
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({ usuario: { uid: 'u1' } as never });
  mockWaitForPendingWrites.mockClear();
  mockGetDocFromServer.mockClear();
});

it('con el flag en false, no verifica nada: los pendientes quedan intactos', async () => {
  usePendientesStore.getState().agregar(p('m-ok'));
  await renderHook(() => useSincronizacion());
  await waitFor(() => {
    expect(usePendientesStore.getState().pendientes).toHaveLength(1);
    expect(usePendientesStore.getState().pendientes[0]).toMatchObject({ movId: 'm-ok', estado: 'PENDIENTE' });
  });
  expect(mockWaitForPendingWrites).not.toHaveBeenCalled();
  expect(mockGetDocFromServer).not.toHaveBeenCalled();
});
