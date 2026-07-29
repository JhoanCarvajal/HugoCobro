import type { Alerta } from './alertasService';

export const ETIQUETA_ALERTA: Record<Alerta['tipo'], string> = {
  SOBREPAGO: 'Sobrepago',
  CREDITO_INEXISTENTE: 'Crédito inexistente',
};
