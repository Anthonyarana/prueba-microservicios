// Datos de prueba: 5 facturas reales de Northwind (pthom/northwind_psql), para trabajar sin backend.
// Se usan solo con VITE_USAR_DATOS_PRUEBA=true. Se compararán con la base real en el Paso 5 (tarea T046).

import type { FacturaDetalle, LineaFactura } from '../tipos/facturas'

type LineaBase = Omit<LineaFactura, 'subtotal'>

const aDosDecimales = (n: number) => Math.round(n * 100) / 100

function conSubtotales(lineas: LineaBase[]): { lineas: LineaFactura[]; totalLineas: number } {
  const completas = lineas.map((l) => ({
    ...l,
    subtotal: aDosDecimales(l.precioUnitario * l.cantidad * (1 - l.descuento)),
  }))
  return { lineas: completas, totalLineas: aDosDecimales(completas.reduce((s, l) => s + l.subtotal, 0)) }
}

export const facturasDePrueba: FacturaDetalle[] = [
  {
    factura: {
      orderId: 10248, fecha: '1996-07-04', fechaRequerida: '1996-08-01', fechaEnvio: '1996-07-16',
      clienteId: 'VINET', cliente: 'Vins et alcools Chevalier', enviarA: 'Vins et alcools Chevalier',
      ciudad: 'Reims', pais: 'France', flete: 32.38,
    },
    ...conSubtotales([
      { productId: 11, producto: 'Queso Cabrales', precioUnitario: 14, cantidad: 12, descuento: 0 },
      { productId: 42, producto: 'Singaporean Hokkien Fried Mee', precioUnitario: 9.8, cantidad: 10, descuento: 0 },
      { productId: 72, producto: 'Mozzarella di Giovanni', precioUnitario: 34.8, cantidad: 5, descuento: 0 },
    ]),
  },
  {
    factura: {
      orderId: 10249, fecha: '1996-07-05', fechaRequerida: '1996-08-16', fechaEnvio: '1996-07-10',
      clienteId: 'TOMSP', cliente: 'Toms Spezialitäten', enviarA: 'Toms Spezialitäten',
      ciudad: 'Münster', pais: 'Germany', flete: 11.61,
    },
    ...conSubtotales([
      { productId: 14, producto: 'Tofu', precioUnitario: 18.6, cantidad: 9, descuento: 0 },
      { productId: 51, producto: 'Manjimup Dried Apples', precioUnitario: 42.4, cantidad: 40, descuento: 0 },
    ]),
  },
  {
    factura: {
      orderId: 10250, fecha: '1996-07-08', fechaRequerida: '1996-08-05', fechaEnvio: '1996-07-12',
      clienteId: 'HANAR', cliente: 'Hanari Carnes', enviarA: 'Hanari Carnes',
      ciudad: 'Rio de Janeiro', pais: 'Brazil', flete: 65.83,
    },
    ...conSubtotales([
      { productId: 41, producto: "Jack's New England Clam Chowder", precioUnitario: 7.7, cantidad: 10, descuento: 0 },
      { productId: 51, producto: 'Manjimup Dried Apples', precioUnitario: 42.4, cantidad: 35, descuento: 0.15 },
      { productId: 65, producto: 'Louisiana Fiery Hot Pepper Sauce', precioUnitario: 16.8, cantidad: 15, descuento: 0.15 },
    ]),
  },
  {
    factura: {
      orderId: 10251, fecha: '1996-07-08', fechaRequerida: '1996-08-05', fechaEnvio: '1996-07-15',
      clienteId: 'VICTE', cliente: 'Victuailles en stock', enviarA: 'Victuailles en stock',
      ciudad: 'Lyon', pais: 'France', flete: 41.34,
    },
    ...conSubtotales([
      { productId: 22, producto: "Gustaf's Knäckebröd", precioUnitario: 16.8, cantidad: 6, descuento: 0.05 },
      { productId: 57, producto: 'Ravioli Angelo', precioUnitario: 15.6, cantidad: 15, descuento: 0.05 },
      { productId: 65, producto: 'Louisiana Fiery Hot Pepper Sauce', precioUnitario: 16.8, cantidad: 20, descuento: 0 },
    ]),
  },
  {
    factura: {
      orderId: 10252, fecha: '1996-07-09', fechaRequerida: '1996-08-06', fechaEnvio: '1996-07-11',
      clienteId: 'SUPRD', cliente: 'Suprêmes délices', enviarA: 'Suprêmes délices',
      ciudad: 'Charleroi', pais: 'Belgium', flete: 51.3,
    },
    ...conSubtotales([
      { productId: 20, producto: "Sir Rodney's Marmalade", precioUnitario: 64.8, cantidad: 40, descuento: 0.05 },
      { productId: 33, producto: 'Geitost', precioUnitario: 2, cantidad: 25, descuento: 0.05 },
      { productId: 60, producto: 'Camembert Pierrot', precioUnitario: 27.2, cantidad: 40, descuento: 0 },
    ]),
  },
]
