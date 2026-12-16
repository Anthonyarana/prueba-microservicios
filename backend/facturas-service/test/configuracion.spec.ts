// Pruebas unitarias de la lectura y validación de variables de entorno.
import { describe, expect, it } from 'vitest';
import { cargarConfiguracion, hostDeUrl } from '../src/config/configuracion.js';

// Juego de variables válido (con contraseñas de mentira); cada prueba quita o cambia una.
const completo = {
  PORT: '3001', DATABASE_URL: 'postgresql://u:p@localhost:5433/northwind', REDIS_URL: 'redis://:p@localhost:6379',
  CORS_ORIGIN: 'http://localhost:5173', CACHE_TTL_SEGUNDOS: '60', NOMBRE_ENTORNO: 'host',
  DETALLE_FACTURAS_URL: 'http://localhost:3002',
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

  describe('dirección de detalle-facturas-service (principio X)', () => {
    it('si falta DETALLE_FACTURAS_URL, no arranca y dice cuál', () => {
      const { DETALLE_FACTURAS_URL: _, ...sinDetalle } = completo;
      expect(() => cargarConfiguracion(sinDetalle)).toThrow('Falta la variable de entorno DETALLE_FACTURAS_URL');
    });

    it('debe ser una URL http:// o https://', () => {
      for (const mala of ['ftp://localhost:3002', 'localhost:3002', 'no es una url']) {
        expect(() => cargarConfiguracion({ ...completo, DETALLE_FACTURAS_URL: mala })).toThrow(
          'La variable de entorno DETALLE_FACTURAS_URL debe ser una URL http:// o https://',
        );
      }
    });

    it('se le quita la barra final', () => {
      const c = cargarConfiguracion({ ...completo, DETALLE_FACTURAS_URL: ' http://127.0.0.1:3002/ ' });
      expect(c.detalleUrl).toBe('http://127.0.0.1:3002');
    });

    it('sin DETALLE_TIMEOUT_MS el límite es 2000 ms', () => {
      expect(cargarConfiguracion(completo).detalleTimeoutMs).toBe(2000);
      expect(cargarConfiguracion({ ...completo, DETALLE_TIMEOUT_MS: '' }).detalleTimeoutMs).toBe(2000);
    });

    it('DETALLE_TIMEOUT_MS se respeta y debe ser entero positivo', () => {
      expect(cargarConfiguracion({ ...completo, DETALLE_TIMEOUT_MS: '500' }).detalleTimeoutMs).toBe(500);
      for (const malo of ['abc', '0', '-1', '1.5']) {
        expect(() => cargarConfiguracion({ ...completo, DETALLE_TIMEOUT_MS: malo })).toThrow(/DETALLE_TIMEOUT_MS/);
      }
    });
  });
});
