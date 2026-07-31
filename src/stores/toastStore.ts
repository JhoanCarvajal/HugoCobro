import { create } from 'zustand';

export type Tono = 'exito' | 'error' | 'info';

type Estado = {
  visible: boolean;
  mensaje: string;
  tono: Tono;
  mostrar: (mensaje: string, tono: Tono) => void;
  ocultar: () => void;
};

export const useToastStore = create<Estado>((set) => ({
  visible: false,
  mensaje: '',
  tono: 'info',
  mostrar: (mensaje, tono) => set({ visible: true, mensaje, tono }),
  ocultar: () => set({ visible: false }),
}));

export const toast = {
  exito: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'exito'),
  error: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'error'),
  info: (mensaje: string) => useToastStore.getState().mostrar(mensaje, 'info'),
};
