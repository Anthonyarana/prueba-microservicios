// Pruebas del cliente de detalle-facturas-service contra un servidor HTTP real de prueba (node:http):
// respuesta correcta, 404, 500, cuerpo inválido, servidor colgado y servidor apagado. En ningún caso lanza.
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Configuracion } from '../src/config/configuracion.js';
import { DetalleClienteService } from '../src/detalle-cliente/detalle-cliente.service.js';
import { DETALLE_10248, ServidorDetalleFalso } from './servidor-detalle-falso.js';

let servidor: ServidorDetalleFalso;
// Espías sobre el log: se silencian y se comprueba lo que escribe cada llamada.
let log: MockInstance;
let warn: MockInstance;

/** Crea el cliente apuntando al servidor de prueba, con el límite indicado (2000 ms como en producción). */
function cliente(detalleTimeoutMs = 2000): DetalleClienteService {
  const config = { detalleUrl: servidor.url, detalleTimeoutMs } as Configuracion;
  return new DetalleClienteService(config);
}

beforeEach(async () => {
  // Se silencia el log en la salida de las pruebas; lo que escribe se comprueba abajo.
  log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  servidor = new ServidorDetalleFalso();
  await servidor.encender();
});

afterEach(async () => {
  await servidor.apagar();
  vi.restoreAllMocks();
});

describe('DetalleClienteService.obtenerLineas', () => {
  it('ok → disponible con las 3 líneas, total 440, origen y ms del detalle, estado 200', async () => {
    const r = await cliente().obtenerLineas(10248);
    expect(r).toMatchObject({
      disponible: true,
      lineas: DETALLE_10248.lineas,
      totalLineas: 440,
      origen: 'postgres',
      ms: 7,
      ruta: '/api/detalle-facturas/10248',
      estado: 200,
    });
    expect(r.msLlamada).toBeGreaterThanOrEqual(0);
    // Una sola llamada, a la ruta pública del detalle.
    expect(servidor.peticiones).toEqual(['/api/detalle-facturas/10248']);
  });

  it('404 → sin-lineas', async () => {
    servidor.modo = '404';
    const r = await cliente().obtenerLineas(10248);
    expect(r).toMatchObject({ disponible: false, motivo: 'sin-lineas', estado: 404, mensaje: 'La factura no tiene líneas' });
  });

  it('500 → error con el código recibido', async () => {
    servidor.modo = '500';
    const r = await cliente().obtenerLineas(10248);
    expect(r).toMatchObject({
      disponible: false,
      motivo: 'error',
      estado: 500,
      mensaje: 'El servicio de detalle respondió con un error',
    });
  });

  it('200 con un cuerpo que no es un detalle → error', async () => {
    servidor.modo = 'invalido';
    const r = await cliente().obtenerLineas(10248);
    expect(r).toMatchObject({ disponible: false, motivo: 'error', estado: 200 });
  });

  it('servidor colgado → tiempo-agotado al pasar el límite, sin esperar más', async () => {
    servidor.modo = 'lento';
    const inicio = performance.now();
    const r = await cliente(200).obtenerLineas(10248);
    const ms = performance.now() - inicio;
    expect(r).toMatchObject({
      disponible: false,
      motivo: 'tiempo-agotado',
      estado: null,
      mensaje: 'El servicio de detalle tardó más de 200 ms',
    });
    expect(ms).toBeGreaterThanOrEqual(190);
    expect(ms).toBeLessThan(1000);
  });

  it('servidor apagado → inaccesible, sin código', async () => {
    await servidor.apagar();
    const r = await cliente().obtenerLineas(10248);
    expect(r).toMatchObject({
      disponible: false,
      motivo: 'inaccesible',
      estado: null,
      mensaje: 'El servicio de detalle no responde (apagado o inaccesible)',
    });
  });

  it('el detalle vuelve después de estar apagado → la siguiente llamada trae las líneas', async () => {
    await servidor.apagar();
    expect((await cliente().obtenerLineas(10248)).disponible).toBe(false);
    await servidor.encender();
    expect((await cliente().obtenerLineas(10248)).disponible).toBe(true);
  });

  it('nunca lanza, sea cual sea el caso', async () => {
    for (const modo of ['ok', '404', '500', 'invalido'] as const) {
      servidor.modo = modo;
      await expect(cliente().obtenerLineas(10248)).resolves.toBeDefined();
    }
  });
});

describe('log de cada llamada interna (FR-010, principio VI y VIII)', () => {
  /** Todo lo que se escribió en el log, en una lista de textos. */
  const escrito = () => [...log.mock.calls, ...warn.mock.calls].map((args) => String(args[0]));

  it('ok → una línea de nivel "log" con la ruta, el código y los ms', async () => {
    await cliente().obtenerLineas(10248);
    expect(warn).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toMatch(/^GET \/api\/detalle-facturas\/10248 → 200 en \d+ ms$/);
  });

  it.each([
    ['404', /^GET \/api\/detalle-facturas\/10248 → 404 en \d+ ms$/],
    ['500', /^GET \/api\/detalle-facturas\/10248 → 500 en \d+ ms$/],
    ['invalido', /^GET \/api\/detalle-facturas\/10248 → respuesta no válida en \d+ ms$/],
  ] as const)('modo %s → una línea de nivel "warn"', async (modo, patron) => {
    servidor.modo = modo;
    await cliente().obtenerLineas(10248);
    expect(log).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(patron);
  });

  it('colgado → "tiempo agotado (límite ms)"', async () => {
    servidor.modo = 'lento';
    await cliente(200).obtenerLineas(10248);
    expect(escrito()).toEqual(['GET /api/detalle-facturas/10248 → tiempo agotado (200 ms)']);
  });

  it('apagado → "inaccesible en N ms"', async () => {
    await servidor.apagar();
    await cliente().obtenerLineas(10248);
    expect(escrito()).toHaveLength(1);
    expect(escrito()[0]).toMatch(/^GET \/api\/detalle-facturas\/10248 → inaccesible en \d+ ms$/);
  });

  it('nunca escribe el host, el cuerpo ni datos de clientes o productos', async () => {
    for (const modo of ['ok', '404', '500', 'invalido'] as const) {
      servidor.modo = modo;
      await cliente().obtenerLineas(10248);
    }
    const host = new URL(servidor.url).host;
    for (const linea of escrito()) {
      expect(linea).not.toContain(host);
      expect(linea).not.toContain('127.0.0.1');
      expect(linea).not.toMatch(/VINET|Queso|Mozzarella|lineas|totalLineas/);
    }
  });
});
