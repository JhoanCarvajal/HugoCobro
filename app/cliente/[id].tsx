import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { FormCliente } from '../../src/components/FormCliente';
import { Button } from '../../src/components/ui/Button';
import { editarCliente } from '../../src/features/clientes/clientesService';
import { useClientesRuta } from '../../src/features/clientes/useClientesRuta';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { theme } from '../../src/theme';
import type { NuevoCliente } from '../../src/features/clientes/clientesSchema';

export default function EditarCliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);
  const { clientes } = useClientesRuta(ruta?.id ?? null, 'todos');
  const cliente = clientes.find((c) => c.id === id);
  if (!cliente || !usuario?.negocioId) return null;

  async function guardar(datos: NuevoCliente, activo: boolean) {
    setGuardando(true);
    try {
      await editarCliente(db, usuario!.negocioId!, cliente!.id, { ...datos, activo });
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <FormCliente inicial={cliente} conectado={conectado} guardando={guardando}
        onGuardar={(d, a) => { void guardar(d, a); }} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="+ Nuevo crédito para este cliente" variante="secundario"
          onPress={() => router.push({ pathname: '/credito/nuevo', params: { clienteId: cliente.id, nombre: `${cliente.nombre} ${cliente.apellido}` } })} />
      </View>
    </View>
  );
}
