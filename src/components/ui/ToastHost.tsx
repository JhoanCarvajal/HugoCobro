import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { Tono, useToastStore } from '../../stores/toastStore';
import { Icono, NombreIcono } from './Icono';

const COLOR: Record<Tono, string> = {
  exito: theme.colors.exito,
  error: theme.colors.peligro,
  info: theme.colors.primario,
};
const ICONO: Record<Tono, NombreIcono> = { exito: 'ok', error: 'error', info: 'info' };

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const visible = useToastStore((s) => s.visible);
  const mensaje = useToastStore((s) => s.mensaje);
  const tono = useToastStore((s) => s.tono);
  const ocultar = useToastStore((s) => s.ocultar);

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(ocultar, 3000);
    return () => clearTimeout(id);
  }, [visible, mensaje, ocultar]);

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={[s.contenedor, { bottom: insets.bottom + theme.spacing(4) }]}>
      <View style={[s.toast, { backgroundColor: COLOR[tono] }]}>
        <Icono nombre={ICONO[tono]} tamaño={theme.iconSize.sm} color={theme.colors.textoInverso} />
        <Text style={s.texto}>{mensaje}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { position: 'absolute', left: theme.spacing(4), right: theme.spacing(4), alignItems: 'center' },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    paddingVertical: theme.spacing(3), paddingHorizontal: theme.spacing(4),
    borderRadius: theme.radius.md, maxWidth: '100%',
  },
  texto: { color: theme.colors.textoInverso, fontSize: theme.fontSize.sm, fontWeight: '600', flexShrink: 1 },
});
