import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect, useRef } from 'react';
import { db } from '../../lib/firebase';
import { usePendientesStore } from '../../stores/pendientesStore';
import { useConectividad } from './useConectividad';

export function useSincronizacion(): void {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const verificando = useRef(false);

  useEffect(() => {
    if (!conectado || verificando.current) return;
    const porVerificar = pendientes.filter((p) => p.estado === 'PENDIENTE');
    if (!porVerificar.length) return;
    verificando.current = true;
    (async () => {
      try {
        await waitForPendingWrites(db); // la cola del SDK ya drenó
        for (const p of porVerificar) {
          const snap = await getDocFromServer(doc(db, 'negocios', p.negocioId, 'movimientos', p.movId));
          if (snap.exists()) usePendientesStore.getState().retirar(p.movId);
          else usePendientesStore.getState().marcarFallido(p.movId); // rechazado por reglas
        }
      } finally {
        verificando.current = false;
      }
    })();
  }, [conectado, pendientes]);
}
