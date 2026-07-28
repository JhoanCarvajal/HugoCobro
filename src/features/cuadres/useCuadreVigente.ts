import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import type { Cuadre } from '../../types/models';
import { observarCuadreVigente } from './cuadresService';

export function useCuadreVigente(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [cuadre, setCuadre] = useState<Cuadre | null>(null);
  useEffect(() => {
    if (!negocioId || !rutaId) { setCuadre(null); return; }
    return observarCuadreVigente(db, negocioId, rutaId, fechaDia, setCuadre);
  }, [negocioId, rutaId, fechaDia]);
  return { cuadre };
}
