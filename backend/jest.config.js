/** Jest runs native ESM via the --experimental-vm-modules flag (see test script). */
export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  verbose: true,
};
