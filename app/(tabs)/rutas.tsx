import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Money } from '../../src/components/ui/Money';
import { Screen } from '../../src/components/ui/Screen';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

export default function Rutas() {
  const router = useRouter();
  const { rutas, cargando } = useRutas();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const seleccionar = useRutaStore((s) => s.seleccionar);
  const puedeVerSaldo = tienePermiso(usuario, negocio, 'verSaldoCaja');

  if (cargando) return <CargandoPantalla />;

  return (
    <Screen edges={['top']}>
      <ScreenHeader titulo="Rutas" />
      <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ paddingVertical: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => { seleccionar(item); router.push('/(tabs)'); }}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.nombre}</Text>
              {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
            </View>
            {puedeVerSaldo && <Money valor={item.saldoActual} />}
          </Pressable>
        )}
        ListEmptyComponent={
          <EmptyState icono="ruta" titulo="Sin rutas asignadas"
            descripcion="Cuando tengas rutas asignadas aparecerán aquí." />
        } />
    </Screen>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
});
