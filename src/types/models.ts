export type Rol = 'superadmin' | 'admin' | 'supervisor' | 'trabajador';
export type TipoCobro = 'DIARIO' | 'SEMANAL' | 'CADA_DOS_DIAS';
export type EstadoCredito = 'ACTIVO' | 'PAGADO' | 'REFINANCIADO' | 'ANULADO';
export type TipoMovimiento =
  | 'INVERSION' | 'RETIRO' | 'INGRESO' | 'GASTO'
  | 'DESEMBOLSO' | 'ABONO' | 'REFINANCIACION' | 'ANULACION';
export type EstadoMovimiento = 'VIGENTE' | 'ANULADO';

export interface Usuario {
  uid: string;
  nombre: string;
  apellido: string;
  telefono: string;
  documento: string;
  rol: Rol;
  negocioId: string | null; // null solo para superadmin
  activo: boolean;
  creadoEn: number; // epoch ms
  creadoPor: string;
}

export interface PermisosRol {
  crearClientes: boolean;
  editarClientes: boolean;
  crearCreditos: boolean;
  refinanciarCreditos: boolean;
  registrarGastos: boolean;
  registrarIngresos: boolean;
  registrarInversiones: boolean;
  registrarRetiros: boolean;
  verSaldoCaja: boolean;
  verResumenDiario: boolean;
  anularMovimientos: boolean;
  hacerCuadre: boolean;
}

export interface Negocio {
  id: string;
  nombre: string;
  activo: boolean;
  activoHasta: number; // epoch ms — vencimiento de la suscripción
  zonaHoraria: string; // 'America/Bogota'
  permisos: { supervisor: PermisosRol; trabajador: PermisosRol };
  creadoEn: number;
  creadoPor: string;
}

export interface Ruta {
  id: string;
  nombre: string;
  trabajadorId: string;
  supervisorId: string;
  activa: boolean;
  saldoActual: number;
  creadoEn: number;
  creadoPor: string;
}

export interface Cliente {
  id: string;
  rutaId: string;
  nombre: string;
  apellido: string;
  documento: string;
  direccionCasa: string;
  direccionNegocio: string;
  telefono: string;
  telefono2: string | null;
  observacion: string;
  activo: boolean;
  creditosActivos: number;
  creadoEn: number;
  creadoPor: string;
}

export interface Credito {
  id: string;
  rutaId: string;
  clienteId: string;
  nombreCliente: string;
  montoPrestado: number;
  interesPct: number;
  totalAPagar: number;
  numCuotas: number;
  valorCuota: number;
  tipoCobro: TipoCobro;
  fechaInicio: string; // 'YYYY-MM-DD'
  fechaFinEstimada: string;
  observacion: string;
  estado: EstadoCredito;
  totalAbonado: number;
  saldoPendiente: number;
  refinanciaDeId: string | null;
  saldoTransferido: number | null;
  dineroAdicional: number | null;
  refinanciadoPorId: string | null;
  creadoEn: number;
  creadoPor: string;
}

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  rutaId: string;
  monto: number; // siempre positivo
  afectaCaja: boolean;
  fecha: number; // Timestamp en Firestore (serverTimestamp/Timestamp.now); convertir con .toMillis() al leer
  fechaDia: string; // 'YYYY-MM-DD'
  descripcion: string;
  creditoId: string | null;
  clienteId: string | null;
  creditoNuevoId: string | null;
  registradoPor: string;
  estado: EstadoMovimiento;
  anulaMovimientoId: string | null;
  motivoAnulacion: string | null;
  creadoEn: number; // Timestamp en Firestore (serverTimestamp/Timestamp.now); convertir con .toMillis() al leer
  capturadoEn: number; // epoch ms del dispositivo al capturar (offline)
}

export interface ResumenDiario {
  rutaId: string;
  fechaDia: string;
  cobrado: number;
  gastado: number;
  ingresado: number;
  invertido: number;
  retirado: number;
  prestado: number;
  numAbonos: number;
  numGastos: number;
  numIngresos: number;
  numInversiones: number;
  numRetiros: number;
  numDesembolsos: number;
  saldoInicioDia: number;
  saldoFinDia: number;
}

export interface Cuadre {
  id: string;
  rutaId: string;
  fechaDia: string;
  cobrado: number;
  gastado: number;
  ingresado: number;
  invertido: number;
  retirado: number;
  prestado: number;
  saldoEsperado: number;
  efectivoContado: number;
  diferencia: number;
  observacion: string;
  cerradoPor: string;
  version: number;
  esVigente: boolean;
  creadoEn: number;
}

export interface PagoSuscripcion {
  id: string;
  monto: number;
  medio: 'TRANSFERENCIA';
  referencia: string;
  diasActivados: number;
  activoHastaAnterior: number;
  activoHastaNuevo: number;
  observacion: string;
  registradoPor: string;
  creadoEn: number;
}
