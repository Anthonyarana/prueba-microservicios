import { defineConfig } from 'vitest/config';

// `npm test` ejecuta las pruebas unitarias y las e2e (con PostgreSQL y Redis simulados).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
  },
});
