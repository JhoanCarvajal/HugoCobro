import type { Usuario } from '../../types/models';

/**
 * El selector de rutas (pestaña "Rutas") se muestra a admin/superadmin/supervisor
 * siempre; al trabajador solo si tiene más de una ruta entre las que elegir.
 */
export function debeMostrarSelectorRutas(rol: Usuario['rol'] | undefined, numRutas: number): boolean {
  if (rol === 'trabajador') return numRutas > 1;
  return true;
}
