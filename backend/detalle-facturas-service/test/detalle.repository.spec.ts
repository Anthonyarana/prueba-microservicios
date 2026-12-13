// Pruebas unitarias de las funciones auxiliares del repositorio del detalle (sin base de datos).
import { describe, expect, it } from 'vitest';
import { aDosDecimales, mapearLinea } from '../src/detalle/detalle.repository.js';

describe('detalle.repository', () => {
  it('aDosDecimales convierte numeric (texto) y real a number con 2 decimales', () => {
    expect(aDosDecimales('168.00')).toBe(168);
    expect(aDosDecimales(9.8)).toBe(9.8);
    expect(aDosDecimales('0.15000001')).toBe(0.15);
  });

  it('mapea una fila SQL a LineaFactura con nombres en español', () => {
    const fila = {
      product_id: 11, product_name: 'Queso Cabrales', unit_price: 14, quantity: 12, discount: 0, subtotal: '168.00',
    };
    expect(mapearLinea(fila)).toEqual({
      productId: 11, producto: 'Queso Cabrales', precioUnitario: 14, cantidad: 12, descuento: 0, subtotal: 168,
    });
  });
});
