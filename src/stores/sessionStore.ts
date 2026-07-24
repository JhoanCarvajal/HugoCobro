import { create } from 'zustand';
import type { Negocio, Usuario } from '../types/models';

interface SessionState {
  usuario: Usuario | null;
  negocio: Negocio | null;
  suspendido: boolean;
  cargando: boolean;
  setSesion: (p: { usuario: Usuario; negocio: Negocio | null; suspendido: boolean }) => void;
  limpiar: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  usuario: null,
  negocio: null,
  suspendido: false,
  cargando: true,
  setSesion: ({ usuario, negocio, suspendido }) =>
    set({ usuario, negocio, suspendido, cargando: false }),
  limpiar: () => set({ usuario: null, negocio: null, suspendido: false, cargando: false }),
}));
