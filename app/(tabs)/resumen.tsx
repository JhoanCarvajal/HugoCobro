import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { Button } from '../../src/components/ui/Button';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useResumenDia } from '../../src/features/movimientos/useResumenDia';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { agregarDias, hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

const FILAS = [
  ['cobrado', 'Cobrado', 'numAbonos'], ['prestado', 'Prestado', 'numDesembolsos'],
  ['gastado', 'Gastado', 'numGastos'], ['ingresado', 'Ingresado', 'numIngresos'],
  ['invertido', 'Invertido', 'numInversiones'], ['retirado', 'Retirado', 'numRetiros'],
] as const;

export default function Resumen() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const ruta = useRutaStore((s) => s.ruta);
  const [fecha, setFecha] = useState(hoyISO(negocio?.zonaHoraria));
  const { resumen } = useResumenDia(ruta?.id ?? null, fecha);

  if (!tienePermiso(usuario, negocio, 'verResumenDiario')) {
    return <View style={s.centro}><Text style={s.detalle}>No tienes permiso para ver el resumen diario</Text></View>;
  }
  if (!ruta) return <View style={s.centro}><Text style={s.detalle}>Selecciona una ruta</Text></View>;

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing(3) }} style={{ backgroundColor: theme.colors.fondo }}>
      <View style={s.nav}>
        <Button titulo="←" variante="secundario" onPress={() => setFecha(agregarDias(fecha, -1))} />
        <Text style={s.fecha}>{fecha}</Text>
        <Button titulo="→" variante="secundario" onPress={() => setFecha(agregarDias(fecha, 1))} />
      </View>
      {FILAS.map(([campo, etiqueta, contador]) => (
        <Card key={campo} style={{ marginBottom: theme.spacing(2) }}>
          <View style={s.fila}>
            <View>
              <Text style={s.etiqueta}>{etiqueta}</Text>
              <Text style={s.detalle}>{resumen[contador]} movimiento(s)</Text>
            </View>
            <Money valor={resumen[campo]} />
          </View>
        </Card>
      ))}
      <Card>
        <View style={s.fila}><Text style={s.etiqueta}>Saldo inicio del día</Text><Money valor={resumen.saldoInicioDia} /></View>
        <View style={s.fila}><Text style={s.etiqueta}>Saldo fin del día</Text><Money valor={resumen.saldoFinDia} /></View>
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing(3) },
  fecha: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  etiqueta: { fontSize: theme.fontSize.md, color: theme.colors.texto, fontWeight: '600' },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
});
