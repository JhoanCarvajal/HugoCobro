import { StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../config/modo';
import { useConectividad } from '../features/conexion/useConectividad';
import { usePendientesStore } from '../stores/pendientesStore';
import { theme } from '../theme';

export function BannerConexion() {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);

  if (MODO_OFFLINE_HABILITADO) {
    const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE').length;
    const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO').length;
    if (fallidos > 0) return (
      <View style={[s.banner, { backgroundColor: theme.colors.peligro }]}>
        <Text style={s.texto}>⚠️ {fallidos} movimiento(s) NO sincronizados — revisar en Caja</Text>
      </View>
    );
    if (!conectado) return (
      <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
        <Text style={s.texto}>📴 Sin conexión{enCola ? ` — ${enCola} por sincronizar` : ''}</Text>
      </View>
    );
    return null;
  }

  // Modo solo-online: sin contadores de pendientes/fallidos (no existen en este modo).
  if (!conectado) return (
    <View style={[s.banner, { backgroundColor: theme.colors.alerta }]}>
      <Text style={s.texto}>📴 Sin conexión — las operaciones están deshabilitadas</Text>
    </View>
  );
  return null;
}

const s = StyleSheet.create({
  banner: { padding: theme.spacing(2), alignItems: 'center' },
  texto: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: '600' },
});
