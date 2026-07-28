import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

const TONOS = { exito: theme.colors.exito, alerta: theme.colors.alerta, peligro: theme.colors.peligro, neutro: theme.colors.textoSuave };

export function Badge(p: { texto: string; tono: keyof typeof TONOS }) {
  return (
    <View style={[s.badge, { backgroundColor: TONOS[p.tono] }]}>
      <Text style={s.texto}>{p.texto}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1), alignSelf: 'flex-start' },
  texto: { color: '#fff', fontSize: theme.fontSize.xs, fontWeight: '700' },
});
