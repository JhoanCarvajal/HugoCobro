import { fireEvent, render } from '@testing-library/react-native';
import { FormRefinanciar } from '../FormRefinanciar';

const credito = { saldoPendiente: 40000, nombreCliente: 'Ana' } as never;

it('previsualiza el nuevo crédito y refinancia con saldo + adicional', async () => {
  const onRefinanciar = jest.fn();
  const { getByText, getByTestId } = await render(
    <FormRefinanciar credito={credito} conectado guardando={false} onRefinanciar={onRefinanciar} onCancelar={() => {}} />);
  await fireEvent.changeText(getByTestId('interes'), '20');
  await fireEvent.changeText(getByTestId('cuotas'), '12');
  await fireEvent.changeText(getByTestId('money-input'), '60000'); // dinero adicional
  // saldo 40000 + adicional 60000 = 100000 al 20% → total 120000
  expect(getByText('$120.000')).toBeTruthy();
  await fireEvent.press(getByText('Refinanciar'));
  expect(onRefinanciar).toHaveBeenCalledWith(expect.objectContaining({
    interesPct: 20, numCuotas: 12, tipoCobro: 'DIARIO', dineroAdicional: 60000 }));
});

it('sin conexión no permite refinanciar', async () => {
  const { getByText } = await render(
    <FormRefinanciar credito={credito} conectado={false} guardando={false} onRefinanciar={jest.fn()} onCancelar={() => {}} />);
  expect(getByText('Necesitas conexión')).toBeTruthy();
});
