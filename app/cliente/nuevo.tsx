import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FormCliente } from '../../src/components/FormCliente';
import { Screen } from '../../src/components/ui/Screen';
import { crearCliente } from '../../src/features/clientes/clientesService';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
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
      toast.exito('Cliente guardado');
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Screen sinPadding>
      <FormCliente conectado={conectado} guardando={guardando} onGuardar={(d) => { void guardar(d); }} />
    </Screen>
  );
}
