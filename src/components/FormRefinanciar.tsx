import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { calcularCredito } from '../utils/credito';
import { formatearMoneda } from '../utils/dinero';
import { hoyISO } from '../utils/fecha';
import type { Credito } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { MoneyInput } from './ui/MoneyInput';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

const TIPOS = [{ valor: 'DIARIO', texto: 'Diario' }, { valor: 'CADA_DOS_DIAS', texto: 'Cada 2 días' }, { valor: 'SEMANAL', texto: 'Semanal' }];

export function FormRefinanciar(p: {
  credito: Credito; conectado: boolean; guardando: boolean;
  onRefinanciar: (datos: { interesPct: number; numCuotas: number;
    tipoCobro: 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'; fechaInicio: string;
    dineroAdicional: number; observacion: string }) => void;
  onCancelar: () => void;
}) {
  const [interes, setInteres] = useState('20');
  const [cuotas, setCuotas] = useState('24');
  const [tipoCobro, setTipoCobro] = useState<'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'>('DIARIO');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [adicional, setAdicional] = useState<number | null>(null);
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState('');

  const interesNum = Number(interes);
  const cuotasNum = Number(cuotas);
  const montoNuevo = p.credito.saldoPendiente + (adicional ?? 0);
  const calculo = interesNum >= 0 && cuotasNum > 0 ? calcularCredito(montoNuevo, interesNum, cuotasNum) : null;

  function refinanciar() {
    if (!(interesNum >= 0) || !(cuotasNum > 0)) { setError('Interés y cuotas inválidos'); return; }
    setError('');
    p.onRefinanciar({ interesPct: interesNum, numCuotas: cuotasNum, tipoCobro, fechaInicio,
      dineroAdicional: adicional ?? 0, observacion });
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <Text style={s.info}>Saldo a refinanciar: {formatearMoneda(p.credito.saldoPendiente)}</Text>
      <MoneyInput etiqueta="Dinero adicional (opcional)" valor={adicional} onCambio={setAdicional} />
      <TextField etiqueta="Interés %" testID="interes" keyboardType="number-pad" value={interes} onChangeText={setInteres} />
      <TextField etiqueta="Número de cuotas" testID="cuotas" keyboardType="number-pad" value={cuotas} onChangeText={setCuotas} />
      <Selector etiqueta="Tipo de cobro" valor={tipoCobro} opciones={TIPOS}
        onCambio={(v) => setTipoCobro(v as 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL')} testIDPrefijo="sel-tipo" />
      <TextField etiqueta="Fecha primer cobro (AAAA-MM-DD)" value={fechaInicio} onChangeText={setFechaInicio} />
      <TextField etiqueta="Observación" value={observacion} onChangeText={setObservacion} />
      {calculo && (
        <Card style={{ marginBottom: theme.spacing(3) }}>
          <View style={s.fila}><Text style={s.etq}>Nuevo total</Text><Text style={s.val}>{formatearMoneda(calculo.totalAPagar)}</Text></View>
          <View style={s.fila}><Text style={s.etq}>Valor cuota</Text><Text style={s.val}>{formatearMoneda(calculo.valorCuota)}</Text></View>
        </Card>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Refinanciar" icono="refinanciar" onPress={refinanciar} cargando={p.guardando} deshabilitado={!p.conectado} />
      <Button titulo="Cancelar" variante="secundario" onPress={p.onCancelar} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  info: { color: theme.colors.texto, fontWeight: '600', marginBottom: theme.spacing(3) },
  fila: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: theme.spacing(1) },
  etq: { color: theme.colors.textoSuave }, val: { fontWeight: '700', color: theme.colors.texto },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
