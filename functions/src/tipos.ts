export type TipoCobro = 'DIARIO' | 'SEMANAL' | 'CADA_DOS_DIAS';
export type Rol = 'superadmin' | 'admin' | 'supervisor' | 'trabajador';

export interface Caller { uid: string; rol: Rol; negocioId: string | null; }
