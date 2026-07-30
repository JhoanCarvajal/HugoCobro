import { renderHook, waitFor } from '@testing-library/react-native';
import { useSincronizacion } from '../useSincronizacion';
import { usePendientesStore } from '../../../stores/pendientesStore';
import { useSessionStore } from '../../../stores/sessionStore';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  waitForPendingWrites: jest.fn(() => Promise.resolve()),
  getDocFromServer: jest.fn((ref: { id: string }) => {
    if (ref.id === 'm-ajeno' || ref.id === 'm-error') return Promise.reject(new Error('permission-denied'));
    return Promise.resolve({ exists: () => ref.id !== 'm-perdido' });
  }),
  doc: jest.fn((_db, ...partes: string[]) => ({ id: partes[partes.length - 1] })),
}));
jest.mock('../../../config/modo', () => ({ MODO_OFFLINE_HABILITADO: true }));
jest.mock('../useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../lib/firebase', () => ({ db: {} }));

const p = (movId: string, uid = 'u1') => ({ movId, uid, tipo: 'ABONO' as const, monto: 5000, etiqueta: 'Abono',
  negocioId: 'n1', rutaId: 'r1', creditoId: 'c1', capturadoEn: 1 });

beforeEach(() => {
  usePendientesStore.setState({ pendientes: [] });
  useSessionStore.setState({ usuario: { uid: 'u1' } as never });
});

it('confirma los entregados y marca FALLIDO lo que el servidor no tiene', async () => {
  usePendientesStore.getState().agregar(p('m-ok'));
  usePendientesStore.getState().agregar(p('m-perdido'));
  await renderHook(() => useSincronizacion());
  await waitFor(() => {
    const restantes = usePendientesStore.getState().pendientes;
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ movId: 'm-perdido', estado: 'FALLIDO' });
  });
});

it('un pendiente ajeno que lanza no aborta la verificación de los propios (el bucle no muere)', async () => {
  // m-ajeno quedó en el store de otra sesión en el mismo dispositivo (uid distinto): no se verifica, su lectura
  // ni siquiera se intenta. m-error SÍ es propio pero su lectura lanza (red/permiso transitorio): debe
  // quedar PENDIENTE (no FALLIDO) y NO debe impedir que m-ok-2, que viene después, se verifique.
  usePendientesStore.getState().agregar(p('m-ajeno', 'otro-uid'));
  usePendientesStore.getState().agregar(p('m-error'));
  usePendientesStore.getState().agregar(p('m-ok-2'));
  await renderHook(() => useSincronizacion());
  await waitFor(() => {
    const restantes = usePendientesStore.getState().pendientes;
    expect(restantes.some((x) => x.movId === 'm-ok-2')).toBe(false); // se retiró: el bucle no murió
  });
  const restantes = usePendientesStore.getState().pendientes;
  expect(restantes).toHaveLength(2);
  expect(restantes.find((x) => x.movId === 'm-ajeno')).toMatchObject({ estado: 'PENDIENTE' });
  expect(restantes.find((x) => x.movId === 'm-error')).toMatchObject({ estado: 'PENDIENTE' });
});
