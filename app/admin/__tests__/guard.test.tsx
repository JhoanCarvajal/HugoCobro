import { render } from '@testing-library/react-native';
import AdminLayout from '../_layout';
import { useSessionStore } from '../../../src/stores/sessionStore';

jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  const Stack = ({ children }: never) => children;
  Stack.Screen = () => null;
  return {
    Stack,
    Redirect: ({ href }: { href: string }) => <Text>{`REDIRECT:${href}`}</Text>,
  };
});

it('redirige a /(tabs) si no es admin', async () => {
  useSessionStore.setState({ usuario: { rol: 'trabajador', negocioId: 'n1' } as never });
  const { toJSON } = await render(<AdminLayout />);
  expect(JSON.stringify(toJSON())).toContain('REDIRECT:/(tabs)');
});

it('deja pasar al admin', async () => {
  useSessionStore.setState({ usuario: { rol: 'admin', negocioId: 'n1' } as never });
  const { toJSON } = await render(<AdminLayout />);
  expect(JSON.stringify(toJSON() ?? '')).not.toContain('REDIRECT');
});
