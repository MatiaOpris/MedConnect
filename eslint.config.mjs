// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/target/**',
      '**/*.d.ts',
      // Rapoarte generate de Playwright
      'playwright-report/**',
      'test-results/**',
      'blob-report/**',
      // Fișiere JS generate de compilator, urmărite din greșeală în git
      'apps/api/prisma/seed.js',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Codul existent folosește `any` în câteva locuri (filtre, exceptii); semnalăm, dar nu blocăm CI-ul.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },

  // Backend, aplicații desktop, pachete și scripturi rulează în Node
  {
    files: [
      'apps/api/**/*.ts',
      'apps/desktop-electron/**/*.ts',
      'packages/**/*.ts',
      'scripts/**/*.{js,mjs}',
      '*.config.{js,mjs,ts}',
    ],
    languageOptions: { globals: { ...globals.node } },
  },

  // Frontend: browser + regulile hook-urilor React
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    files: ['apps/web/*.{js,ts}', 'apps/web/*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Teste: Jest (api) și Vitest (web) expun funcții globale
  {
    files: ['**/*.{spec,test}.{ts,tsx}'],
    languageOptions: { globals: { ...globals.jest } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
