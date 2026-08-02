import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { Cliente } from '../../types/models';

export function useClientesRuta(rutaId: string | null, filtro: 'todos' | 'activos' | 'conCredito') {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setClientes([]); setCargando(false); return; }
    const base = collection(db, 'negocios', negocioId, 'clientes');
    const q = filtro === 'activos'
      ? query(base, where('rutaId', '==', rutaId), where('activo', '==', true), orderBy('nombre'))
      : filtro === 'conCredito'
        ? query(base, where('rutaId', '==', rutaId), where('creditosActivos', '>', 0))
        : query(base, where('rutaId', '==', rutaId), orderBy('nombre'));
    return onSnapshot(q, (snap) => {
      setClientes(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Cliente));
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, rutaId, filtro]);
  return { clientes, cargando };
}
