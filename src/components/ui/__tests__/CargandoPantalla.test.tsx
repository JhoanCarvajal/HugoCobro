import { render } from '@testing-library/react-native';
import { CargandoPantalla } from '../CargandoPantalla';

it('renderiza un indicador centrado', async () => {
  const { getByTestId } = await render(<CargandoPantalla />);
  expect(getByTestId('cargando-pantalla')).toBeTruthy();
});
