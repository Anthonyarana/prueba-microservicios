// Pruebas de la API completa (Nest + ValidationPipe) con PostgreSQL y Redis simulados.
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CONFIGURACION, type Configuracion } from '../src/config/configuracion.js';
import { SQL_CABECERA, SQL_CONTAR, SQL_LINEAS, SQL_LISTAR } from '../src/facturas/facturas.repository.js';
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

// Filas de ejemplo con datos reales de Northwind, tal como las devolvería PostgreSQL.
const filaListado = {
  order_id: 11077, order_date: '1998-05-06', customer_id: 'RATTC', company_name: 'Rattlesnake Canyon Grocery',
  ship_country: 'USA', freight: 8.53, total: '1255.72',
};
const cabecera10248 = {
  order_id: 10248, order_date: '1996-07-04', required_date: '1996-08-01', shipped_date: '1996-07-16',
  customer_id: 'VINET', company_name: 'Vins et alcools Chevalier', ship_name: 'Vins et alcools Chevalier',
  ship_city: 'Reims', ship_country: 'France', freight: 32.38,
};
const lineas10248 = [
  { product_id: 11, product_name: 'Queso Cabrales', unit_price: 14, quantity: 12, discount: 0, subtotal: '168.00' },
  { product_id: 42, product_name: 'Singaporean Hokkien Fried Mee', unit_price: 9.8, quantity: 10, discount: 0, subtotal: '98.00' },
  { product_id: 72, product_name: 'Mozzarella di Giovanni', unit_price: 34.8, quantity: 5, discount: 0, subtotal: '174.00' },
];

/** PostgreSQL simulado: responde según la consulta. 830 facturas; solo existe la 10248 en detalle. */
const consultar = vi.fn(async (sql: string, p: unknown[] = []) => {
  if (sql === SQL_CONTAR) return [{ total: 830 }];
  if (sql === SQL_LISTAR) return (p[3] as number) >= 830 ? [] : [filaListado];
  if (sql === SQL_CABECERA) return p[0] === 10248 ? [cabecera10248] : [];
  if (sql === SQL_LINEAS) return p[0] === 10248 ? lineas10248 : [];
  if (sql.includes('AS facturas FROM orders')) return [{ facturas: 830 }];
  throw new Error('consulta no simulada');
});

/** Redis simulado en memoria; con `caido = true` todas las operaciones fallan. */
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

// Antes de cada prueba: se crea la aplicación real (AppModule) cambiando la configuración,
// PostgreSQL y Redis por las versiones simuladas, con el mismo prefijo y validación que main.ts.
beforeEach(async () => {
  consultar.mockClear();
  redis = new RedisEnMemoria();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION).useValue(config)
    .overrideProvider(PostgresService).useValue({ consultar, host: 'localhost:5433' })
    .overrideProvider(RedisService).useValue(redis)
    .compile();
  app = modulo.createNestApplication({ logger: false });
  app.setGlobalPrefix('api/facturas');
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.init();
});

// Después de cada prueba se cierra la aplicación.
afterEach(async () => {
  await app.close();
});

// Atajo para hacer peticiones HTTP a la aplicación de prueba (supertest).
const api = () => request(app.getHttpServer());

