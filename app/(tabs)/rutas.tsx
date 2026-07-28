import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Money } from '../../src/components/ui/Money';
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

  return (
    <View style={s.caja}>
      <Text style={s.titulo}>Rutas</Text>
      <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => { seleccionar(item); router.push('/(tabs)'); }}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.nombre}</Text>
              {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
            </View>
            {puedeVerSaldo && <Money valor={item.saldoActual} />}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={s.detalle}>{cargando ? 'Cargando…' : 'Sin rutas asignadas'}</Text>} />
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '800', margin: theme.spacing(3), color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
