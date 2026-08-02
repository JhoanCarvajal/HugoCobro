import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Screen } from '../../src/components/ui/Screen';
import { ETIQUETA_ALERTA } from '../../src/features/alertas/etiquetas';
import { resolverAlerta } from '../../src/features/alertas/alertasService';
import { useAlertas } from '../../src/features/alertas/useAlertas';
import { db } from '../../src/lib/firebase';
import { toast } from '../../src/stores/toastStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';

export default function AdminAlertas() {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const { alertas, cargando } = useAlertas();
  const [resolviendo, setResolviendo] = useState<Set<string>>(new Set());

  if (!negocioId) return <CargandoPantalla />;
  if (cargando) return <CargandoPantalla />;

  async function marcarResuelta(id: string) {
    if (resolviendo.has(id)) return;
    setResolviendo((prev) => new Set(prev).add(id));
    try {
      await resolverAlerta(db, negocioId as string, id);
      toast.exito('Alerta resuelta');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setResolviendo((prev) => {
        const s = new Set(prev);
        s.delete(id);
        return s;
      });
    }
  }

  const ordenadas = [...alertas].sort((a, b) => Number(a.resuelta) - Number(b.resuelta));

  return (
    <Screen edges={['bottom']} sinPadding>
      <View style={{ flex: 1, backgroundColor: theme.colors.fondo }}>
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
                <Button titulo="Marcar resuelta" variante="secundario" icono="ok"
                  onPress={() => { void marcarResuelta(item.id); }}
                  cargando={resolviendo.has(item.id)} deshabilitado={resolviendo.has(item.id)} />
              )}
            </Card>
          )}
          ListEmptyComponent={<EmptyState icono="ok" titulo="Sin alertas" descripcion="Todo en orden." />} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(2) },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.texto, marginBottom: theme.spacing(2) },
  resuelta: { fontSize: theme.fontSize.xs, color: theme.colors.exito, fontWeight: '700' },
});
