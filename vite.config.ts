import { resolve } from 'node:path';
import process from 'node:process';

import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_URL || '/',
  plugins: [preact()],
  resolve: {
    alias: [
      // More specific aliases first so `@` doesn't shadow `@pierre/ecs`.
      { find: /^@pierre\/ecs$/, replacement: resolve(__dirname, 'packages/ecs/src/index.ts') },
      { find: /^@pierre\/ecs\/modules\/(.+)$/, replacement: resolve(__dirname, 'packages/ecs/src/modules/$1/index.ts') },
      { find: /^@pierre\/ecs\/(.*)$/, replacement: resolve(__dirname, 'packages/ecs/src/$1.ts') },
      { find: /^@\/(.*)$/, replacement: resolve(__dirname, 'src/$1') },
    ],
  },
});
