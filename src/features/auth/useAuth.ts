import { onAuthStateChanged, signOut } from 'firebase/auth';
import { useEffect } from 'react';
import { auth, db } from '../../lib/firebase';
import { useSessionStore } from '../../stores/sessionStore';
import { cargarPerfil } from './authService';

export function useAuth(): void {
  const setSesion = useSessionStore((s) => s.setSesion);
  const limpiar = useSessionStore((s) => s.limpiar);
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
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
