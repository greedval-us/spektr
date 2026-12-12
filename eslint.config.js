import ts from 'typescript-eslint';
import vue from 'eslint-plugin-vue';
import vueParser from 'vue-eslint-parser';

export default [
  { ignores: ['.cache/**', 'build/**', 'release/**'] },
  {
    files: ['src/**/*.{js,cjs,ts,vue}'],
    rules: {
      'no-debugger': 'error',
      'no-unreachable': 'error',
      'no-constant-binary-expression': 'error',
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'no-dupe-keys': 'error',
      'no-unsafe-finally': 'error',
      'no-async-promise-executor': 'error',
    },
  },
  {
    files: ['src/**/*.{js,cjs,ts}'],
    languageOptions: {
      parser: ts.parser,
      parserOptions: { project: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { '@typescript-eslint': ts.plugin },
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: { parser: ts.parser },
    plugins: { '@typescript-eslint': ts.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.vue'],
    languageOptions: { parser: vueParser, parserOptions: { parser: ts.parser } },
    plugins: { vue, '@typescript-eslint': ts.plugin },
    rules: {
      'vue/no-mutating-props': 'error',
      'vue/require-v-for-key': 'error',
      'vue/no-dupe-keys': 'error',
      'vue/no-side-effects-in-computed-properties': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/renderer/**/*.{ts,js,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/main/**', 'electron', 'node:*', '@grpc/*'] }] },
  },
  {
    files: ['src/renderer/**/stores/**/*.{js,ts}'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/main/**', '**/ui/**', '*.vue', '**/*.vue', 'electron', 'node:*', '@grpc/*'] }] },
  },
  {
    files: ['src/shared/**/*.{js,ts}'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/main/**', '**/renderer/**', 'electron', 'vue', 'pinia'] }] },
  },
];
