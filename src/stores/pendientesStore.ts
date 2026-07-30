// Parte del modo offline (deshabilitado por MODO_OFFLINE_HABILITADO). No se usa en producción
// hoy; ver docs/superpowers/specs/2026-07-23-modo-solo-online-design.md.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Pendiente {
  movId: string; uid: string; tipo: 'ABONO' | 'GASTO' | 'INGRESO'; monto: number; etiqueta: string;
  negocioId: string; rutaId: string; creditoId: string | null; capturadoEn: number;
  estado: 'PENDIENTE' | 'FALLIDO';
}

interface PendientesState {
  pendientes: Pendiente[];
  agregar: (p: Omit<Pendiente, 'estado'>) => void;
  retirar: (movId: string) => void;
  marcarFallido: (movId: string) => void;
  montoPendienteDeCredito: (creditoId: string) => number;
}

export const usePendientesStore = create<PendientesState>()(
  persist(
    (set, get) => ({
      pendientes: [],
      agregar: (p) => set({ pendientes: [...get().pendientes, { ...p, estado: 'PENDIENTE' }] }),
      retirar: (movId) => set({ pendientes: get().pendientes.filter((x) => x.movId !== movId) }),
      marcarFallido: (movId) => set({
        pendientes: get().pendientes.map((x) => (x.movId === movId ? { ...x, estado: 'FALLIDO' as const } : x)),
      }),
      montoPendienteDeCredito: (creditoId) => get().pendientes
        .filter((x) => x.creditoId === creditoId && x.estado === 'PENDIENTE')
        .reduce((s, x) => s + x.monto, 0),
    }),
    { name: 'hugocobro-pendientes', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
