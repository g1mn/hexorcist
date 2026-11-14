import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/engine/test/**/*.test.js'],
    setupFiles: ['./test-setup/no-network.js'],
  },
});
