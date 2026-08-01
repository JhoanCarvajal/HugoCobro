import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { nuevoCreditoSchema, type NuevoCredito } from '../features/creditos/creditosSchema';
import { calcularCredito } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import { hoyISO } from '../utils/fecha';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { MoneyInput } from './ui/MoneyInput';
import { TextField } from './ui/TextField';

const TIPOS = [['DIARIO', 'Diario'], ['CADA_DOS_DIAS', 'Cada 2 días'], ['SEMANAL', 'Semanal']] as const;

export function FormCredito(p: {
  conectado: boolean; guardando: boolean; onCrear: (datos: NuevoCredito) => void;
}) {
  const [monto, setMonto] = useState<number | null>(null);
  const [interes, setInteres] = useState('20');
  const [cuotas, setCuotas] = useState('24');
  const [tipo, setTipo] = useState<'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'>('DIARIO');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState('');

  const interesNum = Number(interes);
  const cuotasNum = Number(cuotas);
  const calculo = monto && interesNum >= 0 && cuotasNum > 0
    ? calcularCredito(monto, interesNum, cuotasNum) : null;

  function crear() {
    const r = nuevoCreditoSchema.safeParse({
      montoPrestado: monto ?? 0, interesPct: interesNum, numCuotas: cuotasNum,
      tipoCobro: tipo, fechaInicio, observacion,
    });
    if (!r.success) { setError(r.error.issues[0].message); return; }
    setError('');
    p.onCrear(r.data);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <MoneyInput etiqueta="Monto a prestar" valor={monto} onCambio={setMonto} />
      <TextField etiqueta="Interés %" testID="interes" keyboardType="number-pad"
        value={interes} onChangeText={setInteres} />
      <TextField etiqueta="Número de cuotas" testID="cuotas" keyboardType="number-pad"
        value={cuotas} onChangeText={setCuotas} />
      <View style={s.tipos}>
        {TIPOS.map(([valor, etiqueta]) => (
          <Pressable key={valor} onPress={() => setTipo(valor)}
            style={[s.tipo, tipo === valor && s.tipoActivo]}>
            <Text style={[s.tipoTexto, tipo === valor && { color: '#fff' }]}>{etiqueta}</Text>
          </Pressable>
        ))}
      </View>
      <TextField etiqueta="Fecha primer cobro (AAAA-MM-DD)" value={fechaInicio} onChangeText={setFechaInicio} />
      <TextField etiqueta="Observación" value={observacion} onChangeText={setObservacion} />
      {calculo && (
        <Card style={{ marginBottom: theme.spacing(3) }}>
          <View style={s.filaCalc}><Text style={s.calcEtiqueta}>Total a pagar</Text>
            <Text style={s.calcValor}>{formatearMoneda(calculo.totalAPagar)}</Text></View>
          <View style={s.filaCalc}><Text style={s.calcEtiqueta}>Valor cuota</Text>
            <Text style={s.calcValor}>{formatearMoneda(calculo.valorCuota)}</Text></View>
        </Card>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Crear crédito" icono="cobrar" onPress={crear} cargando={p.guardando} deshabilitado={!p.conectado} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  tipos: { flexDirection: 'row', gap: theme.spacing(2), marginBottom: theme.spacing(3) },
  tipo: { flex: 1, padding: theme.spacing(2), borderRadius: theme.radius.sm, alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.borde, backgroundColor: theme.colors.tarjeta },
  tipoActivo: { backgroundColor: theme.colors.primario, borderColor: theme.colors.primario },
  tipoTexto: { color: theme.colors.texto, fontWeight: '600', fontSize: theme.fontSize.sm },
  filaCalc: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: theme.spacing(1) },
  calcEtiqueta: { color: theme.colors.textoSuave },
  calcValor: { fontWeight: '700', fontSize: theme.fontSize.md, color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
