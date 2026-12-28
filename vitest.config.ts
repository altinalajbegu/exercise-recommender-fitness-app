import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Tests cover the pure-logic layer (recommender + coverage). Node env, no
// DOM. The `@` alias mirrors tsconfig so test imports match app imports.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
