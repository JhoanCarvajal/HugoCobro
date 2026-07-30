import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Cliente } from '../../types/models';

export function useCliente(clienteId: string | null): { cliente: Cliente | null; cargando: boolean } {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !clienteId) { setCliente(null); setCargando(false); return; }
    return onSnapshot(doc(db, 'negocios', negocioId, 'clientes', clienteId), (snap) => {
      setCliente(snap.exists() ? ({ id: snap.id, ...snap.data() } as Cliente) : null);
      setCargando(false);
    });
  }, [negocioId, clienteId]);
  return { cliente, cargando };
}
