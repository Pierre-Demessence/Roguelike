import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      exclude: ['src/test/**', 'src/**/*.test.ts', 'src/main.tsx'],
      include: ['src/**/*.ts'],
      provider: 'v8',
    },
  },
});
