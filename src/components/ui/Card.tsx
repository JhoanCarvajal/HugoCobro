import { StyleSheet, View, type ViewProps } from 'react-native';
import { theme } from '../../theme';

export function Card({ style, ...props }: ViewProps) {
  return <View style={[s.card, style]} {...props} />;
}

const s = StyleSheet.create({
  card: { backgroundColor: theme.colors.tarjeta, borderRadius: theme.radius.md,
    padding: theme.spacing(4), borderWidth: 1, borderColor: theme.colors.borde },
});
