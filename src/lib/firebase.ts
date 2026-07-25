import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator, getReactNativePersistence, initializeAuth, type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';

// firebase@12 no expone getReactNativePersistence en los tipos públicos (existe en runtime)
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: unknown): import('firebase/auth').Persistence;
}

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FB_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FB_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FB_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FB_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FB_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FB_APP_ID,
};

export const app: FirebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);
export const auth: Auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});
export const db: Firestore = initializeFirestore(app, { experimentalForceLongPolling: true });
export const functions: Functions = getFunctions(app);

let emuladoresConectados = false;
export function conectarEmuladores(): void {
  if (emuladoresConectados) return;
  emuladoresConectados = true;
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

if (process.env.EXPO_PUBLIC_USAR_EMULADORES === 'true') conectarEmuladores();
