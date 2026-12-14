import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  base: './',
  publicDir: 'public',
  resolve: {
    alias: [
      {
        find: /^three-avbd\/advanced$/,
        replacement: `${rootDir}vendor/three-avbd/src/lib/advanced.ts`,
      },
      {
        find: /^three-avbd$/,
        replacement: `${rootDir}vendor/three-avbd/src/lib/world.ts`,
      },
      {
        find: /^three\/webgpu$/,
        replacement: `${rootDir}src/small-magic/physics/three-webgpu-shim.js`,
      },
    ],
  },
  server: {
    port: 5173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
