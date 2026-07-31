import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../theme';

export const MAPA_ICONOS = {
  cobrar: 'cash',
  gasto: 'arrow-up',
  ingreso: 'arrow-down',
  inversion: 'trending-up',
  retiro: 'trending-down',
  cliente: 'person',
  ruta: 'map',
  caja: 'wallet',
  resumen: 'bar-chart',
  cuadre: 'checkmark-done',
  perfil: 'person-circle',
  alerta: 'warning',
  ok: 'checkmark-circle',
  error: 'close-circle',
  info: 'information-circle',
  buscar: 'search',
  agregar: 'add',
  cerrar: 'close',
  atras: 'chevron-back',
  adelante: 'chevron-forward',
  chevron: 'chevron-forward',
  anular: 'close-circle',
  refinanciar: 'refresh',
} as const;

export type NombreIcono = keyof typeof MAPA_ICONOS;

export function Icono(p: { nombre: NombreIcono; tamaño?: number; color?: string; testID?: string }) {
  return (
    <Ionicons
      name={MAPA_ICONOS[p.nombre]}
      size={p.tamaño ?? theme.iconSize.md}
      color={p.color ?? theme.colors.texto}
      testID={p.testID}
    />
  );
}
