import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { logout } from '../../src/features/auth/authService';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

const ROLES: Record<string, string> = {
  admin: 'Administrador', supervisor: 'Supervisor', trabajador: 'Trabajador', superadmin: 'Superadmin',
};

export default function Perfil() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  if (!usuario) return null;
  return (
    <View style={s.caja}>
      <Card>
        <Text style={s.nombre}>{usuario.nombre} {usuario.apellido}</Text>
        <Text style={s.dato}>{ROLES[usuario.rol]}</Text>
        {!!negocio && <Text style={s.dato}>{negocio.nombre}</Text>}
      </Card>
      <Button titulo="Cerrar sesión" variante="peligro" onPress={() => { void logout(); }} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, padding: theme.spacing(4), gap: theme.spacing(4), backgroundColor: theme.colors.fondo },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  dato: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
});
