// Configuración de Vitest solo para las pruebas e2e (`npm run test:e2e`).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Usa las rutas definidas en tsconfig.json para resolver los import.
  resolve: { tsconfigPaths: true },
  test: {
    // describe, it y expect disponibles sin importarlos.
    globals: true,
    root: './',
    // Solo las pruebas de la API completa.
    include: ['test/**/*.e2e-spec.ts'],
  },
});
