// Pruebas de la API completa (Nest + ValidationPipe) con PostgreSQL y Redis simulados, y un servidor HTTP
// de prueba que hace de detalle-facturas-service (test/servidor-detalle-falso.ts).
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CONFIGURACION, type Configuracion } from '../src/config/configuracion.js';
import { SQL_CABECERA, SQL_CONTAR, SQL_LISTAR } from '../src/facturas/facturas.repository.js';
import { PostgresService } from '../src/postgres/postgres.service.js';
import { RedisService } from '../src/redis/redis.service.js';
import { DETALLE_10248, ServidorDetalleFalso } from './servidor-detalle-falso.js';

// Configuración de prueba (contraseñas falsas "secreta" para comprobar que nunca salen en /salud).
const config: Configuracion = {
  puerto: 0,
  databaseUrl: 'postgresql://nw_lector:secreta@localhost:5433/northwind',
  redisUrl: 'redis://:secreta@localhost:6379',
  corsOrigin: 'http://localhost:5173',
  cacheTtlSegundos: 60,
  nombreEntorno: 'host',
  // Dirección de detalle-facturas-service: se cambia por la del servidor de prueba en beforeAll.
  detalleUrl: '',
  detalleTimeoutMs: 2000,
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

/** PostgreSQL simulado: responde según la consulta. 830 facturas; solo existe la cabecera de la 10248. */
const consultar = vi.fn(async (sql: string, p: unknown[] = []) => {
  if (sql === SQL_CONTAR) return [{ total: 830 }];
  if (sql === SQL_LISTAR) return (p[3] as number) >= 830 ? [] : [filaListado];
  if (sql === SQL_CABECERA) return p[0] === 10248 ? [cabecera10248] : [];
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
// Hace de detalle-facturas-service: cuenta las llamadas y responde según su "modo".
const detalle = new ServidorDetalleFalso();

beforeAll(async () => {
  await detalle.encender();
  config.detalleUrl = detalle.url;
});

afterAll(async () => {
  await detalle.apagar();
});

// Antes de cada prueba: se crea la aplicación real (AppModule) cambiando la configuración,
// PostgreSQL y Redis por las versiones simuladas, con el mismo prefijo y validación que main.ts.
beforeEach(async () => {
  consultar.mockClear();
  // El detalle empieza cada prueba encendido, respondiendo bien y sin llamadas registradas.
  if (!detalle.encendido) await detalle.encender();
  detalle.modo = 'ok';
  detalle.peticiones.length = 0;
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

describe('GET /api/facturas/:id: factura completa (003, US1)', () => {
  it('10248 → 200 con la cabecera y las líneas pedidas a detalle-facturas-service (1 llamada)', async () => {
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.body).toEqual({
      cabecera: { orderId: 10248, fecha: '1996-07-04', fechaRequerida: '1996-08-01', fechaEnvio: '1996-07-16',
        clienteId: 'VINET', cliente: 'Vins et alcools Chevalier', enviarA: 'Vins et alcools Chevalier',
        ciudad: 'Reims', pais: 'France', flete: 32.38 },
      origenCabecera: 'postgres',
      msCabecera: expect.any(Number),
      lineas: { disponible: true, lineas: DETALLE_10248.lineas, totalLineas: 440, origen: 'postgres', ms: 7 },
      llamada: { servicio: 'detalle-facturas-service', ruta: '/api/detalle-facturas/10248', estado: 200, ms: expect.any(Number) },
    });
    // Cada línea tiene exactamente los campos de LineaFacturaDto (la copia de este servicio y la del detalle coinciden).
    for (const linea of r.body.lineas.lineas) {
      expect(Object.keys(linea).sort()).toEqual(['cantidad', 'descuento', 'precioUnitario', 'productId', 'producto', 'subtotal']);
    }
    expect(detalle.peticiones).toEqual(['/api/detalle-facturas/10248']);
    expect(r.headers['x-origen-dato']).toBe('postgres');
    expect(r.headers['x-tiempo-ms']).toMatch(/^\d+$/);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('solo se guarda la cabecera (fact:cab:10248); la factura completa no se cachea', async () => {
    await api().get('/api/facturas/10248').expect(200);
    expect([...redis.datos.keys()]).toEqual(['fact:cab:10248']);
    expect(redis.set).toHaveBeenCalledWith('fact:cab:10248', expect.any(String), 60);
  });

  it('99999 → 404 "Factura no encontrada", sin guardar en caché y sin llamar al detalle', async () => {
    const r = await api().get('/api/facturas/99999').expect(404);
    expect(r.body.message).toBe('Factura no encontrada');
    expect(redis.set).not.toHaveBeenCalled();
    expect(detalle.peticiones).toEqual([]);
  });

  it.each(['abc', '0', '-1', '99999999999'])('/%s → 400 sin consultar la base ni llamar al detalle', async (id) => {
    const r = await api().get(`/api/facturas/${id}`).expect(400);
    expect(r.body.message).toBe('id debe ser un entero positivo');
    expect(consultar).not.toHaveBeenCalled();
    expect(detalle.peticiones).toEqual([]);
  });

  it('el listado no llama al detalle', async () => {
    await api().get('/api/facturas').expect(200);
    expect(detalle.peticiones).toEqual([]);
  });
});

describe('GET /api/facturas/:id: el detalle falla (003, US2)', () => {
  /** Pide la 10248 y comprueba que llega 200 con la cabecera aunque el detalle falle. */
  async function pedirConCabecera() {
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.body.cabecera.orderId).toBe(10248);
    expect(r.headers['x-origen-dato']).toBe('postgres');
    return r.body;
  }

  it('detalle apagado → 200 con la cabecera, líneas "inaccesible" y llamada sin código', async () => {
    await detalle.apagar();
    const cuerpo = await pedirConCabecera();
    expect(cuerpo.lineas).toEqual({
      disponible: false,
      motivo: 'inaccesible',
      mensaje: 'El servicio de detalle no responde (apagado o inaccesible)',
    });
    expect(cuerpo.llamada).toMatchObject({ ruta: '/api/detalle-facturas/10248', estado: null });
  });

  it('detalle colgado → 200 con "tiempo-agotado" al pasar el límite, sin esperar más', async () => {
    detalle.modo = 'lento';
    config.detalleTimeoutMs = 200;
    try {
      const inicio = performance.now();
      const cuerpo = await pedirConCabecera();
      expect(performance.now() - inicio).toBeLessThan(1000);
      expect(cuerpo.lineas).toEqual({
        disponible: false,
        motivo: 'tiempo-agotado',
        mensaje: 'El servicio de detalle tardó más de 200 ms',
      });
      expect(cuerpo.llamada.estado).toBeNull();
    } finally {
      config.detalleTimeoutMs = 2000;
    }
  });

  it('detalle con error 500 (por ejemplo, su PostgreSQL caído) → 200 con "error" y el código', async () => {
    detalle.modo = '500';
    const cuerpo = await pedirConCabecera();
    expect(cuerpo.lineas).toMatchObject({ disponible: false, motivo: 'error' });
    expect(cuerpo.llamada.estado).toBe(500);
  });

  it('detalle responde 404 → 200 con "sin-lineas"', async () => {
    detalle.modo = '404';
    const cuerpo = await pedirConCabecera();
    expect(cuerpo.lineas).toEqual({ disponible: false, motivo: 'sin-lineas', mensaje: 'La factura no tiene líneas' });
  });

  it('con el detalle apagado, el listado responde igual que siempre y no intenta llamarlo', async () => {
    await detalle.apagar();
    const r = await api().get('/api/facturas').expect(200);
    expect(r.body).toMatchObject({ total: 830, pagina: 1 });
    expect(r.body.datos[0]).toMatchObject({ orderId: 11077, total: 1255.72 });
  });

  it('la degradación no se cachea: cuando el detalle vuelve, la siguiente petición trae las líneas', async () => {
    await detalle.apagar();
    expect((await pedirConCabecera()).lineas.disponible).toBe(false);
    await detalle.encender();
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.headers['x-origen-dato']).toBe('redis');
    expect(r.body.lineas).toMatchObject({ disponible: true, totalLineas: 440 });
  });
});

describe('GET /api/facturas/:id: la comunicación se ve en las cabeceras (003, US3)', () => {
  it('detalle ok → X-Origen-Lineas con el origen de las líneas y X-Tiempo-Llamada-Ms numérico', async () => {
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.headers['x-origen-lineas']).toBe('postgres');
    expect(r.headers['x-tiempo-llamada-ms']).toMatch(/^\d+$/);
    expect(Number(r.headers['x-tiempo-llamada-ms'])).toBe(r.body.llamada.ms);
  });

  it('detalle apagado → X-Origen-Lineas: no-disponible', async () => {
    await detalle.apagar();
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.headers['x-origen-lineas']).toBe('no-disponible');
    expect(r.headers['x-tiempo-llamada-ms']).toMatch(/^\d+$/);
  });

  it('segunda petición → la cabecera sale de Redis (X-Origen-Dato y origenCabecera)', async () => {
    await api().get('/api/facturas/10248').expect(200);
    const r = await api().get('/api/facturas/10248').expect(200);
    expect(r.headers['x-origen-dato']).toBe('redis');
    expect(r.body.origenCabecera).toBe('redis');
  });

  it('el listado no lleva las cabeceras de la llamada interna', async () => {
    const r = await api().get('/api/facturas').expect(200);
    expect(r.headers['x-origen-lineas']).toBeUndefined();
    expect(r.headers['x-tiempo-llamada-ms']).toBeUndefined();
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
  it('200 (no 400) con el estado de Redis, PostgreSQL y detalle-facturas-service, sin credenciales', async () => {
    const r = await api().get('/api/facturas/salud').expect(200);
    expect(r.body).toEqual({
      servicio: 'facturas-service', entorno: 'host',
      redis: { ok: true, ms: expect.any(Number), host: 'localhost:6379' },
      postgres: { ok: true, ms: expect.any(Number), host: 'localhost:5433', facturas: 830 },
      detalle: { ok: true, ms: expect.any(Number), host: new URL(detalle.url).host },
    });
    // La comprobación fue a la salud del detalle (no a una factura).
    expect(detalle.peticiones).toEqual(['/api/detalle-facturas/salud']);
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

  it('con detalle-facturas-service apagado → detalle.ok false y ms null; lo demás sigue igual (003, US4)', async () => {
    await detalle.apagar();
    const r = await api().get('/api/facturas/salud').expect(200);
    expect(r.body.detalle).toEqual({ ok: false, ms: null, host: new URL(detalle.url).host });
    expect(r.body.servicio).toBe('facturas-service');
    expect(r.body.redis.ok).toBe(true);
    expect(r.body.postgres.ok).toBe(true);
  });
});
