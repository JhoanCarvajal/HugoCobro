import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Screen } from '../../src/components/ui/Screen';
import { TextField } from '../../src/components/ui/TextField';
import { login } from '../../src/features/auth/authService';
import { theme } from '../../src/theme';

const MENSAJES: Record<string, string> = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos',
  'auth/invalid-email': 'Correo inválido',
  'auth/user-disabled': 'Usuario deshabilitado — contacta al administrador',
  'auth/too-many-requests': 'Demasiados intentos, espera un momento',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar() {
    setError(''); setCargando(true);
    try {
      await login(email, clave); // el guard del layout redirige al detectar sesión
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? '';
      setError(MENSAJES[codigo] ?? 'No se pudo iniciar sesión');
    } finally {
      setCargando(false);
    }
  }

  return (
    <Screen sinPadding>
      <KeyboardAvoidingView style={s.caja} behavior="padding">
        <Text style={s.titulo}>HugoCobro</Text>
        <TextField etiqueta="Correo" testID="email" autoCapitalize="none"
          keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextField etiqueta="Contraseña" testID="clave" secureTextEntry
          value={clave} onChangeText={setClave} />
        {!!error && <Text style={s.error}>{error}</Text>}
        <Button titulo="Entrar" onPress={entrar} cargando={cargando}
          deshabilitado={!email.trim() || !clave} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  caja: { flex: 1, justifyContent: 'center', padding: theme.spacing(6), backgroundColor: theme.colors.fondo },
  titulo: { fontSize: theme.fontSize.xl, fontWeight: '800', textAlign: 'center',
    marginBottom: theme.spacing(8), color: theme.colors.primario },
  error: { color: theme.colors.peligro, marginBottom: theme.spacing(3), textAlign: 'center' },
});
