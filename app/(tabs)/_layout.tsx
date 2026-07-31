import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import type { ColorValue } from 'react-native';
import { useSincronizacion } from '../../src/features/conexion/useSincronizacion';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { debeMostrarSelectorRutas } from '../../src/features/rutas/visibilidadSelector';
import { Icono, NombreIcono } from '../../src/components/ui/Icono';
import { theme } from '../../src/theme';

const icono = (nombre: NombreIcono) => ({ color, size }: { color: ColorValue; size: number }) => (
  <Icono nombre={nombre} color={color as string} tamaño={size} />
);

export default function TabsLayout() {
  useSincronizacion();
  const rol = useSessionStore((s) => s.usuario?.rol);
  const { rutas } = useRutas();
  const ruta = useRutaStore((s) => s.ruta);
  const seleccionar = useRutaStore((s) => s.seleccionar);
  const esTrabajador = rol === 'trabajador';
  const mostrarRutas = debeMostrarSelectorRutas(rol, rutas.length);

  useEffect(() => {
    if (esTrabajador && rutas.length > 0 && !ruta) seleccionar(rutas[0]);
  }, [esTrabajador, rutas, ruta, seleccionar]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primario,
        tabBarInactiveTintColor: theme.colors.textoSuave,
      }}
    >
      <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: mostrarRutas ? undefined : null, tabBarIcon: icono('ruta') }} />
      <Tabs.Screen name="index" options={{ title: 'Cobros', tabBarIcon: icono('cobrar') }} />
      <Tabs.Screen name="caja" options={{ title: 'Caja', tabBarIcon: icono('caja') }} />
      <Tabs.Screen name="resumen" options={{ title: 'Resumen', tabBarIcon: icono('resumen') }} />
      <Tabs.Screen name="cuadre" options={{ title: 'Cuadre', href: esTrabajador ? null : undefined, tabBarIcon: icono('cuadre') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icono('perfil') }} />
    </Tabs>
  );
}
