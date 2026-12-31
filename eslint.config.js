// Finds likely mistakes, and lines too long to read. Prettier decides how everything else looks.
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

const TYPESCRIPT = ['**/*.ts', '**/*.tsx'];
const unused = ['error', {ignoreRestSiblings: true}]; // {on, ...rest} is how something is left out

export default [
  {ignores: ['dist/', 'live/', 'tests/fixtures/']},
  js.configs.recommended,
  {
    plugins: {'@stylistic': stylistic},
    rules: {
      'no-unused-vars': unused,
      'no-empty': ['error', {allowEmptyCatch: true}],
      'one-var': ['error', 'never'],
      // Sentences for people stay whole, so they can be searched for.
      // Comments and code are wrapped.
      '@stylistic/max-len': [
        'error',
        {
          code: 100,
          ignoreStrings: true,
          ignoreTemplateLiterals: true,
          ignoreRegExpLiterals: true,
          ignoreUrls: true,
        },
      ],
    },
  },
  ...ts.configs.recommended.map(config => ({...config, files: TYPESCRIPT})),
  {files: TYPESCRIPT, rules: {'@typescript-eslint/no-unused-vars': unused}},
  {files: ['app/**'], ...hooks.configs.flat.recommended},
  {files: ['app/main.js'], languageOptions: {globals: globals.browser}},
  {files: ['app/sw.js'], languageOptions: {globals: globals.serviceworker}},
  {
    files: ['*.js', '*.mjs', 'tests/*.mjs', 'tests/**/*.js'],
    languageOptions: {globals: globals.node},
  },
  // These run the app in a browser, and hand it code to run there.
  {files: ['tests/integration/*.js'], languageOptions: {globals: globals.browser}},
  // Every line in here is a mix-up that TypeScript has to refuse, so it does nothing else.
  {
    files: ['tests/types/*.ts'],
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
];
