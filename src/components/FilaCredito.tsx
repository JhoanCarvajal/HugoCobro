import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calcularAtraso, esVencido } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Badge } from './ui/Badge';
import { Money } from './ui/Money';

export function FilaCredito(p: { credito: Credito; hoy: string; onPress: () => void }) {
  const { montoAtrasado } = calcularAtraso(p.credito, p.hoy);
  const vencido = esVencido(p.credito, p.hoy);
  return (
    <Pressable onPress={p.onPress} style={s.fila}>
      <View style={{ flex: 1 }}>
        <Text style={s.nombre}>{p.credito.nombreCliente}</Text>
        <Text style={s.detalle}>Cuota {formatearMoneda(p.credito.valorCuota)} · Saldo <Money valor={p.credito.saldoPendiente} /></Text>
      </View>
      {vencido ? <Badge texto="VENCIDO" tono="peligro" />
        : montoAtrasado > 0 ? <Badge texto={`ATRASO ${formatearMoneda(montoAtrasado)}`} tono="alerta" />
        : <Badge texto="AL DÍA" tono="exito" />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(4), borderRadius: theme.radius.md, marginBottom: theme.spacing(2),
    borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
});
