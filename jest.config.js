const enEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: enEmulador
    ? ['/node_modules/', '/functions/']
    : ['/node_modules/', '/functions/', '\\.emulator\\.test\\.'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router|firebase|@firebase/.*))',
  ],
  transform: { '^.+\\.mjs$': 'babel-jest' },
};
