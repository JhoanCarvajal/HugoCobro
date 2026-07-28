import { onAuthStateChanged, signOut } from 'firebase/auth';
import { useEffect, useRef } from 'react';
import { auth, db } from '../../lib/firebase';
import { useRutaStore } from '../../stores/rutaStore';
import { useSessionStore } from '../../stores/sessionStore';
import { cargarPerfil } from './authService';

export function useAuth(): void {
  const setSesion = useSessionStore((s) => s.setSesion);
  const limpiar = useSessionStore((s) => s.limpiar);
  // undefined = todavía no se recibió ningún evento de auth en este montaje (evita resetear en el primer render)
  const uidAnterior = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      // logout (user null) o cambio real de uid en dispositivo compartido: resetea la ruta seleccionada.
      // el mismo usuario re-hidratado (mismo uid) NO dispara el reset.
      const cambioDeUsuario = uidAnterior.current !== undefined && uidAnterior.current !== (user?.uid ?? null);
      if (cambioDeUsuario) useRutaStore.getState().seleccionar(null);
      uidAnterior.current = user?.uid ?? null;

      if (!user) { limpiar(); return; }
      try {
        const perfil = await cargarPerfil(db, user.uid);
        if (!perfil.usuario.activo) { await signOut(auth); limpiar(); return; }
        setSesion(perfil);
      } catch {
        await signOut(auth);
        limpiar();
      }
    });
  }, [setSesion, limpiar]);
}
