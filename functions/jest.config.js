const enEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
// triggers.emulator.test.ts necesita el emulador de "functions" corriendo (dispara
// los triggers reales de Firestore); solo `npm run test:triggers` lo levanta.
// `test:functions:emulator` (firestore+auth, sin functions) debe excluirlo o los
// tests quedan esperando un trigger que nunca se dispara y hacen timeout.
const excluirTriggers = !!process.env.SKIP_TRIGGER_TESTS;
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testPathIgnorePatterns: [
    '/node_modules/',
    '/lib/',
    ...(enEmulador ? [] : ['\\.emulator\\.test\\.']),
    ...(excluirTriggers ? ['triggers\\.emulator\\.test\\.'] : []),
  ],
};
