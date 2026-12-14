// ESLint 10 only reads flat config; this is the flat form of `extends: '@react-native'`.

// TypeScript 7 (the native compiler, used for `tsc`) no longer ships the
// JavaScript API that typescript-eslint parses .ts files with. Inside the
// ESLint process, send every `require('typescript')` to the TypeScript 6
// copy installed as `typescript-for-eslint`. 
// Drop this once typescript-eslint supports TS 7.
const Module = require('module');
const ts6 = require.resolve('typescript-for-eslint');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request === 'typescript') {
    return ts6;
  }
  return resolve.call(this, request, parent, ...rest);
};

const { fixupConfigRules } = require('@eslint/compat');
// fixupConfigRules restores rule-context methods ESLint 10 removed
// (context.getSourceCode() etc.), which RN's bundled plugins still call.
const reactNative = fixupConfigRules(require('@react-native/eslint-config/flat'));

module.exports = [
  { ignores: ['node_modules/', 'ios/', 'android/', '.claude/', 'coverage/'] },
  ...reactNative,
  // @babel/eslint-parser (RN's parser for .js) has no ESLint 10 support yet;
  // our .js files are plain entry/config files, so ESLint's own parser does.
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    languageOptions: {
      parser: require('espree'),
      parserOptions: { ecmaVersion: 'latest', ecmaFeatures: { jsx: true } },
    },
  },
  { files: ['jest.setup.js'], languageOptions: { globals: { jest: 'readonly' } } },
];
