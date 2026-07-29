import { Redirect, Stack } from 'expo-router';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function AdminLayout() {
  const rol = useSessionStore((s) => s.usuario?.rol);
  if (rol !== 'admin' && rol !== 'superadmin') return <Redirect href="/(tabs)" />;
  return (
    <Stack screenOptions={{ headerShown: true, headerBackTitle: 'Perfil' }}>
      <Stack.Screen name="rutas" options={{ title: 'Rutas' }} />
      <Stack.Screen name="usuarios" options={{ title: 'Usuarios' }} />
      <Stack.Screen name="permisos" options={{ title: 'Permisos' }} />
      <Stack.Screen name="alertas" options={{ title: 'Alertas' }} />
    </Stack>
  );
}
