// Formato de montos, fechas y descuentos para mostrar en pantalla.

// Formateador de números en español de Ecuador ("1.234,50"); se crea una vez y se reutiliza.
const formatoMonto = new Intl.NumberFormat('es-EC', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 1234.5 → "1.234,50" (2 decimales y separador de miles). */
export function formatearMonto(valor: number): string {
  return formatoMonto.format(valor)
}

/** "1996-07-04" → "04/07/1996". Se parte el texto para no depender de la zona horaria. */
export function formatearFecha(fecha: string | null): string {
  // Sin fecha (por ejemplo, una factura sin enviar) se muestra una raya.
  if (!fecha) return '—'
  const [anio, mes, dia] = fecha.slice(0, 10).split('-')
  // Si no tiene el formato esperado, se muestra tal cual.
  if (!anio || !mes || !dia) return fecha
  return `${dia}/${mes}/${anio}`
}

/** 0.15 → "15 %". */
export function formatearDescuento(fraccion: number): string {
  return `${Math.round(fraccion * 100)} %`
}

/** 1 → "1 factura", 830 → "830 facturas" (con separador de miles). */
export function contarFacturas(n: number): string {
  return `${n.toLocaleString('es-EC')} ${n === 1 ? 'factura' : 'facturas'}`
}
