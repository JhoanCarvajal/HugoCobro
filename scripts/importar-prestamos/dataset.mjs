// scripts/importar-prestamos/dataset.mjs
// Transcrito de ~/Documents/negocios_inversiones/prestamos.md (2026-08).
// interesPct: 20 = "20% mensual", 0 = "sin interés" (datos de prueba, no migración fiel).
// montoPrestado (activos) = saldo capital actual; (pagados) = monto histórico prestado.
export const CLIENTES = [
  { cli: '001', nombreCanonico: 'Pablo Maya',       alias: 'pablo',              tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 100000,  estado: 'PAGADO', fechaInicio: '2026-07-20', fechaCancelacion: '2026-07-21' },
  { cli: '002', nombreCanonico: 'Impacta',          alias: 'chibata',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 50000,   estado: 'ACTIVO', fechaInicio: '2026-07-20' },
  { cli: '003', nombreCanonico: 'Carlos',           alias: 'don carlos',         tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 350000,  estado: 'PAGADO', fechaInicio: '2026-07-08', fechaCancelacion: '2026-08-01' },
  { cli: '004', nombreCanonico: 'Nelson',           alias: 'compadre',           tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 3700000, estado: 'ACTIVO', fechaInicio: '2026-06-21' },
  { cli: '005', nombreCanonico: 'Tío de Nelson',    alias: 'tio de nelson',      tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 500000,  estado: 'ACTIVO', fechaInicio: '2026-07-02' },
  { cli: '006', nombreCanonico: 'Alejandro Rodas',  alias: 'alejo, alejandro',   tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 4159500, estado: 'ACTIVO', fechaInicio: '2026-01-01' },
  { cli: '007', nombreCanonico: 'Daniel',           alias: 'daniel, pri daniel', tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 477000,  estado: 'ACTIVO', fechaInicio: '2026-07-02' },
  { cli: '008', nombreCanonico: 'Jhon Gomez',       alias: 'pollo',              tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 20000,   estado: 'PAGADO', fechaInicio: '2026-07-19', fechaCancelacion: '2026-07-25' },
  { cli: '009', nombreCanonico: 'Gabriela Pulgarin',alias: 'gaby',               tasaOriginal: 'sin interés', interesPct: 0,  montoPrestado: 260500,  estado: 'ACTIVO', fechaInicio: '2026-07-22' },
  { cli: '010', nombreCanonico: 'Arrocin',          alias: 'arrocin',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 110000,  estado: 'ACTIVO', fechaInicio: '2026-08-02' },
  { cli: '011', nombreCanonico: 'Sebastián Guatica',alias: '',                   tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 50000,   estado: 'ACTIVO', fechaInicio: '2026-07-17' },
  { cli: '012', nombreCanonico: 'Checho',           alias: 'checho',             tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 300000,  estado: 'ACTIVO', fechaInicio: '2026-07-28' },
  { cli: '013', nombreCanonico: 'Vallejo',          alias: 'vallejo',            tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 100000,  estado: 'ACTIVO', fechaInicio: '2026-07-27' },
  { cli: '014', nombreCanonico: 'Davinson Betancur',alias: 'davinson',           tasaOriginal: '20% mensual', interesPct: 20, montoPrestado: 29000,   estado: 'ACTIVO', fechaInicio: '2026-08-02' },
];
