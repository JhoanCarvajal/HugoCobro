import { render } from '@testing-library/react-native';
import { Badge } from '../Badge';

it('muestra el texto', async () => {
  const { getByText } = await render(<Badge texto="VENCIDO" tono="peligro" />);
  expect(getByText('VENCIDO')).toBeTruthy();
});
