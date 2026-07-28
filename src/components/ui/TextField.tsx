import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { theme } from '../../theme';

export function TextField({ etiqueta, error, ...props }: TextInputProps & { etiqueta: string; error?: string }) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <TextInput style={[s.input, !!error && { borderColor: theme.colors.peligro }]}
        placeholderTextColor={theme.colors.textoSuave} {...props} />
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  input: { borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius.sm,
    padding: theme.spacing(3), fontSize: theme.fontSize.md, backgroundColor: theme.colors.tarjeta },
  error: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, marginTop: theme.spacing(1) },
});
