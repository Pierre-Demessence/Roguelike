import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      // More specific aliases first so `@` doesn't shadow `@pierre/ecs`.
      { find: /^@pierre\/ecs$/, replacement: resolve(__dirname, 'packages/ecs/src/index.ts') },
      { find: /^@pierre\/ecs\/modules\/(.+)$/, replacement: resolve(__dirname, 'packages/ecs/src/modules/$1/index.ts') },
      { find: /^@pierre\/ecs\/(.*)$/, replacement: resolve(__dirname, 'packages/ecs/src/$1.ts') },
      { find: /^@\/(.*)$/, replacement: resolve(__dirname, 'src/$1') },
    ],
  },
  test: {
    include: ['src/**/*.test.ts', 'packages/ecs/src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      exclude: ['src/test/**', 'src/**/*.test.ts', 'packages/ecs/src/**/*.test.ts', 'src/main.tsx'],
      include: ['src/**/*.ts', 'packages/ecs/src/**/*.ts'],
      provider: 'v8',
    },
  },
});
