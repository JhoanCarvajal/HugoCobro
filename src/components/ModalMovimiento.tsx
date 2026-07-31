import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { MoneyInput } from './ui/MoneyInput';
import { TextField } from './ui/TextField';

export function ModalMovimiento(p: {
  visible: boolean; titulo: string;
  onRegistrar: (monto: number, descripcion: string) => void; onCerrar: () => void;
  enviando?: boolean;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (p.visible) { setMonto(null); setDescripcion(''); setError(''); } }, [p.visible]);

  function registrar() {
    if (p.enviando) return;
    if (!monto || monto <= 0) { setError('Ingresa el monto'); return; }
    if (!descripcion.trim()) { setError('La descripción es obligatoria'); return; }
    p.onRegistrar(monto, descripcion.trim());
  }

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>{p.titulo}</Text>
          <MoneyInput etiqueta="Monto" valor={monto} onCambio={setMonto} />
          <TextField etiqueta="Descripción" testID="descripcion" value={descripcion} onChangeText={setDescripcion} />
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button titulo="Registrar" icono="agregar" onPress={registrar}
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
  titulo: { fontSize: theme.fontSize.lg, fontWeight: '700', marginBottom: theme.spacing(3), color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center' },
});
