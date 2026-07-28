import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../../theme';

const FONDOS = { primario: theme.colors.primario, secundario: theme.colors.tarjeta, peligro: theme.colors.peligro };

export function Button(p: {
  titulo: string; onPress: () => void;
  variante?: 'primario' | 'secundario' | 'peligro';
  deshabilitado?: boolean; cargando?: boolean;
}) {
  const variante = p.variante ?? 'primario';
  const inactivo = p.deshabilitado || p.cargando;
  return (
    <Pressable
      onPress={p.onPress}
      disabled={inactivo}
      style={[s.base, { backgroundColor: inactivo ? theme.colors.deshabilitado : FONDOS[variante] },
        variante === 'secundario' && s.secundario]}
    >
      {p.cargando ? <ActivityIndicator color="#fff" /> : (
        <Text style={[s.texto, variante === 'secundario' && { color: theme.colors.texto }]}>{p.titulo}</Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { padding: theme.spacing(3), borderRadius: theme.radius.md, alignItems: 'center' },
  secundario: { borderWidth: 1, borderColor: theme.colors.borde },
  texto: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: '600' },
});
