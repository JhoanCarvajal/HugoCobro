import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { MoneyInput } from './ui/MoneyInput';

export function ModalCobrar(p: {
  visible: boolean; credito: Credito; tope: number;
  onCobrar: (monto: number) => void; onCerrar: () => void;
  enviando?: boolean;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  useEffect(() => {
    if (p.visible) setMonto(Math.min(p.credito.valorCuota, p.tope) || null);
  }, [p.visible, p.credito.valorCuota, p.tope]);

  const error = monto !== null && monto > p.tope ? 'El monto supera el saldo pendiente' : undefined;
  const invalido = monto === null || monto <= 0 || !!error;

  return (
    <Modal visible={p.visible} transparent animationType="slide" onRequestClose={p.onCerrar}>
      <View style={s.fondo}>
        <View style={s.hoja}>
          <Text style={s.titulo}>Cobrar a {p.credito.nombreCliente}</Text>
          <MoneyInput etiqueta={`Monto (máx. disponible ${p.tope})`} valor={monto} onCambio={setMonto} error={error} />
          <Button titulo="Cobrar" icono="cobrar"
            onPress={() => { if (!invalido && !p.enviando) p.onCobrar(monto!); }}
            deshabilitado={invalido || p.enviando} cargando={p.enviando} />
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
});
