import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { FormCliente } from '../../src/components/FormCliente';
import { crearCliente } from '../../src/features/clientes/clientesService';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { NuevoCliente } from '../../src/features/clientes/clientesSchema';

export default function NuevoCliente() {
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);

  async function guardar(datos: NuevoCliente) {
    if (!usuario?.negocioId || !ruta) return;
    setGuardando(true);
    try {
      await crearCliente(db, usuario.negocioId, ruta.id, datos, usuario.uid);
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return <FormCliente conectado={conectado} guardando={guardando} onGuardar={(d) => { void guardar(d); }} />;
}
