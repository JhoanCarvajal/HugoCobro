import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { nuevoClienteSchema, type NuevoCliente } from '../features/clientes/clientesSchema';
import type { Cliente } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

const CAMPOS = [
  ['nombre', 'Nombre'], ['apellido', 'Apellido'], ['documento', 'Documento'],
  ['direccionCasa', 'Dirección casa'], ['direccionNegocio', 'Dirección negocio (opcional)'],
  ['telefono', 'Teléfono'], ['telefono2', 'Teléfono opcional'], ['observacion', 'Observación'],
] as const;

export function FormCliente(p: {
  inicial?: Cliente; conectado: boolean; guardando: boolean;
  onGuardar: (datos: NuevoCliente, activo: boolean) => void;
}) {
  const [valores, setValores] = useState<Record<string, string>>({
    nombre: p.inicial?.nombre ?? '', apellido: p.inicial?.apellido ?? '',
    documento: p.inicial?.documento ?? '', direccionCasa: p.inicial?.direccionCasa ?? '',
    direccionNegocio: p.inicial?.direccionNegocio ?? '', telefono: p.inicial?.telefono ?? '',
    telefono2: p.inicial?.telefono2 ?? '', observacion: p.inicial?.observacion ?? '',
  });
  const [activo, setActivo] = useState(p.inicial?.activo ?? true);
  const [errores, setErrores] = useState<Record<string, string>>({});

  function guardar() {
    const r = nuevoClienteSchema.safeParse({ ...valores, telefono2: valores.telefono2 || null });
    if (!r.success) {
      const e: Record<string, string> = {};
      r.error.issues.forEach((i) => { e[String(i.path[0])] = i.message; });
      setErrores(e);
      return;
    }
    setErrores({});
    p.onGuardar(r.data, activo);
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      {CAMPOS.map(([campo, etiqueta]) => (
        <TextField key={campo} etiqueta={etiqueta} testID={campo}
          value={valores[campo]} error={errores[campo]}
          onChangeText={(t) => setValores((v) => ({ ...v, [campo]: t }))} />
      ))}
      {!!p.inicial && (
        <View style={s.filaActivo}>
          <Text style={{ color: theme.colors.texto }}>Cliente activo</Text>
          <Switch value={activo} onValueChange={setActivo} />
        </View>
      )}
      {!p.conectado && <Text style={s.aviso}>Necesitas conexión</Text>}
      <Button titulo="Guardar" icono="cliente" onPress={guardar} cargando={p.guardando} deshabilitado={!p.conectado} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  filaActivo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(3) },
  aviso: { color: theme.colors.alerta, textAlign: 'center', marginBottom: theme.spacing(2), fontWeight: '600' },
});
