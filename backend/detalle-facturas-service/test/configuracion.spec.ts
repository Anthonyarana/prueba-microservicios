// Pruebas unitarias de la lectura y validación de variables de entorno.
import { describe, expect, it } from 'vitest';
import { cargarConfiguracion, hostDeUrl } from '../src/config/configuracion.js';

// Juego de variables válido (con contraseñas de mentira); cada prueba quita o cambia una.
const completo = {
  PORT: '3001', DATABASE_URL: 'postgresql://u:p@localhost:5433/northwind', REDIS_URL: 'redis://:p@localhost:6379',
  CORS_ORIGIN: 'http://localhost:5173', CACHE_TTL_SEGUNDOS: '60', NOMBRE_ENTORNO: 'host',
};

describe('configuracion', () => {
  it('si falta una variable, dice cuál', () => {
    const { REDIS_URL: _, ...sinRedis } = completo;
    expect(() => cargarConfiguracion(sinRedis)).toThrow('Falta la variable de entorno REDIS_URL');
  });

  it('CACHE_TTL_SEGUNDOS debe ser entero positivo', () => {
    expect(() => cargarConfiguracion({ ...completo, CACHE_TTL_SEGUNDOS: '0' })).toThrow(/CACHE_TTL_SEGUNDOS/);
  });

  it('hostDeUrl quita usuario y contraseña', () => {
    expect(hostDeUrl(completo.DATABASE_URL, 5432)).toBe('localhost:5433');
    expect(hostDeUrl(completo.REDIS_URL, 6379)).toBe('localhost:6379');
    expect(hostDeUrl('redis://192.168.56.11', 6379)).toBe('192.168.56.11:6379');
  });

  it('arranca solo con sus 6 variables, sin ninguna que apunte a facturas-service (003, US5)', () => {
    // Puerto propio del detalle (3002); el 3001 es el de facturas-service.
    const c = cargarConfiguracion({ ...completo, PORT: '3002' });
    expect(Object.keys(completo).sort()).toEqual(
      ['CACHE_TTL_SEGUNDOS', 'CORS_ORIGIN', 'DATABASE_URL', 'NOMBRE_ENTORNO', 'PORT', 'REDIS_URL'],
    );
    // Ningún valor de la configuración habla de facturas-service ni de su puerto.
    expect(JSON.stringify(c)).not.toMatch(/FACTURAS|facturas-service|3001/i);
  });
});
