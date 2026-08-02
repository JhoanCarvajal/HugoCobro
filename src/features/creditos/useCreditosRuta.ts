import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { Credito, EstadoCredito } from '../../types/models';

export function useCreditosRuta(rutaId: string | null, estado: EstadoCredito = 'ACTIVO') {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [creditos, setCreditos] = useState<Credito[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setCreditos([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'creditos'),
      where('rutaId', '==', rutaId), where('estado', '==', estado), orderBy('creadoEn', 'desc'));
    return onSnapshot(q, (snap) => {
      setCreditos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Credito));
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, rutaId, estado]);
  return { creditos, cargando };
}
