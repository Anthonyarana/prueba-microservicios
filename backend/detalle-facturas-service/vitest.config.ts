// Configuración de Vitest (las pruebas del servicio).
import { defineConfig } from 'vitest/config';

// `npm test` ejecuta las pruebas unitarias y las e2e (con PostgreSQL y Redis simulados).
export default defineConfig({
  // Usa las rutas definidas en tsconfig.json para resolver los import.
  resolve: { tsconfigPaths: true },
  test: {
    // describe, it y expect disponibles sin importarlos.
    globals: true,
    root: './',
    // Archivos de prueba: *.spec.ts (unitarias) y *.e2e-spec.ts (API completa).
    include: ['test/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
  },
});
