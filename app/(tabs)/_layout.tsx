import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useSincronizacion } from '../../src/features/conexion/useSincronizacion';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { debeMostrarSelectorRutas } from '../../src/features/rutas/visibilidadSelector';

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
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="rutas" options={{ title: 'Rutas', href: mostrarRutas ? undefined : null }} />
      <Tabs.Screen name="index" options={{ title: 'Cobros' }} />
      <Tabs.Screen name="caja" options={{ title: 'Caja' }} />
      <Tabs.Screen name="resumen" options={{ title: 'Resumen' }} />
      <Tabs.Screen name="cuadre" options={{ title: 'Cuadre', href: esTrabajador ? null : undefined }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
