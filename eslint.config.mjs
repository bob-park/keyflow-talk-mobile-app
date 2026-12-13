// eslint.config.mjs
import eslintConfig from '@bob-park/eslint-config-bobpark';

import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  {
    extends: [eslintConfig],
  },
  {
    // node:test registers `test(...)` calls whose promises are not awaited.
    files: ['src/**/*.test.ts'],
    rules: { 'no-void': 'off' },
  },
  globalIgnores(['**/*.cjs', '**/*.mjs', '**/*.config.js', '**/*.config.ts']),
]);
