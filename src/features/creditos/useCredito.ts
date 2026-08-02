import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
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
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, creditoId]);
  return { credito, cargando };
}
