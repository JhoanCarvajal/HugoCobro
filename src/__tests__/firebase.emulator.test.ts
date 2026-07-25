import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, conectarEmuladores } from '../lib/firebase';

beforeAll(() => conectarEmuladores());

it('auth emulador: crea usuario y hace login', async () => {
  const email = `smoke-${Date.now()}@test.com`;
  await createUserWithEmailAndPassword(auth, email, 'clave12345');
  const cred = await signInWithEmailAndPassword(auth, email, 'clave12345');
  expect(cred.user.email).toBe(email);
});
