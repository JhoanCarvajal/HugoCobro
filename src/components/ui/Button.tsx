import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { Icono, NombreIcono } from './Icono';

const FONDOS = { primario: theme.colors.primario, secundario: theme.colors.tarjeta, peligro: theme.colors.peligro };

export function Button(p: {
  titulo: string; onPress: () => void;
  variante?: 'primario' | 'secundario' | 'peligro';
  deshabilitado?: boolean; cargando?: boolean;
  icono?: NombreIcono;
}) {
  const variante = p.variante ?? 'primario';
  const inactivo = p.deshabilitado || p.cargando;
  const colorTexto = variante === 'secundario' ? theme.colors.texto : theme.colors.textoInverso;
  return (
    <Pressable
      onPress={p.onPress}
      disabled={inactivo}
      style={[s.base, { backgroundColor: inactivo ? theme.colors.deshabilitado : FONDOS[variante] },
        variante === 'secundario' && s.secundario]}
    >
      {p.cargando ? <ActivityIndicator color={theme.colors.textoInverso} /> : (
        <View style={s.fila}>
          {p.icono && <Icono nombre={p.icono} tamaño={theme.iconSize.sm} color={colorTexto} testID="btn-icono" />}
          <Text style={[s.texto, { color: colorTexto }]}>{p.titulo}</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { padding: theme.spacing(3), borderRadius: theme.radius.md, alignItems: 'center' },
  secundario: { borderWidth: 1, borderColor: theme.colors.borde },
  fila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) },
  texto: { color: theme.colors.textoInverso, fontSize: theme.fontSize.md, fontWeight: '600' },
});
