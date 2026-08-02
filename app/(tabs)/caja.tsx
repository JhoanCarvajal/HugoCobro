import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MODO_OFFLINE_HABILITADO } from '../../src/config/modo';
import { BannerConexion } from '../../src/components/BannerConexion';
import { ModalAnular } from '../../src/components/ModalAnular';
import { ModalMovimiento } from '../../src/components/ModalMovimiento';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Money } from '../../src/components/ui/Money';
import { Screen } from '../../src/components/ui/Screen';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { TIPOS_ANULABLES } from '../../src/features/movimientos/anulables';
import { encolarMovimientoCaja } from '../../src/features/movimientos/movimientosService';
import { useMovimientosDia } from '../../src/features/movimientos/useMovimientosDia';
import { anularMovimiento } from '../../src/features/operaciones/operacionesService';
import { useRutas } from '../../src/features/rutas/useRutas';
import { db, functions } from '../../src/lib/firebase';
import { usePendientesStore } from '../../src/stores/pendientesStore';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { toast } from '../../src/stores/toastStore';
import { formatearMoneda } from '../../src/utils/dinero';
import { hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

type TipoCaja = 'GASTO' | 'INGRESO' | 'INVERSION' | 'RETIRO';
const TITULOS: Record<TipoCaja, string> = {
  GASTO: 'Registrar gasto', INGRESO: 'Registrar ingreso',
  INVERSION: 'Registrar inversión', RETIRO: 'Registrar retiro',
};

export default function Caja() {
  const router = useRouter();
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const rutaSel = useRutaStore((s) => s.ruta);
  const { rutas } = useRutas();
  const ruta = rutas.find((r) => r.id === rutaSel?.id) ?? rutaSel; // saldo en vivo
  const conectado = useConectividad();
  const [modal, setModal] = useState<TipoCaja | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [anulando, setAnulando] = useState<import('../../src/types/models').Movimiento | null>(null);
  const [anulandoEnvio, setAnulandoEnvio] = useState(false);
  const hoy = hoyISO(negocio?.zonaHoraria);
  const { movimientos } = useMovimientosDia(ruta?.id ?? null, hoy);
  const pendientes = usePendientesStore((s) => s.pendientes);

  if (!ruta || !usuario || !negocio) return <Screen edges={['top']} sinPadding>{null}</Screen>;
  const fallidos = pendientes.filter((p) => p.estado === 'FALLIDO' && p.rutaId === ruta.id);
  const enCola = pendientes.filter((p) => p.estado === 'PENDIENTE' && p.rutaId === ruta.id);
  const puedeVerSaldo = tienePermiso(usuario, negocio, 'verSaldoCaja');
  const puedeAnular = tienePermiso(usuario, negocio, 'anularMovimientos');

  async function registrar(tipo: TipoCaja, monto: number, descripcion: string) {
    if (enviando) return;
    if ((tipo === 'GASTO' || tipo === 'RETIRO') && monto > ruta!.saldoActual) {
      toast.error('El monto supera el saldo de la caja');
      return;
    }
    if (MODO_OFFLINE_HABILITADO) {
      const { movId, confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
        tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
      if (tipo === 'GASTO' || tipo === 'INGRESO') {
        usePendientesStore.getState().agregar({ movId, uid: usuario!.uid, tipo, monto,
          etiqueta: `${TITULOS[tipo]}: ${descripcion}`,
          negocioId: usuario!.negocioId!, rutaId: ruta!.id, creditoId: null, capturadoEn: Date.now() });
        confirmado
          .then(() => usePendientesStore.getState().retirar(movId))
          .catch(() => usePendientesStore.getState().marcarFallido(movId));
      } else {
        // INVERSION/RETIRO no entran a pendientesStore (sin red de verificación): feedback directo si falla.
        void confirmado.catch(() => toast.error('No se registró el movimiento, intenta de nuevo'));
      }
      setModal(null);
      return;
    }
    // Modo solo-online: fail-fast por conectividad, sin pendientesStore.
    if (!conectado) {
      toast.error('No hay conexión a internet, intenta de nuevo cuando se restablezca');
      return;
    }
    setEnviando(true);
    try {
      const { confirmado } = encolarMovimientoCaja(db, { negocioId: usuario!.negocioId!, rutaId: ruta!.id,
        tipo, monto, descripcion, uid: usuario!.uid, zonaHoraria: negocio!.zonaHoraria });
      await confirmado;
      toast.exito('Movimiento registrado');
      setModal(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function reintentar(movIdViejo: string) {
    const p = pendientes.find((x) => x.movId === movIdViejo);
    if (!p) return;
    if (p.tipo === 'ABONO') {
      usePendientesStore.getState().retirar(movIdViejo); // se re-captura en el detalle; un abono nuevo crea su propio pendiente
      router.push(`/credito/${p.creditoId}`);
      return;
    }
    usePendientesStore.getState().retirar(movIdViejo);
    void registrar(p.tipo, p.monto, p.etiqueta.split(': ').slice(1).join(': ') || p.etiqueta);
  }

  async function confirmarAnular(motivo: string) {
    if (!anulando || anulandoEnvio) return;
    setAnulandoEnvio(true);
    try {
      await anularMovimiento(functions, { negocioId: usuario!.negocioId!, movimientoId: anulando.id, motivo });
      toast.exito('Movimiento anulado');
      setAnulando(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAnulandoEnvio(false);
    }
  }

  return (
    <Screen edges={['top']} sinPadding>
      <BannerConexion />
      {puedeVerSaldo && (
        <Card style={{ margin: theme.spacing(3) }}>
          <Text style={s.detalle}>Saldo de la caja — {ruta.nombre}</Text>
          <Money valor={ruta.saldoActual} grande />
        </Card>
      )}
      <View style={s.botones}>
        <Button titulo="Gasto" variante="peligro" icono="gasto"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('GASTO')} />
        <Button titulo="Ingreso" icono="ingreso"
          deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INGRESO')} />
        {tienePermiso(usuario, negocio, 'registrarInversiones') && (
          <Button titulo="Inversión" variante="secundario" icono="inversion"
            deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('INVERSION')} />)}
        {tienePermiso(usuario, negocio, 'registrarRetiros') && (
          <Button titulo="Retiro" variante="secundario" icono="retiro"
            deshabilitado={(!MODO_OFFLINE_HABILITADO && !conectado) || enviando} onPress={() => setModal('RETIRO')} />)}
      </View>
      {MODO_OFFLINE_HABILITADO && fallidos.map((f) => (
        <Card key={f.movId} style={s.fallido}>
          <Text style={s.fallidoTexto}>⚠️ {f.etiqueta} — {formatearMoneda(f.monto)} NO se sincronizó</Text>
          <Button titulo={f.tipo === 'ABONO' ? 'Ir al crédito' : 'Reintentar'} onPress={() => reintentar(f.movId)} />
        </Card>
      ))}
      <Text style={s.subtitulo}>Movimientos de hoy</Text>
      <FlatList data={movimientos} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: theme.spacing(3) }}
        ListHeaderComponent={MODO_OFFLINE_HABILITADO && enCola.length ? <Text style={s.pendiente}>🕓 {enCola.length} por sincronizar</Text> : null}
        renderItem={({ item }) => (
          <View style={s.fila}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.tipo}{item.descripcion ? ` · ${item.descripcion}` : ''}</Text>
              {item.estado === 'ANULADO' && <Badge texto="ANULADO" tono="neutro" />}
            </View>
            <Money valor={item.monto} />
            {puedeAnular && item.estado === 'VIGENTE' && TIPOS_ANULABLES.includes(item.tipo) && (
              <Pressable onPress={() => setAnulando(item)} style={s.anular}>
                <Text style={s.anularTexto}>Anular</Text>
              </Pressable>
            )}
          </View>
        )}
        ListEmptyComponent={<EmptyState icono="caja" titulo="Sin movimientos hoy" />} />
      <ModalMovimiento visible={modal !== null} titulo={modal ? TITULOS[modal] : ''} enviando={enviando}
        onRegistrar={(m, d) => { if (modal) void registrar(modal, m, d); }} onCerrar={() => setModal(null)} />
      <ModalAnular visible={anulando !== null} enviando={anulandoEnvio}
        etiqueta={anulando ? `${anulando.tipo} · ${formatearMoneda(anulando.monto)}` : ''}
        onAnular={(m) => { void confirmarAnular(m); }} onCerrar={() => setAnulando(null)} />
    </Screen>
  );
}

const s = StyleSheet.create({
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), paddingHorizontal: theme.spacing(3) },
  subtitulo: { fontSize: theme.fontSize.md, fontWeight: '700', margin: theme.spacing(3), color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.tarjeta,
    padding: theme.spacing(3), borderRadius: theme.radius.sm, marginBottom: theme.spacing(1) },
  nombre: { fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.texto },
  pendiente: { color: theme.colors.alerta, marginBottom: theme.spacing(2), fontWeight: '600' },
  fallido: { marginHorizontal: theme.spacing(3), marginTop: theme.spacing(2), borderColor: theme.colors.peligro },
  fallidoTexto: { color: theme.colors.peligro, fontWeight: '600', marginBottom: theme.spacing(2) },
  anular: { marginLeft: theme.spacing(2), paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1),
    borderRadius: theme.radius.sm, borderWidth: 1, borderColor: theme.colors.peligro },
  anularTexto: { color: theme.colors.peligro, fontSize: theme.fontSize.xs, fontWeight: '700' },
});
