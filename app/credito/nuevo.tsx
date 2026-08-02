import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FormCredito } from '../../src/components/FormCredito';
import { Screen } from '../../src/components/ui/Screen';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { crearCredito } from '../../src/features/creditos/creditosService';
import { db } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
import type { NuevoCredito } from '../../src/features/creditos/creditosSchema';

export default function NuevoCredito() {
  const { clienteId, nombre } = useLocalSearchParams<{ clienteId: string; nombre: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const ruta = useRutaStore((s) => s.ruta);
  const conectado = useConectividad();
  const [guardando, setGuardando] = useState(false);

  async function crear(datos: NuevoCredito) {
    if (!usuario?.negocioId || !negocio || !ruta || !clienteId) return;
    setGuardando(true);
    try {
      await crearCredito(db, { negocioId: usuario.negocioId, rutaId: ruta.id, clienteId,
        nombreCliente: nombre ?? '', datos, uid: usuario.uid, zonaHoraria: negocio.zonaHoraria });
      toast.exito('Crédito creado');
      router.back();
    } catch (e) {
      toast.error((e as Error).message); // p. ej. «La caja no tiene saldo para este préstamo»
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Screen sinPadding>
      <FormCredito conectado={conectado} guardando={guardando} onCrear={(d) => { void crear(d); }} />
    </Screen>
  );
}
