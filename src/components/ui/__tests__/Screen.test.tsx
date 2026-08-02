import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Screen, paddingSafe } from '../Screen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));

describe('paddingSafe', () => {
  const insets = { top: 20, bottom: 10 };

  it('sin edges compensa arriba y abajo', () => {
    expect(paddingSafe(insets)).toEqual({ paddingTop: 20, paddingBottom: 10 });
  });

  it("edges=['top'] solo compensa arriba", () => {
    expect(paddingSafe(insets, ['top'])).toEqual({ paddingTop: 20, paddingBottom: 0 });
  });

  it("edges=['bottom'] solo compensa abajo", () => {
    expect(paddingSafe(insets, ['bottom'])).toEqual({ paddingTop: 0, paddingBottom: 10 });
  });
});

it('renderiza sus children', async () => {
  const { getByText } = await render(<Screen><Text>Hola</Text></Screen>);
  expect(getByText('Hola')).toBeTruthy();
});
