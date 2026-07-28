import { Text } from 'react-native';
import { formatearMoneda } from '../../utils/dinero';
import { theme } from '../../theme';

export function Money(p: { valor: number; grande?: boolean }) {
  return (
    <Text style={{ fontWeight: '700', color: theme.colors.texto,
      fontSize: p.grande ? theme.fontSize.xl : theme.fontSize.md }}>
      {formatearMoneda(p.valor)}
    </Text>
  );
}
