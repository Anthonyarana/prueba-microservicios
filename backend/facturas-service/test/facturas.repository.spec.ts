// Pruebas unitarias de las funciones auxiliares del repositorio (sin base de datos).
import { describe, expect, it } from 'vitest';
import { aDosDecimales, escaparPatronLike, mapearResumen } from '../src/facturas/facturas.repository.js';

describe('facturas.repository', () => {
  it('aDosDecimales convierte numeric (texto) y real a number con 2 decimales', () => {
    expect(aDosDecimales('440.00')).toBe(440);
    expect(aDosDecimales(32.38)).toBe(32.38);
    expect(aDosDecimales('1255.7199')).toBe(1255.72);
  });

  it('mapea una fila SQL a FacturaResumen con los nombres de data-model.md', () => {
    const fila = {
      order_id: 11077, order_date: '1998-05-06', customer_id: 'RATTC', company_name: 'Rattlesnake Canyon Grocery',
      ship_country: 'USA', freight: 8.53, total: '1255.72',
    };
    expect(mapearResumen(fila)).toEqual({
      orderId: 11077, fecha: '1998-05-06', clienteId: 'RATTC', cliente: 'Rattlesnake Canyon Grocery',
      pais: 'USA', flete: 8.53, total: 1255.72,
    });
  });

  it('escaparPatronLike escapa \\, % y _', () => {
    expect(escaparPatronLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
    expect(escaparPatronLike('hanari')).toBe('hanari');
  });
});
