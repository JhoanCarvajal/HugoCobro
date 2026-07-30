import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Money } from '../../src/components/ui/Money';
import { MoneyInput } from '../../src/components/ui/MoneyInput';
import { tienePermiso } from '../../src/features/auth/permisos';
import { useConectividad } from '../../src/features/conexion/useConectividad';
import { cerrarCuadre } from '../../src/features/cuadres/cuadresService';
import { useCuadreVigente } from '../../src/features/cuadres/useCuadreVigente';
import { useResumenDia } from '../../src/features/movimientos/useResumenDia';
import { useRutas } from '../../src/features/rutas/useRutas';
import { functions } from '../../src/lib/firebase';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { formatearMoneda } from '../../src/utils/dinero';
import { agregarDias, hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

export default function CuadreScreen() {
  const usuario = useSessionStore((s) => s.usuario);
  const negocio = useSessionStore((s) => s.negocio);
  const rutaSel = useRutaStore((s) => s.ruta);
  const { rutas } = useRutas();
  const ruta = rutas.find((r) => r.id === rutaSel?.id) ?? rutaSel;
  const conectado = useConectividad();
  const [fecha, setFecha] = useState(hoyISO(negocio?.zonaHoraria));
  const [contado, setContado] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [cerrando, setCerrando] = useState(false);
  const { resumen } = useResumenDia(ruta?.id ?? null, fecha);
  const { cuadre } = useCuadreVigente(ruta?.id ?? null, fecha);

  if (!tienePermiso(usuario, negocio, 'hacerCuadre')) {
    return <View style={s.centro}><Text style={s.detalle}>No tienes permiso para hacer cuadres</Text></View>;
  }
  if (!ruta) return <View style={s.centro}><Text style={s.detalle}>Selecciona una ruta en Rutas</Text></View>;

  const esHoy = fecha === hoyISO(negocio?.zonaHoraria);
  const saldoEsperado = ruta.saldoActual; // válido para el cuadre del día en curso
  const diferencia = contado !== null ? contado - saldoEsperado : null;

  async function cerrar() {
    if (contado === null || !usuario?.negocioId) return;
    setCerrando(true); setMensaje('');
    try {
      const r = await cerrarCuadre(functions, { negocioId: usuario.negocioId, rutaId: ruta!.id,
        fechaDia: fecha, efectivoContado: contado });
      setMensaje(`Cuadre v${cuadre ? cuadre.version + 1 : 1} cerrado. Diferencia: ${formatearMoneda(r.diferencia)}`);
      setContado(null);
    } catch (e) {
      setMensaje(`Error: ${(e as Error).message}`);
    } finally {
      setCerrando(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing(3) }} style={{ backgroundColor: theme.colors.fondo }}>
      <View style={s.nav}>
        <Button titulo="←" variante="secundario" onPress={() => setFecha(agregarDias(fecha, -1))} />
        <Text style={s.fecha}>{ruta.nombre} · {fecha}</Text>
        <Button titulo="→" variante="secundario" deshabilitado={esHoy} onPress={() => setFecha(agregarDias(fecha, 1))} />
      </View>
      <Card style={{ marginBottom: theme.spacing(3) }}>
        <Fila etiqueta="Cobrado" valor={resumen.cobrado} />
        <Fila etiqueta="Ingresado" valor={resumen.ingresado} />
        <Fila etiqueta="Invertido" valor={resumen.invertido} />
        <Fila etiqueta="Gastado" valor={resumen.gastado} />
        <Fila etiqueta="Retirado" valor={resumen.retirado} />
        <Fila etiqueta="Prestado" valor={resumen.prestado} />
        {esHoy && (
          <View style={[s.fila, { borderTopWidth: 1, borderColor: theme.colors.borde, paddingTop: theme.spacing(2) }]}>
            <Text style={s.etiquetaFuerte}>Efectivo esperado</Text><Money valor={saldoEsperado} grande />
          </View>
        )}
      </Card>
      {esHoy ? (
        <>
          <MoneyInput etiqueta="Efectivo contado" valor={contado} onCambio={setContado} />
          {diferencia !== null && (
            <Text style={[s.diferencia, { color: diferencia === 0 ? theme.colors.exito : theme.colors.peligro }]}>
              Diferencia: {formatearMoneda(diferencia)}{diferencia === 0 ? ' ✓ cuadra' : diferencia > 0 ? ' (sobra)' : ' (falta)'}
            </Text>
          )}
          {!!mensaje && <Text style={s.mensaje}>{mensaje}</Text>}
          <Button titulo={cuadre ? `Re-cuadrar (hay v${cuadre.version})` : 'Cerrar cuadre'}
            onPress={() => { void cerrar(); }} cargando={cerrando}
            deshabilitado={contado === null || !conectado} />
        </>
      ) : (
        <Text style={s.aviso}>Solo el día en curso puede cuadrarse. Estás viendo un día pasado en modo solo lectura.</Text>
      )}
      {cuadre && (
        <Card style={{ marginTop: theme.spacing(3) }}>
          <Text style={s.detalle}>Cuadre vigente v{cuadre.version} · contado {formatearMoneda(cuadre.efectivoContado)} · diferencia {formatearMoneda(cuadre.diferencia)}</Text>
        </Card>
      )}
      {!conectado && <Text style={s.aviso}>El cuadre requiere conexión</Text>}
    </ScrollView>
  );
}

function Fila(p: { etiqueta: string; valor: number }) {
  return <View style={s.fila}><Text style={s.detalle}>{p.etiqueta}</Text><Money valor={p.valor} /></View>;
}

const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.fondo },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing(3) },
  fecha: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: theme.spacing(1) },
  etiquetaFuerte: { fontSize: theme.fontSize.md, fontWeight: '700', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave },
  diferencia: { fontSize: theme.fontSize.lg, fontWeight: '800', textAlign: 'center', marginVertical: theme.spacing(2) },
  mensaje: { textAlign: 'center', marginVertical: theme.spacing(2), color: theme.colors.texto },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginTop: theme.spacing(2), fontWeight: '600' },
});
