import { defineConfig } from 'vitest/config';

// Testes contra um PostgreSQL real (Testcontainers): exigem Docker.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    globalSetup: ['./test/integration/global-setup.ts'],
    // Os arquivos compartilham o banco: um de cada vez.
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
