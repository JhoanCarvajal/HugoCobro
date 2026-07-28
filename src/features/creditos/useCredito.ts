import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Credito } from '../../types/models';

export function useCredito(creditoId: string | null) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [credito, setCredito] = useState<Credito | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !creditoId) { setCredito(null); setCargando(false); return; }
    return onSnapshot(doc(db, 'negocios', negocioId, 'creditos', creditoId), (snap) => {
      setCredito(snap.exists() ? ({ id: snap.id, ...snap.data() } as Credito) : null);
      setCargando(false);
    });
  }, [negocioId, creditoId]);
  return { credito, cargando };
}
