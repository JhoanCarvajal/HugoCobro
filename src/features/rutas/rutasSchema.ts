import { z } from 'zod';

export const nuevaRutaSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  trabajadorId: z.string().min(1, 'Asigna un trabajador'),
  supervisorId: z.string().min(1, 'Asigna un supervisor'),
});
export type NuevaRuta = z.infer<typeof nuevaRutaSchema>;
