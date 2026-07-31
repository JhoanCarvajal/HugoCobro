import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Screen } from '../Screen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
}));

it('renderiza sus children', async () => {
  const { getByText } = await render(<Screen><Text>Hola</Text></Screen>);
  expect(getByText('Hola')).toBeTruthy();
});
