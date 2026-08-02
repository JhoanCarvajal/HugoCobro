import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BannerConexion } from '../../src/components/BannerConexion';
import { FilaCredito } from '../../src/components/FilaCredito';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Icono } from '../../src/components/ui/Icono';
import { Screen } from '../../src/components/ui/Screen';
import { useClientesRuta } from '../../src/features/clientes/useClientesRuta';
import { useCreditosRuta } from '../../src/features/creditos/useCreditosRuta';
import { useRutaStore } from '../../src/stores/rutaStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import { hoyISO } from '../../src/utils/fecha';
import { theme } from '../../src/theme';

export default function Cobros() {
  const router = useRouter();
  const ruta = useRutaStore((s) => s.ruta);
  const negocio = useSessionStore((s) => s.negocio);
  const [seccion, setSeccion] = useState<'creditos' | 'clientes'>('creditos');
  const [busqueda, setBusqueda] = useState('');
  const { creditos, cargando: cargandoCreditos } = useCreditosRuta(ruta?.id ?? null);
  const { clientes, cargando: cargandoClientes } = useClientesRuta(ruta?.id ?? null, 'todos');
  const hoy = hoyISO(negocio?.zonaHoraria);

  if (!ruta) return (
    <Screen edges={['top']} sinPadding>
      <EmptyState icono="ruta" titulo="Selecciona una ruta"
        descripcion="Elige una ruta en la pestaña Rutas para ver sus cobros" />
    </Screen>
  );

  const q = busqueda.trim().toLowerCase();
  const creditosFiltrados = creditos.filter((c) => c.nombreCliente.toLowerCase().includes(q));
  const clientesFiltrados = clientes.filter((c) =>
    `${c.nombre} ${c.apellido}`.toLowerCase().includes(q) || c.documento.includes(q));

  return (
    <Screen edges={['top']} sinPadding>
      <BannerConexion />
      <View style={s.segmento}>
        {(['creditos', 'clientes'] as const).map((sec) => (
          <Pressable key={sec} onPress={() => setSeccion(sec)}
            style={[s.segBoton, seccion === sec && s.segActivo]}>
            <Text style={[s.segTexto, seccion === sec && s.segTextoActivo]}>
              {sec === 'creditos' ? `Créditos (${creditos.length})` : `Clientes (${clientes.length})`}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={s.buscadorFila}>
        <Icono nombre="buscar" tamaño={theme.iconSize.md} color={theme.colors.textoSuave} />
        <TextInput style={s.busquedaInput} placeholder="Buscar por nombre o documento…"
          value={busqueda} onChangeText={setBusqueda} placeholderTextColor={theme.colors.textoSuave} />
      </View>
      {seccion === 'creditos' ? (
        cargandoCreditos ? <CargandoPantalla /> : (
          <FlatList data={creditosFiltrados} keyExtractor={(c) => c.id}
            contentContainerStyle={s.lista}
            renderItem={({ item }) => (
              <FilaCredito credito={item} hoy={hoy} onPress={() => router.push(`/credito/${item.id}`)} />
            )}
            ListEmptyComponent={<EmptyState icono="cobrar" titulo="Sin créditos activos" />} />
        )
      ) : (
        cargandoClientes ? <CargandoPantalla /> : (
        <>
          <FlatList data={clientesFiltrados} keyExtractor={(c) => c.id}
            contentContainerStyle={s.lista}
            renderItem={({ item }) => (
              <Pressable style={s.filaCliente} onPress={() => router.push(`/cliente/${item.id}`)}>
                <View style={{ flex: 1 }}>
                  <Text style={s.nombre}>{item.nombre} {item.apellido}</Text>
                  <Text style={s.detalle}>{item.telefono} · {item.direccionCasa}</Text>
                </View>
                {item.creditosActivos > 0 && <Badge texto="CON CRÉDITO" tono="neutro" />}
                {!item.activo && <Badge texto="INACTIVO" tono="peligro" />}
              </Pressable>
            )}
            ListEmptyComponent={<EmptyState icono="cliente" titulo="Sin clientes" />} />
          <View style={s.pie}><Button titulo="Nuevo cliente" icono="agregar" onPress={() => router.push('/cliente/nuevo')} /></View>
        </>
        )
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  segmento: { flexDirection: 'row', margin: theme.spacing(3), borderRadius: theme.radius.md,
    backgroundColor: theme.colors.borde, padding: theme.spacing(1) },
  segBoton: { flex: 1, padding: theme.spacing(2), borderRadius: theme.radius.sm, alignItems: 'center' },
  segActivo: { backgroundColor: theme.colors.tarjeta },
  segTexto: { color: theme.colors.textoSuave, fontWeight: '600' },
  segTextoActivo: { color: theme.colors.texto },
  buscadorFila: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    marginHorizontal: theme.spacing(3), marginBottom: theme.spacing(2),
    backgroundColor: theme.colors.tarjeta, borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing(3),
    borderWidth: 1, borderColor: theme.colors.borde },
  busquedaInput: { flex: 1, paddingVertical: theme.spacing(3) },
  lista: { padding: theme.spacing(3) },
  filaCliente: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2),
    backgroundColor: theme.colors.tarjeta, padding: theme.spacing(4), borderRadius: theme.radius.md,
    marginBottom: theme.spacing(2), borderWidth: 1, borderColor: theme.colors.borde },
  nombre: { fontSize: theme.fontSize.md, fontWeight: '600', color: theme.colors.texto },
  detalle: { fontSize: theme.fontSize.sm, color: theme.colors.textoSuave, marginTop: theme.spacing(1) },
  pie: { padding: theme.spacing(3) },
});
