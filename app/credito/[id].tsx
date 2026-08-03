import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../../src/config/modo';
import { ModalAnular } from '../../src/components/ModalAnular';
import { ModalCobrar } from '../../src/components/ModalCobrar';
import { FormRefinanciar } from '../../src/components/FormRefinanciar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Money } from '../../src/components/ui/Money';
import { Screen } from '../../src/components/ui/Screen';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { useCredito } from '../../src/features/creditos/useCredito';
import { TIPOS_ANULABLES } from '../../src/features/movimientos/anulables';
import { encolarAbono, listarAbonosDeCredito } from '../../src/features/movimientos/movimientosService';
import { anularMovimiento, refinanciarCredito } from '../../src/features/operaciones/operacionesService';
import { db, functions } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
import { formatearMoneda } from '../../src/utils/dinero';
import type { Movimiento } from '../../src/types/models';
import { theme } from '../../src/theme';

export default function DetalleCredito() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const conectado = useConectividad();
  const { credito } = useCredito(id ?? null);
  const [abonos, setAbonos] = useState<Movimiento[]>([]);
  const [modal, setModal] = useState(false);
  const [refinanciando, setRefinanciando] = useState(false);
  const [guardandoRef, setGuardandoRef] = useState(false);
  const [anulandoAbono, setAnulandoAbono] = useState<Movimiento | null>(null);
  const [anulandoAbonoEnvio, setAnulandoAbonoEnvio] = useState(false);
  const [cobrando, setCobrando] = useState(false);
  const pendientes = usePendientesStore((s) => s.pendientes);
  const puedeRefinanciar = tienePermiso(usuario, negocio, 'refinanciarCreditos');
  const puedeAnular = tienePermiso(usuario, negocio, 'anularMovimientos');

  useEffect(() => {
    if (!usuario?.negocioId || !id) return;
    void listarAbonosDeCredito(db, usuario.negocioId, id).then(setAbonos);
  }, [usuario?.negocioId, id, pendientes.length]);

  if (!credito || !usuario?.negocioId || !negocio) return <CargandoPantalla />;
  // saldoPendiente ya refleja los abonos encolados vía latency compensation
  const tope = credito.saldoPendiente;

  async function cobrar(monto: number) {
    if (cobrando) return;
    if (MODO_OFFLINE_HABILITADO) {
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
      return;
    }
    // Modo solo-online: fail-fast por conectividad, sin pendientesStore.
    if (!conectado) {
      toast.error('No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setCobrando(true);
    try {
      const { confirmado } = encolarAbono(db, {
        negocioId: usuario!.negocioId!, credito: credito!, monto,
        uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria,
      });
      await confirmado;
      toast.exito('Cobro registrado');
      setModal(false);
      try {
        setAbonos(await listarAbonosDeCredito(db, usuario!.negocioId!, credito!.id));
      } catch (e) {
        // El abono ya se registró; si el refresco de la lista falla, se corrige al re-montar la pantalla.
        console.warn('No se pudo refrescar la lista de abonos tras cobrar', e);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCobrando(false);
    }
  }

  async function hacerRefinanciar(datos: { interesPct: number; numCuotas: number;
    tipoCobro: 'DIARIO' | 'CADA_DOS_DIAS' | 'SEMANAL'; fechaInicio: string; dineroAdicional: number; observacion: string }) {
    if (!usuario?.negocioId || !credito) return;
    if (guardandoRef) return;
    setGuardandoRef(true);
    try {
      const r = await refinanciarCredito(functions, { negocioId: usuario.negocioId, creditoId: credito.id, ...datos });
      setRefinanciando(false);
      toast.exito('Crédito refinanciado');
      router.replace(`/credito/${r.creditoNuevoId}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setGuardandoRef(false); }
  }
  async function anularAbono(motivo: string) {
    if (!anulandoAbono || !usuario?.negocioId || anulandoAbonoEnvio) return;
    setAnulandoAbonoEnvio(true);
    try {
      await anularMovimiento(functions, { negocioId: usuario.negocioId, movimientoId: anulandoAbono.id, motivo });
      toast.exito('Abono anulado');
      setAnulandoAbono(null);
      void listarAbonosDeCredito(db, usuario.negocioId, credito!.id).then(setAbonos)
        .catch((e) => console.warn('No se pudo refrescar la lista de abonos tras anular', e));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAnulandoAbonoEnvio(false);
    }
  }

  const pendientesDeEste = pendientes.filter((p) => p.creditoId === credito.id);

  if (refinanciando && credito) {
    return (
      <Screen sinPadding>
        <FormRefinanciar credito={credito} conectado={conectado} guardando={guardandoRef}
          onRefinanciar={(d) => { void hacerRefinanciar(d); }} onCancelar={() => setRefinanciando(false)} />
      </Screen>
    );
  }

  return (
    <Screen sinPadding>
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
            onPress={() => setModal(true)}
            deshabilitado={credito.estado !== 'ACTIVO' || tope <= 0 || (!MODO_OFFLINE_HABILITADO && !conectado) || cobrando} />
          {puedeRefinanciar && credito.estado === 'ACTIVO' && credito.saldoPendiente > 0 && (
            <Button titulo="Refinanciar" variante="secundario" onPress={() => setRefinanciando(true)} />
          )}
        </Card>
        <Text style={s.subtitulo}>Abonos</Text>
        <FlatList data={abonos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
          ListHeaderComponent={MODO_OFFLINE_HABILITADO && pendientesDeEste.length ? (
            <Text style={s.pendiente}>🕓 {pendientesDeEste.length} abono(s) sin sincronizar</Text>) : null}
          renderItem={({ item }) => (
            <View style={s.filaAbono}>
              <Text style={s.detalle}>{item.fechaDia}{item.estado === 'ANULADO' ? ' · ANULADO' : ''}</Text>
              <Money valor={item.monto} />
              {puedeAnular && item.estado === 'VIGENTE' && TIPOS_ANULABLES.includes(item.tipo) && (
                <Pressable onPress={() => setAnulandoAbono(item)} style={s.anular}>
                  <Text style={s.anularTexto}>Anular</Text>
                </Pressable>
              )}
            </View>
          )}
          ListEmptyComponent={<EmptyState icono="cobrar" titulo="Sin abonos aún" />} />
        <ModalCobrar visible={modal} credito={credito} tope={tope} enviando={cobrando}
          onCobrar={cobrar} onCerrar={() => setModal(false)} />
        <ModalAnular visible={anulandoAbono !== null} enviando={anulandoAbonoEnvio}
          etiqueta={anulandoAbono ? `Abono ${formatearMoneda(anulandoAbono.monto)}` : ''}
          onAnular={(m) => { void anularAbono(m); }} onCerrar={() => setAnulandoAbono(null)} />
        <View style={{ padding: theme.spacing(3) }}>
          <Button titulo="Volver" variante="secundario" onPress={() => router.back()} />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, backgroundColor: theme.colors.fondo },
  nombre: { fontSize: theme.fontSize.lg, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  filaSaldo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: theme.spacing(3) },
  subtitulo: { fontSize: theme.fontSize.md, fontWeight: '700', marginHorizontal: theme.spacing(3), color: theme.colors.texto },
  filaAbono: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(3), borderRadius: theme.radius.sm, marginBottom: theme.spacing(1) },
  pendiente: { color: theme.colors.alerta, marginBottom: theme.spacing(2), fontWeight: '600' },
  anular: { marginLeft: theme.spacing(2), paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1),
    borderRadius: theme.radius.sm, borderWidth: 1, borderColor: theme.colors.peligro },
  anularTexto: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, fontWeight: '700' },
});
