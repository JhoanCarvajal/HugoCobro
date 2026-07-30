// Parte del modo offline (deshabilitado por MODO_OFFLINE_HABILITADO). No se usa en producción
// hoy; ver docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect, useRef } from 'react';
import { MODO_OFFLINE_HABILITADO } from '../../config/modo';
import { db } from '../../lib/firebase';
import { usePendientesStore } from '../../stores/pendientesStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useConectividad } from './useConectividad';

export function useSincronizacion(): void {
  const conectado = useConectividad();
  const pendientes = usePendientesStore((s) => s.pendientes);
  const uidActual = useSessionStore((s) => s.usuario?.uid);
  const verificando = useRef(false);

  useEffect(() => {
    if (!MODO_OFFLINE_HABILITADO) return;
    if (!conectado || verificando.current || !uidActual) return;
    const porVerificar = pendientes.filter((p) => p.estado === 'PENDIENTE' && p.uid === uidActual);
    if (!porVerificar.length) return;
    verificando.current = true;
    (async () => {
      try {
        await waitForPendingWrites(db); // la cola del SDK ya drenó
        for (const p of porVerificar) {
          try {
            const snap = await getDocFromServer(doc(db, 'negocios', p.negocioId, 'movimientos', p.movId));
            if (snap.exists()) usePendientesStore.getState().retirar(p.movId);
            else usePendientesStore.getState().marcarFallido(p.movId); // rechazado por reglas
          } catch {
            // getDocFromServer lanzó (red/permiso): se deja PENDIENTE y se reintenta en la próxima verificación
          }
        }
      } finally {
        verificando.current = false;
      }
    })().catch(() => {
      // no debe romper el ciclo de render; se reintentará en la próxima verificación
    });
  }, [conectado, pendientes, uidActual]);
}
