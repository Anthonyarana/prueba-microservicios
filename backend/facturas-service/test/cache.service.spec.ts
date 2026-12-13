// Pruebas unitarias del patrón cache-aside (CacheService) con un Redis simulado.
import { describe, expect, it, vi } from 'vitest';
import { CacheService } from '../src/cache/cache.service.js';
import type { RedisService } from '../src/redis/redis.service.js';

/** Redis falso: por defecto get devuelve null (no hay dato) y set funciona; se puede cambiar cualquiera. */
function redisSimulado(sobrescribir: Partial<Record<'get' | 'set', unknown>> = {}) {
  return {
    caido: false,
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    ...sobrescribir,
  } as unknown as RedisService & { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };
}

describe('CacheService.obtenerOCargar', () => {
  it('hit: devuelve el dato de Redis con origen redis y no llama al cargador', async () => {
    const redis = redisSimulado({ get: vi.fn().mockResolvedValue(JSON.stringify({ a: 1 })) });
    const cargador = vi.fn();
    const r = await new CacheService(redis).obtenerOCargar('fact:x', 60, cargador);
    expect(r).toEqual({ datos: { a: 1 }, origen: 'redis' });
    expect(cargador).not.toHaveBeenCalled();
  });

  it('miss: usa el cargador, guarda con TTL y devuelve origen postgres', async () => {
    const redis = redisSimulado();
    const r = await new CacheService(redis).obtenerOCargar('fact:x', 60, async () => ({ a: 2 }));
    expect(r).toEqual({ datos: { a: 2 }, origen: 'postgres' });
    expect(redis.set).toHaveBeenCalledWith('fact:x', JSON.stringify({ a: 2 }), 60);
  });

  it('si get falla, responde desde postgres sin error', async () => {
    const redis = redisSimulado({ get: vi.fn().mockRejectedValue(new Error('caído')) });
    const r = await new CacheService(redis).obtenerOCargar('fact:x', 60, async () => 7);
    expect(r).toEqual({ datos: 7, origen: 'postgres' });
  });

  it('si set falla, igual responde desde postgres', async () => {
    const redis = redisSimulado({ set: vi.fn().mockRejectedValue(new Error('caído')) });
    const r = await new CacheService(redis).obtenerOCargar('fact:x', 60, async () => 7);
    expect(r).toEqual({ datos: 7, origen: 'postgres' });
  });

  it('un resultado vacío no se guarda', async () => {
    const redis = redisSimulado();
    await new CacheService(redis).obtenerOCargar('fact:x', 60, async () => null);
    await new CacheService(redis).obtenerOCargar('fact:y', 60, async () => [] as number[], (d) => d.length === 0);
    expect(redis.set).not.toHaveBeenCalled();
  });
});
