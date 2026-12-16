// Servidor HTTP de prueba que hace de detalle-facturas-service (solo node:http, sin librerías).
// Escucha en un puerto libre de 127.0.0.1 y responde según el "modo" elegido en cada prueba. Así se prueban
// de verdad la conexión rechazada (servidor cerrado) y el tiempo límite (modo "lento"), que con un fetch
// simulado no se verían.
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Cómo responde GET /api/detalle-facturas/:id. */
export type ModoDetalle = 'ok' | '404' | '500' | 'invalido' | 'lento';

/** Respuesta real de detalle-facturas-service para la factura 10248 (3 líneas, total 440). */
export const DETALLE_10248 = {
  orderId: 10248,
  lineas: [
    { productId: 11, producto: 'Queso Cabrales', precioUnitario: 14, cantidad: 12, descuento: 0, subtotal: 168 },
    { productId: 42, producto: 'Singaporean Hokkien Fried Mee', precioUnitario: 9.8, cantidad: 10, descuento: 0, subtotal: 98 },
    { productId: 72, producto: 'Mozzarella di Giovanni', precioUnitario: 34.8, cantidad: 5, descuento: 0, subtotal: 174 },
  ],
  totalLineas: 440,
};

export class ServidorDetalleFalso {
  /** Modo de respuesta; se puede cambiar entre peticiones. */
  modo: ModoDetalle = 'ok';
  /** Rutas recibidas, en orden (para comprobar cuántas llamadas hubo y a qué ruta). */
  readonly peticiones: string[] = [];
  private servidor: Server | undefined;
  private puerto = 0;

  /** true mientras el servidor está escuchando. */
  get encendido(): boolean {
    return this.servidor !== undefined;
  }

  /** URL base, como DETALLE_FACTURAS_URL (sin /api). */
  get url(): string {
    return `http://127.0.0.1:${this.puerto}`;
  }

  /** Enciende el servidor. Si ya estuvo encendido, vuelve a usar el mismo puerto ("el detalle volvió"). */
  async encender(): Promise<void> {
    this.servidor = createServer((peticion, respuesta) => this.responder(peticion.url ?? '', respuesta));
    await new Promise<void>((listo) => this.servidor!.listen(this.puerto, '127.0.0.1', listo));
    this.puerto = (this.servidor.address() as AddressInfo).port;
  }

  /** Apaga el servidor: las conexiones nuevas se rechazan (ECONNREFUSED), como con el servicio detenido. */
  async apagar(): Promise<void> {
    const servidor = this.servidor;
    if (!servidor) return;
    this.servidor = undefined;
    // closeAllConnections corta también las conexiones keep-alive y las que el modo "lento" dejó colgadas;
    // sin esto, close() esperaría a que terminen y la prueba no acabaría nunca.
    servidor.closeAllConnections();
    await new Promise<void>((listo) => servidor.close(() => listo()));
  }

  private responder(ruta: string, respuesta: ServerResponse): void {
    this.peticiones.push(ruta);
    if (ruta === '/api/detalle-facturas/salud') return this.json(respuesta, 200, { servicio: 'detalle-facturas-service' });
    switch (this.modo) {
      case 'ok':
        return this.json(respuesta, 200, DETALLE_10248, { 'X-Origen-Dato': 'postgres', 'X-Tiempo-Ms': '7' });
      case '404':
        return this.json(respuesta, 404, { statusCode: 404, message: 'Detalle de factura no encontrado' });
      case '500':
        return this.json(respuesta, 500, { statusCode: 500, message: 'Internal server error' });
      case 'invalido':
        return this.json(respuesta, 200, { hola: 1 }, { 'X-Origen-Dato': 'postgres', 'X-Tiempo-Ms': '3' });
      case 'lento':
        // No responde nunca: simula un proceso colgado (kill -STOP en la VM 1).
        return;
    }
  }

  private json(respuesta: ServerResponse, estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}): void {
    respuesta.writeHead(estado, { 'Content-Type': 'application/json', ...cabeceras });
    respuesta.end(JSON.stringify(cuerpo));
  }
}
