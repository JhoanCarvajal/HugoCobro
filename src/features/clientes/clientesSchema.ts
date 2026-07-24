import { z } from 'zod';

export const nuevoClienteSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  apellido: z.string().trim().min(1, 'El apellido es obligatorio'),
  documento: z.string().trim().min(1, 'El documento es obligatorio'),
  direccionCasa: z.string().trim().min(1, 'La dirección de casa es obligatoria'),
  direccionNegocio: z.string().trim().default(''),
  telefono: z.string().trim().min(1, 'El teléfono es obligatorio'),
  telefono2: z.string().trim().nullable().default(null),
  observacion: z.string().trim().default(''),
});
export type NuevoCliente = z.infer<typeof nuevoClienteSchema>;
