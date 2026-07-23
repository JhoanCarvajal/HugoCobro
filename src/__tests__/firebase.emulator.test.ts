import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, conectarEmuladores, db } from '../lib/firebase';

beforeAll(() => conectarEmuladores());

it('auth emulador: crea usuario y hace login', async () => {
  const email = `smoke-${Date.now()}@test.com`;
  await createUserWithEmailAndPassword(auth, email, 'clave12345');
  const cred = await signInWithEmailAndPassword(auth, email, 'clave12345');
  expect(cred.user.email).toBe(email);
});

it('firestore emulador: escribe y lee un doc', async () => {
  // sin reglas desplegadas aún, el emulador permite todo en este test de humo
  const ref = doc(db, 'smoke/uno');
  await setDoc(ref, { ok: true });
  expect((await getDoc(ref)).data()).toEqual({ ok: true });
});
