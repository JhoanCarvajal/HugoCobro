// scripts/importar-prestamos/transformar.mjs
export const TIPO_COBRO = 'SEMANAL';
export const NUM_CUOTAS = 4;

export function calcularCredito(montoPrestado, interesPct, numCuotas) {
  const totalAPagar = Math.round(montoPrestado * (1 + interesPct / 100));
  const valorCuota = Math.ceil(totalAPagar / numCuotas);
  return { totalAPagar, valorCuota };
}

export function intervaloDias(tipoCobro) {
  if (tipoCobro === 'SEMANAL') return 7;
  if (tipoCobro === 'CADA_DOS_DIAS') return 2;
  return 1; // DIARIO
}

export function agregarDias(fechaISO, dias) {
  const [y, m, d] = fechaISO.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + dias * 86400000);
  const yy = t.getUTCFullYear();
  const mm = String(t.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(t.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function fechaFinEstimada(fechaInicio, tipoCobro, numCuotas) {
  return agregarDias(fechaInicio, (numCuotas - 1) * intervaloDias(tipoCobro));
}

export function fechaISOaMs(fechaISO) {
  // Mediodía en America/Bogotá (UTC-5, sin horario de verano) para evitar bordes de medianoche.
  return Date.parse(`${fechaISO}T12:00:00-05:00`);
}

export function partirNombre(canonico) {
  const partes = canonico.trim().split(/\s+/);
  if (partes.length === 2) return { nombre: partes[0], apellido: partes[1] };
  return { nombre: canonico.trim(), apellido: '' };
}

export function documentoFicticio(nn) {
  return `9900000${nn}`;
}

export function telefonoFicticio(nn) {
  return `30000000${nn}`;
}

export function mapearCliente(e, ctx) {
  const { nombre, apellido } = partirNombre(e.nombreCanonico);
  return {
    id: `imp-CLI-${e.cli}`,
    rutaId: ctx.rutaId,
    nombre,
    apellido,
    documento: documentoFicticio(e.cli),
    direccionCasa: 'N/D (importado)',
    direccionNegocio: '',
    telefono: telefonoFicticio(e.cli),
    telefono2: null,
    observacion: `Importado de prestamos.md · CLI-${e.cli} · alias: ${e.alias || '—'} · tasa original: ${e.tasaOriginal}`,
    activo: true,
    creditosActivos: e.estado === 'PAGADO' ? 0 : 1,
    creadoEn: fechaISOaMs(e.fechaInicio),
    creadoPor: ctx.uid,
  };
}

export function mapearCredito(e, ctx) {
  const { totalAPagar, valorCuota } = calcularCredito(e.montoPrestado, e.interesPct, NUM_CUOTAS);
  const { nombre, apellido } = partirNombre(e.nombreCanonico);
  const pagado = e.estado === 'PAGADO';
  return {
    id: `imp-CLI-${e.cli}-c1`,
    rutaId: ctx.rutaId,
    clienteId: `imp-CLI-${e.cli}`,
    nombreCliente: `${nombre} ${apellido}`.trim(),
    montoPrestado: e.montoPrestado,
    interesPct: e.interesPct,
    totalAPagar,
    numCuotas: NUM_CUOTAS,
    valorCuota,
    tipoCobro: TIPO_COBRO,
    fechaInicio: e.fechaInicio,
    fechaFinEstimada: fechaFinEstimada(e.fechaInicio, TIPO_COBRO, NUM_CUOTAS),
    observacion: `Importado de prestamos.md · CLI-${e.cli}`,
    estado: pagado ? 'PAGADO' : 'ACTIVO',
    totalAbonado: pagado ? totalAPagar : 0,
    saldoPendiente: pagado ? 0 : totalAPagar,
    refinanciaDeId: null,
    saldoTransferido: null,
    dineroAdicional: null,
    refinanciadoPorId: null,
    creadoEn: fechaISOaMs(e.fechaInicio),
    creadoPor: ctx.uid,
  };
}

function movimientoBase(e, ctx, tipo, monto, fechaDia, descripcion, sufijo) {
  const fechaMs = fechaISOaMs(fechaDia);
  return {
    id: `imp-CLI-${e.cli}-${sufijo}`,
    tipo,
    rutaId: ctx.rutaId,
    monto,
    afectaCaja: true,
    fechaMs,
    fechaDia,
    descripcion,
    creditoId: `imp-CLI-${e.cli}-c1`,
    clienteId: `imp-CLI-${e.cli}`,
    creditoNuevoId: null,
    registradoPor: ctx.uid,
    estado: 'VIGENTE',
    anulaMovimientoId: null,
    motivoAnulacion: null,
    capturadoEn: fechaMs,
  };
}

export function construirMovimientos(e, ctx) {
  const movs = [
    movimientoBase(e, ctx, 'DESEMBOLSO', e.montoPrestado, e.fechaInicio, 'Desembolso (importado)', 'desembolso'),
  ];
  if (e.estado === 'PAGADO') {
    const { totalAPagar } = calcularCredito(e.montoPrestado, e.interesPct, NUM_CUOTAS);
    movs.push(
      movimientoBase(e, ctx, 'ABONO', totalAPagar, e.fechaCancelacion, 'Cancelación (importado)', 'abono'),
    );
  }
  return movs;
}

export const DIRECCION = {
  INVERSION: 1, INGRESO: 1, ABONO: 1,
  RETIRO: -1, GASTO: -1, DESEMBOLSO: -1,
  REFINANCIACION: 0, ANULACION: 0,
};

export const CAMPO_RESUMEN = {
  ABONO: 'cobrado', GASTO: 'gastado', INGRESO: 'ingresado',
  INVERSION: 'invertido', RETIRO: 'retirado', DESEMBOLSO: 'prestado',
};

export const CONTADOR_RESUMEN = {
  ABONO: 'numAbonos', GASTO: 'numGastos', INGRESO: 'numIngresos',
  INVERSION: 'numInversiones', RETIRO: 'numRetiros', DESEMBOLSO: 'numDesembolsos',
};

export const RESUMEN_CERO = {
  cobrado: 0, gastado: 0, ingresado: 0, invertido: 0, retirado: 0, prestado: 0,
  numAbonos: 0, numGastos: 0, numIngresos: 0, numInversiones: 0, numRetiros: 0, numDesembolsos: 0,
};

// Recalcula saldoActual y resumenesDiarios desde CERO sobre el conjunto completo de
// movimientos VIGENTES de la ruta. Idempotente (no incrementa). Replica la fórmula de
// functions/src/handlers/derivados.ts: saldoInicioDia = saldoFinDia - neto.
export function calcularAgregados(movimientos, rutaId) {
  const porDia = new Map();
  for (const m of movimientos) {
    if (!porDia.has(m.fechaDia)) porDia.set(m.fechaDia, []);
    porDia.get(m.fechaDia).push(m);
  }
  const dias = [...porDia.keys()].sort(); // 'YYYY-MM-DD' ordena cronológicamente
  let saldo = 0;
  const resumenes = [];
  for (const dia of dias) {
    const r = { rutaId, fechaDia: dia, ...RESUMEN_CERO, saldoInicioDia: saldo, saldoFinDia: 0 };
    for (const m of porDia.get(dia)) {
      if (!m.afectaCaja) continue;
      const campo = CAMPO_RESUMEN[m.tipo];
      const contador = CONTADOR_RESUMEN[m.tipo];
      if (campo) r[campo] += m.monto;
      if (contador) r[contador] += 1;
      saldo += DIRECCION[m.tipo] * m.monto;
    }
    r.saldoFinDia = saldo;
    resumenes.push(r);
  }
  return { saldoActual: saldo, resumenes };
}

export function construirPlan(clientes, ctx) {
  const docsClientes = clientes.map((e) => mapearCliente(e, ctx));
  const docsCreditos = clientes.map((e) => mapearCredito(e, ctx));
  const movimientos = clientes.flatMap((e) => construirMovimientos(e, ctx));
  const { saldoActual, resumenes } = calcularAgregados(movimientos, ctx.rutaId);
  return { clientes: docsClientes, creditos: docsCreditos, movimientos, resumenes, saldoActual };
}

export function resumenNumeros(plan) {
  const activos = plan.creditos.filter((c) => c.estado === 'ACTIVO');
  const pagados = plan.creditos.filter((c) => c.estado === 'PAGADO');
  return {
    clientes: plan.clientes.length,
    creditosActivos: activos.length,
    creditosPagados: pagados.length,
    movimientos: plan.movimientos.length,
    resumenesDiarios: plan.resumenes.length,
    porCobrar: activos.reduce((s, c) => s + c.saldoPendiente, 0),
    saldoActual: plan.saldoActual,
  };
}
