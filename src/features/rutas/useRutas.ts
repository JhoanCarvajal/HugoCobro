import { collection, onSnapshot, or, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { Ruta } from '../../types/models';

export function useRutas(): { rutas: Ruta[]; cargando: boolean } {
  const usuario = useSessionStore((s) => s.usuario);
  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!usuario?.negocioId) { setRutas([]); setCargando(false); return; }
    const base = collection(db, 'negocios', usuario.negocioId, 'rutas');
    const q = usuario.rol === 'admin' || usuario.rol === 'superadmin'
      ? query(base, orderBy('nombre'))
      : query(base, or(where('trabajadorId', '==', usuario.uid), where('supervisorId', '==', usuario.uid)));
    return onSnapshot(q, (snap) => {
      setRutas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Ruta));
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [usuario?.negocioId, usuario?.uid, usuario?.rol]);
  return { rutas, cargando };
}
