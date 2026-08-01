import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { toast } from '../../stores/toastStore';
import type { ResumenDiario } from '../../types/models';
import { RESUMEN_CERO } from './direccion';

const VACIO = (rutaId: string, fechaDia: string): ResumenDiario => ({
  rutaId, fechaDia, ...RESUMEN_CERO, saldoInicioDia: 0, saldoFinDia: 0,
});

export function useResumenDia(rutaId: string | null, fechaDia: string) {
  const negocioId = useSessionStore((s) => s.usuario?.negocioId ?? null);
  const [resumen, setResumen] = useState<ResumenDiario>(VACIO(rutaId ?? '', fechaDia));
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    if (!negocioId || !rutaId) { setResumen(VACIO(rutaId ?? '', fechaDia)); setCargando(false); return; }
    const ref = doc(db, 'negocios', negocioId, 'resumenesDiarios', `${rutaId}_${fechaDia}`);
    return onSnapshot(ref, (snap) => {
      setResumen({ ...VACIO(rutaId, fechaDia), ...(snap.data() ?? {}) } as ResumenDiario);
      setCargando(false);
    }, (_e) => {
      setCargando(false);
      toast.error('No se pudieron cargar los datos en tiempo real');
    });
  }, [negocioId, rutaId, fechaDia]);
  return { resumen, cargando };
}
