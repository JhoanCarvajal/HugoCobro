import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ScreenHeader } from '../ScreenHeader';

it('muestra el título y la acción derecha', async () => {
  const { getByText } = await render(
    <ScreenHeader titulo="Caja" accionDerecha={<Text>Editar</Text>} />,
  );
  expect(getByText('Caja')).toBeTruthy();
  expect(getByText('Editar')).toBeTruthy();
});
