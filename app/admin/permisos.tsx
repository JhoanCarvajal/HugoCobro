import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { CargandoPantalla } from '../../src/components/ui/CargandoPantalla';
import { Screen } from '../../src/components/ui/Screen';
import { ETIQUETA_PERMISO, LLAVES_PERMISOS } from '../../src/features/permisos/etiquetas';
import { db } from '../../src/lib/firebase';
import { toast } from '../../src/stores/toastStore';
import { useSessionStore } from '../../src/stores/sessionStore';
import type { PermisosRol } from '../../src/types/models';
import { theme } from '../../src/theme';

type Matriz = { supervisor: PermisosRol; trabajador: PermisosRol };

export default function AdminPermisos() {
  const usuario = useSessionStore((s) => s.usuario);
  const [matriz, setMatriz] = useState<Matriz | null>(null);
  const [guardando, setGuardando] = useState(false);
  const negocioId = usuario?.negocioId ?? null;

  useEffect(() => {
    if (!negocioId) return;
    return onSnapshot(doc(db, 'negocios', negocioId), (snap) => {
      const p = snap.data()?.permisos as Matriz | undefined;
      if (p) setMatriz(p);
    });
  }, [negocioId]);

  if (!negocioId || !matriz) return <CargandoPantalla />;

  function alternar(rol: 'supervisor' | 'trabajador', llave: keyof PermisosRol) {
    setMatriz((m) => m && ({ ...m, [rol]: { ...m[rol], [llave]: !m[rol][llave] } }));
  }

  async function guardar() {
    setGuardando(true);
    try { await updateDoc(doc(db, 'negocios', negocioId!), { permisos: matriz }); toast.exito('Permisos actualizados'); }
    catch (e) { toast.error((e as Error).message); }
    finally { setGuardando(false); }
  }

  return (
    <Screen edges={['bottom']} sinPadding>
      <ScrollView style={{ backgroundColor: theme.colors.fondo }} contentContainerStyle={{ padding: theme.spacing(3) }}>
        <View style={s.cabecera}>
          <Text style={[s.colPermiso, s.th]}>Permiso</Text>
          <Text style={s.th}>Superv.</Text>
          <Text style={s.th}>Trabaj.</Text>
        </View>
        <Card>
          {LLAVES_PERMISOS.map((llave) => (
            <View key={llave} style={s.fila}>
              <Text style={s.colPermiso}>{ETIQUETA_PERMISO[llave]}</Text>
              <Switch value={matriz.supervisor[llave]} onValueChange={() => alternar('supervisor', llave)} />
              <Switch value={matriz.trabajador[llave]} onValueChange={() => alternar('trabajador', llave)} />
            </View>
          ))}
        </Card>
        <View style={{ marginTop: theme.spacing(4) }}>
          <Button titulo="Guardar permisos" onPress={() => { void guardar(); }} cargando={guardando} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing(2), marginBottom: theme.spacing(2) },
  th: { width: 64, textAlign: 'center', fontSize: theme.fontSize.xs, fontWeight: '700', color: theme.colors.textoSuave },
  colPermiso: { flex: 1, fontSize: theme.fontSize.sm, color: theme.colors.texto },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: theme.spacing(2), borderBottomWidth: 1, borderColor: theme.colors.borde },
});
