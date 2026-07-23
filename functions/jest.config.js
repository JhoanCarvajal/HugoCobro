const enEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testPathIgnorePatterns: enEmulador ? ['/node_modules/', '/lib/'] : ['/node_modules/', '/lib/', '\\.emulator\\.test\\.'],
};
