import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ETIQUETA_ALERTA } from '../../src/features/alertas/etiquetas';
import { resolverAlerta } from '../../src/features/alertas/alertasService';
import { useAlertas } from '../../src/features/alertas/useAlertas';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

export default function AdminAlertas() {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const { alertas } = useAlertas();
  if (!negocioId) return null;
  const ordenadas = [...alertas].sort((a, b) => Number(a.resuelta) - Number(b.resuelta));

  return (
    <FlatList data={ordenadas} keyExtractor={(a) => a.id}
      style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}
      renderItem={({ item }) => (
        <Card style={{ marginBottom: theme.spacing(2), opacity: item.resuelta ? 0.6 : 1 }}>
          <View style={s.fila}>
            <Badge texto={ETIQUETA_ALERTA[item.tipo]} tono={item.resuelta ? 'neutro' : 'peligro'} />
            {item.resuelta && <Text style={s.resuelta}>Resuelta</Text>}
          </View>
          <Text style={s.detalle}>{item.detalle || 'Anomalía detectada'}</Text>
          {!item.resuelta && (
            <Button titulo="Marcar resuelta" variante="secundario"
              onPress={() => { void resolverAlerta(db, negocioId, item.id); }} />
          )}
        </Card>
      )}
      ListEmptyComponent={<Text style={s.vacio}>Sin alertas. Todo en orden.</Text>} />
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(2) },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.texto, marginBottom: theme.spacing(2) },
  resuelta: { fontSize: theme.fontSize.xs, color: theme.colors.exito, fontWeight: '700' },
  vacio: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
