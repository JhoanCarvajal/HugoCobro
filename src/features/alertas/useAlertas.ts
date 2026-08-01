import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { Alerta } from './alertasService';

export function useAlertas(): { alertas: Alerta[]; pendientes: number; cargando: boolean } {
  const usuario = useSessionStore((s) => s.usuario);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [cargando, setCargando] = useState(true);
  const esAdmin = usuario?.rol === 'admin' || usuario?.rol === 'superadmin';
  const negocioId = usuario?.negocioId ?? null;
  useEffect(() => {
    // solo el admin puede leer alertas (las reglas lo restringen); para otros roles no se suscribe.
    if (!negocioId || !esAdmin) { setAlertas([]); setCargando(false); return; }
    const q = query(collection(db, 'negocios', negocioId, 'alertas'), orderBy('creadoEn', 'desc'));
    return onSnapshot(q, (snap) => {
      setAlertas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Alerta));
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, esAdmin]);
  return { alertas, pendientes: alertas.filter((a) => !a.resuelta).length, cargando };
}
