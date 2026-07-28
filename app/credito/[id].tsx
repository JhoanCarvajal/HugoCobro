import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { ModalCobrar } from '../../src/components/ModalCobrar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { useCredito } from '../../src/features/creditos/useCredito';
import { encolarAbono, listarAbonosDeCredito } from '../../src/features/movimientos/movimientosService';
import { db } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import type { Movimiento } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function DetalleCredito() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const { credito } = useCredito(id ?? null);
  const [abonos, setAbonos] = useState<Movimiento[]>([]);
  const [modal, setModal] = useState(false);
  const pendientes = usePendientesStore((s) => s.pendientes);

  useEffect(() => {
    if (!usuario?.negocioId || !id) return;
    void listarAbonosDeCredito(db, usuario.negocioId, id).then(setAbonos);
  }, [usuario?.negocioId, id, pendientes.length]);

  if (!credito || !usuario?.negocioId || !negocio) return null;
  // saldoPendiente ya refleja los abonos encolados vía latency compensation
  const tope = credito.saldoPendiente;

  function cobrar(monto: number) {
    const { movId, confirmado } = encolarAbono(db, {
      negocioId: usuario!.negocioId!, credito: credito!, monto,
      uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
    });
    usePendientesStore.getState().agregar({
      movId, uid: usuario!.uid, tipo: 'ABONO', monto, etiqueta: `Abono ${credito!.nombreCliente}`,
      negocioId: usuario!.negocioId!, rutaId: credito!.rutaId, creditoId: credito!.id,
      capturadoEn: Date.now(),
    });
    confirmado
      .then(() => usePendientesStore.getState().retirar(movId))
      .catch(() => usePendientesStore.getState().marcarFallido(movId));
    setModal(false);
  }

  const pendientesDeEste = pendientes.filter((p) => p.creditoId === credito.id);

  return (
    <View style={s.caja}>
      <Card style={{ margin: theme.spacing(3) }}>
        <Text style={s.nombre}>{credito.nombreCliente}</Text>
        <Text style={s.detalle}>Prestado {formatearMoneda(credito.montoPrestado)} al {credito.interesPct}% · {credito.numCuotas} cuotas {credito.tipoCobro.toLowerCase().replace('_', ' ')}</Text>
        <View style={s.filaSaldo}>
          <Text style={s.detalle}>Saldo pendiente</Text>
          <Money valor={credito.saldoPendiente} grande />
        </View>
        {credito.estado !== 'ACTIVO' && <Badge texto={credito.estado} tono="neutro" />}
        <Button titulo={`Cobrar (cuota ${formatearMoneda(credito.valorCuota)})`}
          onPress={() => setModal(true)} deshabilitado={credito.estado !== 'ACTIVO' || tope <= 0} />
      </Card>
      <Text style={s.subtitulo}>Abonos</Text>
      <FlatList data={abonos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={pendientesDeEste.length ? (
          <Text style={s.pendiente}>🕓 {pendientesDeEste.length} abono(s) sin sincronizar</Text>) : null}
        renderItem={({ item }) => (
          <View style={s.filaAbono}>
            <Text style={s.detalle}>{item.fechaDia}{item.estado === 'ANULADO' ? ' · ANULADO' : ''}</Text>
            <Money valor={item.monto} />
          </View>
        )}
        ListEmptyComponent={<Text style={[s.detalle, { textAlign: 'center' }]}>Sin abonos aún</Text>} />
      <ModalCobrar visible={modal} credito={credito} tope={tope}
        onCobrar={cobrar} onCerrar={() => setModal(false)} />
      <View style={{ padding: theme.spacing(3) }}>
        <Button titulo="Volver" variante="secundario" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  filaSaldo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: theme.spacing(3) },
  subtitulo: { fontSize: theme.fontSize.md, fontWeight: '700', marginHorizontal: theme.spacing(3), color: theme.colors.texto },
  filaAbono: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(3), borderRadius: theme.radius.sm, marginBottom: theme.spacing(1) },
  pendiente: { color: theme.colors.alerta, marginBottom: theme.spacing(2), fontWeight: '600' },
});
