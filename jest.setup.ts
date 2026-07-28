import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

process.env.EXPO_PUBLIC_FB_API_KEY ??= 'demo-key';
process.env.EXPO_PUBLIC_FB_AUTH_DOMAIN ??= 'demo-hugocobro.firebaseapp.com';
process.env.EXPO_PUBLIC_FB_PROJECT_ID ??= 'demo-hugocobro';
process.env.EXPO_PUBLIC_FB_STORAGE_BUCKET ??= 'demo-hugocobro.appspot.com';
process.env.EXPO_PUBLIC_FB_SENDER_ID ??= '000000000000';
process.env.EXPO_PUBLIC_FB_APP_ID ??= '1:000000000000:web:demo';

// El polyfill "Winter" de Expo rompe fetch bajo Jest → restaurar los de undici
// (necesario para que Auth hable con el emulador) y XHR de jsdom (Firestore long-polling).
const { fetch, Headers, Request, Response, FormData } = require('undici');
Object.assign(globalThis, { fetch, Headers, Request, Response, FormData });
const { JSDOM } = require('jsdom');
const jsdom = new JSDOM('', { url: 'http://localhost' });
(globalThis as any).XMLHttpRequest = jsdom.window.XMLHttpRequest;

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
}));
