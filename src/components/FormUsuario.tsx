import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { Usuario } from '../types/models';
import { theme } from '../theme';
import { Button } from './ui/Button';
import { Selector } from './Selector';
import { TextField } from './ui/TextField';

const ROLES = [{ valor: 'trabajador', texto: 'Trabajador' }, { valor: 'supervisor', texto: 'Supervisor' }];

export function FormUsuario(p: {
  inicial?: Usuario; guardando: boolean;
  onCrear: (d: { email: string; contrasena: string; nombre: string; apellido: string;
    telefono: string; documento: string; rol: 'supervisor' | 'trabajador' }) => void;
  onEditar: (d: { rol?: 'supervisor' | 'trabajador'; activo?: boolean }) => void;
}) {
  const editar = !!p.inicial;
  const [email, setEmail] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [nombre, setNombre] = useState(p.inicial?.nombre ?? '');
  const [apellido, setApellido] = useState(p.inicial?.apellido ?? '');
  const [telefono, setTelefono] = useState('');
  const [documento, setDocumento] = useState('');
  const [rol, setRol] = useState<'supervisor' | 'trabajador'>(
    (p.inicial?.rol as 'supervisor' | 'trabajador') ?? 'trabajador');
  const [activo, setActivo] = useState(p.inicial?.activo ?? true);
  const [error, setError] = useState('');

  function enviar() {
    if (editar) { p.onEditar({ rol, activo }); return; }
    if (!email.trim() || contrasena.length < 8 || !nombre.trim() || !apellido.trim()) {
      setError('Correo, contraseña (mín. 8), nombre y apellido son obligatorios'); return;
    }
    setError('');
    p.onCrear({ email: email.trim(), contrasena, nombre: nombre.trim(), apellido: apellido.trim(),
      telefono: telefono.trim(), documento: documento.trim(), rol });
  }

  return (
    <ScrollView contentContainerStyle={s.caja}>
      {!editar && (
        <>
          <TextField etiqueta="Correo" testID="email" autoCapitalize="none" keyboardType="email-address"
            value={email} onChangeText={setEmail} />
          <TextField etiqueta="Contraseña (mín. 8)" testID="contrasena" secureTextEntry
            value={contrasena} onChangeText={setContrasena} />
        </>
      )}
      <TextField etiqueta="Nombre" testID="nombre" value={nombre} onChangeText={setNombre} editable={!editar} />
      <TextField etiqueta="Apellido" testID="apellido" value={apellido} onChangeText={setApellido} editable={!editar} />
      {!editar && <TextField etiqueta="Teléfono" testID="telefono" value={telefono} onChangeText={setTelefono} />}
      {!editar && <TextField etiqueta="Documento" testID="documento" value={documento} onChangeText={setDocumento} />}
      <Selector etiqueta="Rol" valor={rol} opciones={ROLES}
        onCambio={(v) => setRol(v as 'supervisor' | 'trabajador')} testIDPrefijo="sel-rol" />
      {editar && (
        <View style={s.fila}>
          <Text style={{ color: theme.colors.texto }}>Usuario activo</Text>
          <Switch value={activo} onValueChange={setActivo} />
        </View>
      )}
      {editar && <Text style={s.aviso}>Si cambias el rol, el usuario debe cerrar sesión y volver a entrar.</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button titulo={editar ? 'Guardar cambios' : 'Crear usuario'} icono="cliente" onPress={enviar} cargando={p.guardando} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caja: { padding: theme.spacing(4), backgroundColor: theme.colors.fondo },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing(2) },
  aviso: { color: theme.colors.alerta, fontSize: theme.fontSize.xs, marginBottom: theme.spacing(2) },
  error: { color: theme.colors.peligro, textAlign: 'center', marginBottom: theme.spacing(2) },
});
