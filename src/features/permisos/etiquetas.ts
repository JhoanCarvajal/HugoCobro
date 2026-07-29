import type { PermisosRol } from '../../types/models';

export const LLAVES_PERMISOS: (keyof PermisosRol)[] = [
  'crearClientes', 'editarClientes', 'crearCreditos', 'refinanciarCreditos',
  'registrarGastos', 'registrarIngresos', 'registrarInversiones', 'registrarRetiros',
  'verSaldoCaja', 'verResumenDiario', 'anularMovimientos', 'hacerCuadre',
];

export const ETIQUETA_PERMISO: Record<keyof PermisosRol, string> = {
  crearClientes: 'Crear clientes',
  editarClientes: 'Editar clientes',
  crearCreditos: 'Crear créditos',
  refinanciarCreditos: 'Refinanciar créditos',
  registrarGastos: 'Registrar gastos',
  registrarIngresos: 'Registrar ingresos',
  registrarInversiones: 'Registrar inversiones',
  registrarRetiros: 'Registrar retiros',
  verSaldoCaja: 'Ver saldo de caja',
  verResumenDiario: 'Ver resumen diario',
  anularMovimientos: 'Anular movimientos',
  hacerCuadre: 'Hacer cuadre',
};
