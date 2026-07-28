import { create } from 'zustand';
import type { Ruta } from '../types/models';

interface RutaState { ruta: Ruta | null; seleccionar: (r: Ruta | null) => void; }
export const useRutaStore = create<RutaState>((set) => ({
  ruta: null,
  seleccionar: (ruta) => set({ ruta }),
}));
