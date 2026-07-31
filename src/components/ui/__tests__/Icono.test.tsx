import { render } from '@testing-library/react-native';
import { Icono, MAPA_ICONOS } from '../Icono';

it('mapea nombres semánticos a iconos de Ionicons', () => {
  expect(MAPA_ICONOS.cobrar).toBe('cash');
  expect(MAPA_ICONOS.ok).toBe('checkmark-circle');
  expect(MAPA_ICONOS.error).toBe('close-circle');
  expect(MAPA_ICONOS.ruta).toBe('map');
});

it('renderiza sin crash y respeta testID', async () => {
  const { getByTestId } = await render(<Icono nombre="cobrar" testID="ic" />);
  expect(getByTestId('ic')).toBeTruthy();
});
