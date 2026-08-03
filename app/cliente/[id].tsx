import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { FormCliente } from '../../src/components/FormCliente';
import { Button } from '../../src/components/ui/Button';
import { Screen } from '../../src/components/ui/Screen';
import { editarCliente } from '../../src/features/clientes/clientesService';
import { useCliente } from '../../src/features/clientes/useCliente';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
import { theme } from '../../src/theme';
import type { NuevoCliente } from '../../src/features/clientes/clientesSchema';

export default function EditarCliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);
  const { cliente, cargando } = useCliente(id ?? null);

  if (!usuario?.negocioId) return null;
  if (cargando) {
    return (
      <Screen sinPadding>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo }}>
          <ActivityIndicator />
        </View>
      </Screen>
    );
  }
  if (!cliente) {
    return (
      <Screen sinPadding>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing(4), backgroundColor: theme.colors.fondo }}>
          <Text style={{ color: theme.colors.texto, marginBottom: theme.spacing(3), textAlign: 'center' }}>
            No se encontró el cliente.
          </Text>
          <Button titulo="Volver" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  async function guardar(datos: NuevoCliente, activo: boolean) {
    setGuardando(true);
    try {
      await editarCliente(db, usuario!.negocioId!, cliente!.id, { ...datos, activo });
      toast.exito('Cliente actualizado');
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Screen sinPadding>
      <View style={{ flex: 1 }}>
        <FormCliente inicial={cliente} conectado={conectado} guardando={guardando}
          onGuardar={(d, a) => { void guardar(d, a); }} />
        <View style={{ padding: theme.spacing(3) }}>
          <Button titulo="+ Nuevo crédito para este cliente" variante="secundario"
            onPress={() => router.push({ pathname: '/credito/nuevo', params: { clienteId: cliente.id, nombre: `${cliente.nombre} ${cliente.apellido}` } })} />
        </View>
      </View>
    </Screen>
  );
}
