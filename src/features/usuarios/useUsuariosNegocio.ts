import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Usuario } from '../../types/models';

export function useUsuariosNegocio(): { usuarios: Usuario[]; cargando: boolean } {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId) { setUsuarios([]); setCargando(false); return; }
    const q = query(collection(db, 'usuarios'), where('negocioId', '==', negocioId), orderBy('nombre'));
    return onSnapshot(q, (snap) => {
      setUsuarios(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Usuario));
      setCargando(false);
    });
  }, [negocioId]);
  return { usuarios, cargando };
}
