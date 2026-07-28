import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatearMoneda, parsearMonto } from '../../utils/dinero';
import { theme } from '../../theme';

export function MoneyInput(p: {
  etiqueta: string; valor: number | null;
  onCambio: (v: number | null) => void; error?: string;
}) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{p.etiqueta}</Text>
      <TextInput
        testID="money-input"
        keyboardType="number-pad"
        value={p.valor === null ? '' : formatearMoneda(p.valor)}
        onChangeText={(t) => p.onCambio(parsearMonto(t))}
        style={[s.input, !!p.error && { borderColor: theme.colors.peligro }]}
      />
      {!!p.error && <Text style={s.error}>{p.error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  input: { borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius.sm,
    padding: theme.spacing(3), fontSize: theme.fontSize.lg, fontWeight: '700',
    backgroundColor: theme.colors.tarjeta },
  error: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, marginTop: theme.spacing(1) },
});