describe('GET /api/facturas (US1)', () => {
  it('200 con datos, total, pagina y tamano por defecto, y las cabeceras de demostración', async () => {
    const r = await api().get('/api/facturas').expect(200);
    expect(r.body).toEqual({
      datos: [{ orderId: 11077, fecha: '1998-05-06', clienteId: 'RATTC', cliente: 'Rattlesnake Canyon Grocery',
        pais: 'USA', flete: 8.53, total: 1255.72 }],
      total: 830, pagina: 1, tamano: 20,
    });
    expect(r.headers['x-origen-dato']).toBe('postgres');
    expect(r.headers['x-tiempo-ms']).toMatch(/^\d+$/);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it.each(['pagina=0', 'tamano=0', 'tamano=101', 'pagina=abc', 'otro=1'])('%s → 400 sin consultar la base', async (q) => {
    await api().get(`/api/facturas?${q}`).expect(400);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('una página fuera de rango → 200 con datos vacíos y el total real, sin guardar en caché', async () => {
    const r = await api().get('/api/facturas?pagina=999').expect(200);
    expect(r.body).toMatchObject({ datos: [], total: 830, pagina: 999 });
    expect(redis.set).not.toHaveBeenCalled();
  });
});

describe('GET /api/facturas/:id (US2)', () => {
  it('10248 → 200 con 3 líneas y totalLineas 440', async () => {
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.body.factura).toMatchObject({ orderId: 10248, fechaEnvio: '1996-07-16', flete: 32.38, ciudad: 'Reims' });
    expect(r.body.lineas).toHaveLength(3);
    expect(r.body.lineas[1]).toEqual({ productId: 42, producto: 'Singaporean Hokkien Fried Mee',
      precioUnitario: 9.8, cantidad: 10, descuento: 0, subtotal: 98 });
    expect(r.body.totalLineas).toBe(440);
    expect(r.headers['x-origen-dato']).toBe('postgres');
    expect(r.headers['x-tiempo-ms']).toMatch(/^\d+$/);
  });

  it('99999 → 404 "Factura no encontrada" y no se guarda en caché', async () => {
    const r = await api().get('/api/facturas/99999').expect(404);
    expect(r.body.message).toBe('Factura no encontrada');
    expect(redis.set).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', '99999999999'])('/%s → 400', async (id) => {
    await api().get(`/api/facturas/${id}`).expect(400);
  });
});

describe('búsqueda (US3)', () => {
  it('buscar de 101 caracteres → 400', async () => {
    await api().get(`/api/facturas?buscar=${'a'.repeat(101)}`).expect(400);
  });

  it("buscar=' ANA ' se recorta, usa la clave fact:lista:p1:t20:qana y el patrón ILIKE escapado", async () => {
    await api().get('/api/facturas?buscar=%20ANA%20').expect(200);
    expect(redis.set).toHaveBeenCalledWith('fact:lista:p1:t20:qana', expect.any(String), 60);
    expect(consultar).toHaveBeenCalledWith(SQL_LISTAR, ['%ana%', 'ana', 20, 0]);
  });

  it('los comodines del usuario se escapan', async () => {
    await api().get('/api/facturas?buscar=50%25_x').expect(200);
    expect(consultar).toHaveBeenCalledWith(SQL_CONTAR, ['%50\\%\\_x%', '50%_x']);
  });
});

describe('caché y caída de Redis (US4)', () => {
  it('primera llamada desde postgres, segunda desde redis', async () => {
    const a = await api().get('/api/facturas').expect(200);
    const b = await api().get('/api/facturas').expect(200);
    expect(a.headers['x-origen-dato']).toBe('postgres');
    expect(b.headers['x-origen-dato']).toBe('redis');
    expect(b.body).toEqual(a.body);
  });

  it('con Redis caído, listado y detalle responden 200 desde postgres', async () => {
    redis.fallar = true;
    const a = await api().get('/api/facturas').expect(200);
    const b = await api().get('/api/facturas/10248').expect(200);
    expect(a.headers['x-origen-dato']).toBe('postgres');
    expect(b.headers['x-origen-dato']).toBe('postgres');
  });
});

describe('GET /api/facturas/salud (US5)', () => {
  it('200 (no 400) con el estado de Redis y PostgreSQL, sin credenciales', async () => {
    const r = await api().get('/api/facturas/salud').expect(200);
    expect(r.body).toEqual({
      servicio: 'facturas-service', entorno: 'host',
      redis: { ok: true, ms: expect.any(Number), host: 'localhost:6379' },
      postgres: { ok: true, ms: expect.any(Number), host: 'localhost:5433', facturas: 830 },
    });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-origen-dato']).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toMatch(/@|secreta/);
  });

  it('con Redis caído → redis.ok false y ms null', async () => {
    redis.fallar = true;
    const r = await api().get('/api/facturas/salud').expect(200);
    expect(r.body.redis).toEqual({ ok: false, ms: null, host: 'localhost:6379' });
    expect(r.body.postgres.ok).toBe(true);
  });
});
