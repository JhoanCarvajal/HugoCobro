import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { FormRuta } from '../../src/components/FormRuta';
import { actualizarRuta, crearRuta } from '../../src/features/rutas/rutasService';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useUsuariosNegocio } from '../../src/features/usuarios/useUsuariosNegocio';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { Ruta } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function AdminRutas() {
  const usuario = useSessionStore((s) => s.usuario);
  const { rutas } = useRutas();
  const { usuarios } = useUsuariosNegocio();
  const [editando, setEditando] = useState<Ruta | 'nueva' | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!usuario?.negocioId) return null;

  async function guardar(datos: { nombre: string; trabajadorId: string; supervisorId: string }, activa: boolean) {
    setGuardando(true);
    try {
      if (editando === 'nueva') {
        await crearRuta(db, usuario!.negocioId!, datos, usuario!.uid);
      } else if (editando) {
        await actualizarRuta(db, usuario!.negocioId!, editando.id, { ...datos, activa });
      }
      setEditando(null);
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally { setGuardando(false); }
  }

  if (editando) {
    return <FormRuta inicial={editando === 'nueva' ? undefined : editando} usuarios={usuarios}
      guardando={guardando} onGuardar={(d, a) => { void guardar(d, a); }} />;
  }

  return (
    <View style={s.caja}>
      <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        renderItem={({ item }) => (
          <Pressable style={s.fila} onPress={() => setEditando(item)}>
            <Text style={s.nombre}>{item.nombre}</Text>
            {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={s.vacio}>Sin rutas. Crea la primera.</Text>} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="+ Nueva ruta" onPress={() => setEditando('nueva')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: theme.colors.tarjeta, padding: theme.spacing(4), borderRadius: theme.radius.md,
    marginBottom: theme.spacing(2), borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  vacio: { textAlign: 'center', color: theme.colors.textoSuave, marginTop: theme.spacing(8) },
});
