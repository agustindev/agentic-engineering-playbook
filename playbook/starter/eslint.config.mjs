// ESLint de todo el monorepo (guidelines, sección 14.5): cada app y paquete corre `eslint .` y toma esta config.
// El formato lo maneja Prettier (`npm run format`), no ESLint.
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.wrangler/**', '**/.turbo/**', '**/node_modules/**', '**/migrations/**'] },
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  // Sin console.log: se usa el logger (apps/api/src/lib/logger.ts) o, en el front, Sentry.
  { rules: { 'no-console': 'error' } },
  {
    // Scripts de Node, configs y seeds: corren en la terminal y escriben ahí.
    files: [
      '**/scripts/**',
      '**/seeds/**',
      '**/*.config.{js,ts,mjs}',
      '**/*.mjs',
      'apps/api/src/lib/logger.ts',
      'packages/db/src/client.ts',
    ],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
  {
    // Los tests leen campos de respuestas sin tiparlas una por una.
    files: ['**/test/**', '**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', 'no-console': 'off' },
  },
)
