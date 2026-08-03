import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { Card } from '../../src/components/ui/Card';
import { Icono } from '../../src/components/ui/Icono';
import { Screen } from '../../src/components/ui/Screen';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { useAlertas } from '../../src/features/alertas/useAlertas';
import { logout } from '../../src/features/auth/authService';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
import { theme } from '../../src/theme';

const ROLES: Record<string, string> = {
  admin: 'Administrador', supervisor: 'Supervisor', trabajador: 'Trabajador', superadmin: 'Superadmin',
};

export default function Perfil() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const router = useRouter();
  const { pendientes } = useAlertas();
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  async function cerrarSesion() {
    if (cerrandoSesion) return;
    setCerrandoSesion(true);
    try {
      await logout();
      // en éxito la navegación la maneja el guard de auth del root; no hace falta toast
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCerrandoSesion(false);
    }
  }

  if (!usuario) return <CargandoPantalla />;
  return (
    <Screen edges={['top']}>
      <ScreenHeader titulo="Perfil" />
      <View style={s.caja}>
        <Card>
          <Text style={s.nombre}>{usuario.nombre} {usuario.apellido}</Text>
          <Text style={s.dato}>{ROLES[usuario.rol]}</Text>
          {!!negocio && <Text style={s.dato}>{negocio.nombre}</Text>}
        </Card>
        {usuario.rol === 'admin' && (
          <Card>
            <Text style={s.seccion}>Administración</Text>
            {[
              ['Rutas', '/admin/rutas', 0], ['Usuarios', '/admin/usuarios', 0],
              ['Permisos', '/admin/permisos', 0], ['Alertas', '/admin/alertas', pendientes],
            ].map(([texto, ruta, n]) => (
              <Pressable key={ruta as string} style={s.item} onPress={() => router.push(ruta as string)}>
                <Text style={s.itemTexto}>{texto}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                  {(n as number) > 0 && <Badge texto={String(n)} tono="peligro" />}
                  <Icono nombre="chevron" tamaño={theme.iconSize.md} color={theme.colors.textoSuave} />
                </View>
              </Pressable>
            ))}
          </Card>
        )}
        <Button titulo="Cerrar sesión" variante="peligro" icono="cerrar"
          onPress={() => { void cerrarSesion(); }} cargando={cerrandoSesion} deshabilitado={cerrandoSesion} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, paddingVertical: theme.spacing(4), gap: theme.spacing(4) },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  dato: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  seccion: { fontSize: theme.fontSize.sm, fontWeight: '700', color: theme.colors.textoSuave, marginBottom: theme.spacing(2) },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.spacing(3),
    borderTopWidth: 1, borderColor: theme.colors.borde },
  itemTexto: { fontSize: theme.fontSize.md, color: theme.colors.texto },
});
