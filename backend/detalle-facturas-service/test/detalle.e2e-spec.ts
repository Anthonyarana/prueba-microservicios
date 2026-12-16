// Pruebas de la API completa del detalle (Nest + ValidationPipe) con PostgreSQL y Redis simulados.
// También son la prueba de la historia 5 de 003 ("el detalle no depende de facturas"): el servicio arranca y
// responde sin facturas-service y sin ninguna variable que apunte a él.
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CONFIGURACION, type Configuracion } from '../src/config/configuracion.js';
import { SQL_LINEAS } from '../src/detalle/detalle.repository.js';
import { PostgresService } from '../src/postgres/postgres.service.js';
import { RedisService } from '../src/redis/redis.service.js';

// Configuración de prueba (contraseñas falsas "secreta" para comprobar que nunca salen en /salud).
const config: Configuracion = {
  puerto: 0,
  databaseUrl: 'postgresql://nw_lector:secreta@localhost:5433/northwind',
  redisUrl: 'redis://:secreta@localhost:6379',
  corsOrigin: 'http://localhost:5173',
  cacheTtlSegundos: 60,
  nombreEntorno: 'host',
};

// Líneas reales de la factura 10248 de Northwind, tal como las devolvería PostgreSQL.
const lineas10248 = [
  { product_id: 11, product_name: 'Queso Cabrales', unit_price: 14, quantity: 12, discount: 0, subtotal: '168.00' },
  { product_id: 42, product_name: 'Singaporean Hokkien Fried Mee', unit_price: 9.8, quantity: 10, discount: 0, subtotal: '98.00' },
  { product_id: 72, product_name: 'Mozzarella di Giovanni', unit_price: 34.8, quantity: 5, discount: 0, subtotal: '174.00' },
];

/** PostgreSQL simulado: solo la factura 10248 tiene líneas; 2155 líneas en total para /salud. */
const consultar = vi.fn(async (sql: string, p: unknown[] = []) => {
  if (sql === SQL_LINEAS) return p[0] === 10248 ? lineas10248 : [];
  if (sql.includes('AS lineas FROM order_details')) return [{ lineas: 2155 }];
  throw new Error('consulta no simulada');
});

/** Redis simulado en memoria; con `fallar = true` todas las operaciones fallan. */
class RedisEnMemoria {
  host = 'localhost:6379';
  caido = false;
  fallar = false;
  datos = new Map<string, string>();
  get = vi.fn(async (k: string) => { this.revisar(); return this.datos.get(k) ?? null; });
  set = vi.fn(async (k: string, v: string, _ttl: number) => { this.revisar(); this.datos.set(k, v); });
  ping = vi.fn(async () => { this.revisar(); return 'PONG'; });
  private revisar() { if (this.fallar) throw new Error('Redis caído'); }
}

let app: INestApplication;
let redis: RedisEnMemoria;

// Antes de cada prueba: la aplicación real (AppModule) con configuración, PostgreSQL y Redis simulados,
// y el mismo prefijo y validación que main.ts.
beforeEach(async () => {
  consultar.mockClear();
  redis = new RedisEnMemoria();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION).useValue(config)
    .overrideProvider(PostgresService).useValue({ consultar, host: 'localhost:5433' })
    .overrideProvider(RedisService).useValue(redis)
    .compile();
  app = modulo.createNestApplication({ logger: false });
  app.setGlobalPrefix('api/detalle-facturas');
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.init();
});

// Después de cada prueba se cierra la aplicación.
afterEach(async () => {
  await app.close();
});

// Atajo para hacer peticiones HTTP a la aplicación de prueba (supertest).
const api = () => request(app.getHttpServer());

describe('GET /api/detalle-facturas/:id', () => {
  it('10248 → 200 con 3 líneas, totalLineas 440 y las cabeceras de demostración', async () => {
    const r = await api().get('/api/detalle-facturas/10248').expect(200);
    expect(r.body.orderId).toBe(10248);
    expect(r.body.lineas).toHaveLength(3);
    expect(r.body.lineas[1]).toEqual({ productId: 42, producto: 'Singaporean Hokkien Fried Mee',
      precioUnitario: 9.8, cantidad: 10, descuento: 0, subtotal: 98 });
    expect(r.body.totalLineas).toBe(440);
    expect(r.headers['x-origen-dato']).toBe('postgres');
    expect(r.headers['x-tiempo-ms']).toMatch(/^\d+$/);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('se guarda con la clave detfact:item:10248 y la segunda vez sale de Redis', async () => {
    const a = await api().get('/api/detalle-facturas/10248').expect(200);
    const b = await api().get('/api/detalle-facturas/10248').expect(200);
    expect(redis.set).toHaveBeenCalledWith('detfact:item:10248', expect.any(String), 60);
    expect(a.headers['x-origen-dato']).toBe('postgres');
    expect(b.headers['x-origen-dato']).toBe('redis');
    expect(b.body).toEqual(a.body);
  });

  it('99999 → 404 y no se guarda en caché', async () => {
    const r = await api().get('/api/detalle-facturas/99999').expect(404);
    expect(r.body.message).toBe('Detalle de factura no encontrado');
    expect(redis.set).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', '99999999999'])('/%s → 400 sin consultar la base', async (id) => {
    await api().get(`/api/detalle-facturas/${id}`).expect(400);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('con Redis caído responde 200 desde postgres', async () => {
    redis.fallar = true;
    const r = await api().get('/api/detalle-facturas/10248').expect(200);
    expect(r.headers['x-origen-dato']).toBe('postgres');
  });
});

describe('GET /api/detalle-facturas/salud', () => {
  it('200 (no 400) con el estado de Redis y PostgreSQL, sin credenciales', async () => {
    const r = await api().get('/api/detalle-facturas/salud').expect(200);
    expect(r.body).toEqual({
      servicio: 'detalle-facturas-service', entorno: 'host',
      redis: { ok: true, ms: expect.any(Number), host: 'localhost:6379' },
      postgres: { ok: true, ms: expect.any(Number), host: 'localhost:5433', lineas: 2155 },
    });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(r.body)).not.toMatch(/@|secreta/);
  });

  it('con Redis caído → redis.ok false', async () => {
    redis.fallar = true;
    const r = await api().get('/api/detalle-facturas/salud').expect(200);
    expect(r.body.redis).toEqual({ ok: false, ms: null, host: 'localhost:6379' });
  });
});
