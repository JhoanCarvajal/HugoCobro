import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../src/components/ui/Button';
import { Screen } from '../src/components/ui/Screen';
import { logout } from '../src/features/auth/authService';
import { theme } from '../src/theme';

export default function Suspendido() {
  return (
    <Screen sinPadding>
      <View style={s.caja}>
        <Text style={s.icono}>⏸️</Text>
        <Text style={s.texto}>Su servicio está suspendido.{'\n'}Comuníquese con el superadministrador de la plataforma.</Text>
        <Button titulo="Cerrar sesión" variante="secundario" onPress={() => { void logout(); }} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, justifyContent: 'center', padding: theme.spacing(8), gap: theme.spacing(4), backgroundColor: theme.colors.fondo },
  icono: { fontSize: 48, textAlign: 'center' },
  texto: { fontSize: theme.fontSize.lg, textAlign: 'center', color: theme.colors.texto },
});
