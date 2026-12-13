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
});
