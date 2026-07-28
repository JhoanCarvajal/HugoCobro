import { render } from '@testing-library/react-native';
import { FilaCredito } from '../FilaCredito';

const base = { id: 'c1', rutaId: 'r1', clienteId: 'cl1', nombreCliente: 'Ana Diaz',
  montoPrestado: 100000, interesPct: 20, totalAPagar: 120000, numCuotas: 24, valorCuota: 5000,
  tipoCobro: 'DIARIO' as const, fechaInicio: '2026-07-01', fechaFinEstimada: '2026-07-24',
  observacion: '', estado: 'ACTIVO' as const, totalAbonado: 15000, saldoPendiente: 105000,
  refinanciaDeId: null, saldoTransferido: null, dineroAdicional: null, refinanciadoPorId: null,
  creadoEn: 1, creadoPor: 'a' };

it('muestra atraso cuando debe más de lo abonado', async () => {
  const { getByText } = await render(<FilaCredito credito={base} hoy="2026-07-05" onPress={() => {}} />);
  expect(getByText('Ana Diaz')).toBeTruthy();
  expect(getByText(/ATRASO/)).toBeTruthy(); // esperado 25000, abonado 15000
});

it('muestra VENCIDO pasada la fecha fin con saldo', async () => {
  const { getByText } = await render(<FilaCredito credito={base} hoy="2026-08-01" onPress={() => {}} />);
  expect(getByText('VENCIDO')).toBeTruthy();
});
