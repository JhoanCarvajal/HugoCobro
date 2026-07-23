export const TIPOS_ANULABLES = ['ABONO', 'GASTO', 'INGRESO', 'INVERSION', 'RETIRO'];

export interface EfectosAnulacion {
  deltaSaldo: number;
  campoResumen: string;
  contadorResumen: string;
  credito: null | { deltaAbonado: number };
}

const MAPA: Record<string, { direccion: 1 | -1; campo: string; contador: string }> = {
  ABONO: { direccion: 1, campo: 'cobrado', contador: 'numAbonos' },
  INGRESO: { direccion: 1, campo: 'ingresado', contador: 'numIngresos' },
  INVERSION: { direccion: 1, campo: 'invertido', contador: 'numInversiones' },
  GASTO: { direccion: -1, campo: 'gastado', contador: 'numGastos' },
  RETIRO: { direccion: -1, campo: 'retirado', contador: 'numRetiros' },
};

export function efectosAnulacion(m: { tipo: string; monto: number }): EfectosAnulacion {
  const def = MAPA[m.tipo];
  if (!def || !TIPOS_ANULABLES.includes(m.tipo)) {
    throw new Error(`El tipo ${m.tipo} no se puede anular con anularMovimiento`);
  }
  return {
    deltaSaldo: -def.direccion * m.monto, // revierte el efecto original en caja
    campoResumen: def.campo,
    contadorResumen: def.contador,
    credito: m.tipo === 'ABONO' ? { deltaAbonado: -m.monto } : null,
  };
}
