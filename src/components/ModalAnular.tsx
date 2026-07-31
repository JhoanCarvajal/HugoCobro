import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

export function ModalAnular(p: {
  visible: boolean; etiqueta: string;
  onAnular: (motivo: string) => void; onCerrar: () => void;
  enviando?: boolean;
}) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (p.visible) { setMotivo(''); setError(''); } }, [p.visible]);

  function anular() {
    if (p.enviando) return;
    if (!motivo.trim()) { setError('El motivo es obligatorio'); return; }
    p.onAnular(motivo.trim());
  }

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>Anular movimiento</Text>
          <Text style={s.detalle}>{p.etiqueta}</Text>
          <TextField etiqueta="Motivo" testID="motivo" value={motivo} onChangeText={setMotivo} />
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button titulo="Anular" variante="peligro" icono="anular" onPress={anular}
            deshabilitado={p.enviando} cargando={p.enviando} />
          <Button titulo="Cancelar" variante="secundario" onPress={p.onCerrar} deshabilitado={p.enviando} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  hoja: { backgroundColor: theme.colors.fondo, borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg, padding: theme.spacing(5), gap: theme.spacing(2) },
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginBottom: theme.spacing(2) },
  error: { color: theme.colors.peligro, textAlign: 'center' },
});
