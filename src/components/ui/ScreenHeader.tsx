import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

export function ScreenHeader(p: { titulo: string; accionDerecha?: ReactNode }) {
  return (
    <View style={s.fila}>
      <Text style={s.titulo}>{p.titulo}</Text>
      {p.accionDerecha ? <View>{p.accionDerecha}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fila: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: theme.spacing(3),
  },
  titulo: { fontSize: theme.fontSize.xl, fontWeight: '700', color: theme.colors.texto },
});
