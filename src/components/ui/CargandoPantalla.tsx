import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { theme } from '../../theme';

export function CargandoPantalla() {
  return (
    <View style={s.contenedor}>
      <ActivityIndicator
        size="large"
        color={theme.colors.primario}
        testID="cargando-pantalla"
      />
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.fondo,
  },
});
