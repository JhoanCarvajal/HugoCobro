import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { FormRuta } from '../../src/components/FormRuta';
import { Screen } from '../../src/components/ui/Screen';
import { actualizarRuta, crearRuta } from '../../src/features/rutas/rutasService';
import { useRutas } from '../../src/features/rutas/useRutas';
import { useUsuariosNegocio } from '../../src/features/usuarios/useUsuariosNegocio';
import { db } from '../../src/lib/firebase';
import { toast } from '../../src/stores/toastStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { Ruta } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function AdminRutas() {
  const usuario = useSessionStore((s) => s.usuario);
  const { rutas, cargando } = useRutas();
  const { usuarios } = useUsuariosNegocio();
  const [editando, setEditando] = useState<Ruta | 'nueva' | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!usuario?.negocioId || cargando) return <CargandoPantalla />;

  async function guardar(datos: { nombre: string; trabajadorId: string; supervisorId: string }, activa: boolean) {
    setGuardando(true);
    try {
      if (editando === 'nueva') {
        await crearRuta(db, usuario!.negocioId!, datos, usuario!.uid);
      } else if (editando) {
        await actualizarRuta(db, usuario!.negocioId!, editando.id, { ...datos, activa });
      }
      setEditando(null);
      toast.exito('Ruta guardada');
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setGuardando(false); }
  }

  if (editando) {
    return (
      <Screen edges={['bottom']} sinPadding>
        <FormRuta inicial={editando === 'nueva' ? undefined : editando} usuarios={usuarios}
          guardando={guardando} onGuardar={(d, a) => { void guardar(d, a); }} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} sinPadding>
      <View style={s.caja}>
        <FlatList data={rutas} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: theme.spacing(3) }}
          renderItem={({ item }) => (
            <Pressable style={s.fila} onPress={() => setEditando(item)}>
              <Text style={s.nombre}>{item.nombre}</Text>
              {!item.activa && <Badge texto="INACTIVA" tono="neutro" />}
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState icono="ruta" titulo="Sin rutas" descripcion="Crea la primera."
              accion={{ titulo: 'Nueva ruta', onPress: () => setEditando('nueva') }} />
          } />
        <View style={{ padding: theme.spacing(3) }}>
          <Button titulo="Nueva ruta" icono="agregar" onPress={() => setEditando('nueva')} />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: theme.colors.tarjeta, padding: theme.spacing(4), borderRadius: theme.radius.md,
    marginBottom: theme.spacing(2), borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
});
