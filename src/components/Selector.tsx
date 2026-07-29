import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

export function Selector(p: {
  etiqueta: string; valor: string | null;
  opciones: { valor: string; texto: string }[];
  onCambio: (v: string) => void; testIDPrefijo?: string;
}) {
  return (
    <View style={s.caja}>
      <Text style={s.etiqueta}>{p.etiqueta}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.fila}>
        {p.opciones.map((o) => (
          <Pressable key={o.valor} testID={`${p.testIDPrefijo ?? 'sel'}-${o.valor}`}
            onPress={() => p.onCambio(o.valor)}
            style={[s.chip, p.valor === o.valor && s.chipActivo]}>
            <Text style={[s.chipTexto, p.valor === o.valor && { color: '#fff' }]}>{o.texto}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { marginBottom: theme.spacing(3) },
  etiqueta: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(1) },
  fila: { gap: theme.spacing(2) },
  chip: { paddingHorizontal: theme.spacing(3), paddingVertical: theme.spacing(2), borderRadius: theme.radius.sm,
    borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.tarjeta },
  chipActivo: { backgroundColor: theme.colors.primario, borderColor: theme.colors.primario },
  chipTexto: { color: theme.colors.texto, fontWeight: '600', fontSize: theme.fontSize.sm },
});
