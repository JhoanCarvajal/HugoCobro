import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { nuevaRutaSchema } from '../features/rutas/rutasSchema';
import type { Ruta, Usuario } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

export function FormRuta(p: {
  inicial?: Ruta; usuarios: Usuario[]; guardando: boolean;
  onGuardar: (datos: { nombre: string; trabajadorId: string; supervisorId: string }, activa: boolean) => void;
}) {
  const [nombre, setNombre] = useState(p.inicial?.nombre ?? '');
  const [trabajadorId, setTrabajadorId] = useState<string | null>(p.inicial?.trabajadorId ?? null);
  const [supervisorId, setSupervisorId] = useState<string | null>(p.inicial?.supervisorId ?? null);
  const [activa, setActiva] = useState(p.inicial?.activa ?? true);
  const [error, setError] = useState('');

  const opcion = (u: Usuario) => ({ valor: u.uid, texto: `${u.nombre} ${u.apellido}` });
  const trabajadores = p.usuarios.filter((u) => u.rol === 'trabajador').map(opcion);
  const supervisores = p.usuarios.filter((u) => u.rol === 'supervisor').map(opcion);

  function guardar() {
    const r = nuevaRutaSchema.safeParse({ nombre, trabajadorId: trabajadorId ?? '', supervisorId: supervisorId ?? '' });
    if (!r.success) { setError(r.error.issues[0].message); return; }
    setError('');
    p.onGuardar(r.data, activa);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      <TextField etiqueta="Nombre de la ruta" testID="nombre-ruta" value={nombre} onChangeText={setNombre} />
      <Selector etiqueta="Trabajador asignado" valor={trabajadorId} opciones={trabajadores}
        onCambio={setTrabajadorId} testIDPrefijo="sel-trabajador" />
      <Selector etiqueta="Supervisor asignado" valor={supervisorId} opciones={supervisores}
        onCambio={setSupervisorId} testIDPrefijo="sel-supervisor" />
      {!!p.inicial && (
        <View style={s.filaActiva}>
          <Text style={{ color: theme.colors.texto }}>Ruta activa</Text>
          <Switch value={activa} onValueChange={setActiva} />
        </View>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo="Guardar" icono="ruta" onPress={guardar} cargando={p.guardando} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  filaActiva: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(3) },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
});
