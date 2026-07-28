import type { Negocio, PermisosRol, Usuario } from '../../types/models';

export function tienePermiso(
  usuario: Usuario | null, negocio: Negocio | null, permiso: keyof PermisosRol,
): boolean {
  if (!usuario) return false;
  if (usuario.rol === 'admin' || usuario.rol === 'superadmin') return true;
  if (usuario.rol !== 'supervisor' && usuario.rol !== 'trabajador') return false;
  return negocio?.permisos?.[usuario.rol]?.[permiso] === true;
}
