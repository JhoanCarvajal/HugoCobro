import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CargandoPantalla } from '../src/components/ui/CargandoPantalla';
import { ToastHost } from '../src/components/ui/ToastHost';
import { useAuth } from '../src/features/auth/useAuth';
import { useSessionStore } from '../src/stores/sessionStore';

export default function RootLayout() {
  useAuth();
  const usuario = useSessionStore((s) => s.usuario);
  const suspendido = useSessionStore((s) => s.suspendido);
  const cargando = useSessionStore((s) => s.cargando);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (cargando) return;
    const enAuth = segments[0] === '(auth)';
    if (!usuario && !enAuth) router.replace('/(auth)/login');
    else if (usuario && suspendido && segments[0] !== 'suspendido') router.replace('/suspendido');
    else if (usuario && !suspendido && (enAuth || segments[0] === 'suspendido')) router.replace('/(tabs)');
  }, [usuario, suspendido, cargando, segments, router]);

  return (
    <SafeAreaProvider>
      {cargando ? <CargandoPantalla /> : <Slot />}
      <ToastHost />
    </SafeAreaProvider>
  );
}
