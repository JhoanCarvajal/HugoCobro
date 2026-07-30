import { fireEvent, render } from '@testing-library/react-native';
import Cuadre from '../cuadre';
import { useRutaStore } from '../../../src/stores/rutaStore';
import { useSessionStore } from '../../../src/stores/sessionStore';

jest.mock('../../../src/lib/firebase', () => ({ functions: {} }));
jest.mock('../../../src/features/conexion/useConectividad', () => ({ useConectividad: () => true }));
jest.mock('../../../src/features/rutas/useRutas', () => ({
  useRutas: () => ({ rutas: [mockRuta], cargando: false }),
}));
jest.mock('../../../src/features/movimientos/useResumenDia', () => ({
  useResumenDia: () => ({
    resumen: { cobrado: 0, ingresado: 0, invertido: 0, gastado: 0, retirado: 0, prestado: 0, saldoInicioDia: 0, saldoFinDia: 0 },
    cargando: false,
  }),
}));
jest.mock('../../../src/features/cuadres/useCuadreVigente', () => ({
  useCuadreVigente: () => ({ cuadre: null, cargando: false }),
}));
jest.mock('../../../src/features/cuadres/cuadresService', () => ({ cerrarCuadre: jest.fn() }));
jest.mock('../../../src/utils/fecha', () => ({
  ...jest.requireActual('../../../src/utils/fecha'),
  hoyISO: () => '2026-07-30',
}));

const mockRuta = {
  id: 'r1', nombre: 'Ruta 1', trabajadorId: 't1', supervisorId: 's1', activa: true,
  saldoActual: 100000, creadoEn: 1, creadoPor: 'adm1',
} as never;

beforeEach(() => {
  useRutaStore.setState({ ruta: mockRuta } as never);
  useSessionStore.setState({
    usuario: { uid: 'u1', negocioId: 'n1', rol: 'admin' } as never,
    negocio: { zonaHoraria: 'America/Bogota' } as never,
  });
});

it('en el día en curso muestra Efectivo esperado y permite cerrar', async () => {
  const { getByText } = await render(<Cuadre />);
  expect(getByText('Efectivo esperado')).toBeTruthy();
  expect(getByText('Cerrar cuadre')).toBeTruthy();
});

it('al navegar a un día pasado oculta el esperado y el cierre, y avisa solo lectura', async () => {
  const { getByText, queryByText } = await render(<Cuadre />);
  await fireEvent.press(getByText('←'));               // 2026-07-29 (pasado)
  expect(queryByText('Efectivo esperado')).toBeNull();
  expect(queryByText('Cerrar cuadre')).toBeNull();
  expect(getByText(/Solo el día en curso puede cuadrarse/)).toBeTruthy();
});
