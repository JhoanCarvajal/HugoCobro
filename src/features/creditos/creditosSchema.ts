import { z } from 'zod';

export const nuevoCreditoSchema = z.object({
  montoPrestado: z.number().int().positive('El monto debe ser mayor a cero'),
  interesPct: z.number().min(0, 'El interés no puede ser negativo'),
  numCuotas: z.number().int().positive('Las cuotas deben ser al menos 1'),
  tipoCobro: z.enum(['DIARIO', 'SEMANAL', 'CADA_DOS_DIAS']),
  fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida'),
  observacion: z.string().trim().default(''),
});
export type NuevoCredito = z.infer<typeof nuevoCreditoSchema>;
