import { Text, View } from 'react-native';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function Inicio() {
  const usuario = useSessionStore((s) => s.usuario);
  return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text>Hola {usuario?.nombre}</Text></View>;
}
