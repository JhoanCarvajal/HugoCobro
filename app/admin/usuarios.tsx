import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { FormUsuario } from '../../src/components/FormUsuario';
import { Screen } from '../../src/components/ui/Screen';
import { crearUsuario, editarUsuario } from '../../src/features/usuarios/usuariosService';
import { useUsuariosNegocio } from '../../src/features/usuarios/useUsuariosNegocio';
import { functions } from '../../src/lib/firebase';
import { toast } from '../../src/stores/toastStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { Usuario } from '../../src/types/models';
import { theme } from '../../src/theme';

const ROLES: Record<string, string> = { admin: 'Administrador', supervisor: 'Supervisor', trabajador: 'Trabajador' };

export default function AdminUsuarios() {
  const usuario = useSessionStore((s) => s.usuario);
  const { usuarios, cargando } = useUsuariosNegocio();
  const [editando, setEditando] = useState<Usuario | 'nuevo' | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!usuario?.negocioId || cargando) return <CargandoPantalla />;

  async function crear(d: {
    email: string; contrasena: string; nombre: string; apellido: string;
    telefono: string; documento: string; rol: 'supervisor' | 'trabajador';
  }) {
    setGuardando(true);
    try {
      await crearUsuario(functions, { ...d, negocioId: usuario!.negocioId! });
      setEditando(null);
      toast.exito('Usuario creado');
    }
    catch (e) { toast.error((e as Error).message); }
    finally { setGuardando(false); }
  }
  async function editar(uid: string, d: { rol?: 'supervisor' | 'trabajador'; activo?: boolean }) {
    setGuardando(true);
    try {
      await editarUsuario(functions, { uid, ...d });
      setEditando(null);
      toast.exito('Usuario actualizado');
    }
    catch (e) { toast.error((e as Error).message); }
    finally { setGuardando(false); }
  }

  if (editando) {
    return (
      <Screen edges={['bottom']} sinPadding>
        <FormUsuario inicial={editando === 'nuevo' ? undefined : editando} guardando={guardando}
          onCrear={(d) => { void crear(d); }}
          onEditar={(d) => { if (editando !== 'nuevo') void editar(editando.uid, d); }} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} sinPadding>
      <View style={s.caja}>
        <FlatList data={usuarios} keyExtractor={(u) => u.uid} contentContainerStyle={{ padding: theme.spacing(3) }}
          renderItem={({ item }) => (
            <Pressable style={s.fila} onPress={() => item.rol !== 'admin' && setEditando(item)}>
              <View style={{ flex: 1 }}>
                <Text style={s.nombre}>{item.nombre} {item.apellido}</Text>
                <Text style={s.detalle}>{ROLES[item.rol] ?? item.rol}</Text>
              </View>
              {!item.activo && <Badge texto="INACTIVO" tono="peligro" />}
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState icono="cliente" titulo="Sin usuarios"
              accion={{ titulo: 'Nuevo usuario', onPress: () => setEditando('nuevo') }} />
          } />
        <View style={{ padding: theme.spacing(3) }}>
          <Button titulo="Nuevo usuario" icono="agregar" onPress={() => setEditando('nuevo')} />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
});
