// ESLint for the whole monorepo (guidelines, section 14.5): each app and package runs `eslint .` and picks up this config.
// Formatting is handled by Prettier (`npm run format`), not ESLint.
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
  // No console.log: use the logger (apps/api/src/lib/logger.ts) or, in the frontend, Sentry.
  { rules: { 'no-console': 'error' } },
  {
    // Node scripts, configs and seeds: they run in the terminal and write to it.
    files: ['**/scripts/**', '**/seeds/**', '**/*.config.{js,ts,mjs}', '**/*.mjs', 'apps/api/src/lib/logger.ts', 'database/src/client.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
  {
    // Tests read response fields without typing each response.
    files: ['**/test/**', '**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', 'no-console': 'off' },
  },
)
