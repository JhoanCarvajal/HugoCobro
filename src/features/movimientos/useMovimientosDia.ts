import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { Movimiento } from '../../types/models';

function aMillis(v: unknown): number {
  return typeof v === 'number' ? v : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0);
}

export function useMovimientosDia(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setMovimientos([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'movimientos'),
      where('rutaId', '==', rutaId), where('fechaDia', '==', fechaDia), orderBy('fecha', 'desc'));
    return onSnapshot(q, (snap) => {
      setMovimientos(snap.docs.map((d) => ({
        id: d.id, ...d.data(), fecha: aMillis(d.data().fecha), creadoEn: aMillis(d.data().creadoEn),
      }) as Movimiento));
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, rutaId, fechaDia]);
  return { movimientos, cargando };
}
