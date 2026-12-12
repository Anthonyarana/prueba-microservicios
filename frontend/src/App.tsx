import { useCallback, useState } from 'react'
import { DetalleFactura } from './componentes/DetalleFactura'
import { EstadoMaquinas } from './componentes/EstadoMaquinas'
import { TablaFacturas } from './componentes/TablaFacturas'

// Una sola página: franja de estado arriba, tabla a la izquierda y panel de detalle a la derecha
// (en móvil, el detalle se abre a pantalla completa).
export default function App() {
  const [facturaElegida, setFacturaElegida] = useState<number | null>(null)
  // Cada clic en una fila es una apertura nueva: siempre se pide al servicio, aunque sea la misma factura.
  const [apertura, setApertura] = useState(0)

  function elegir(orderId: number) {
    setFacturaElegida(orderId)
    setApertura((n) => n + 1)
  }

  const cerrar = useCallback(() => setFacturaElegida(null), [])

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <main className="mx-auto flex max-w-[90rem] flex-col gap-4 p-4">
        <header>
          <h1 className="text-2xl font-bold">Facturas de Northwind</h1>
          <p className="text-sm text-gray-500">Consulta de solo lectura · caché Redis + PostgreSQL</p>
        </header>

        <EstadoMaquinas />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <TablaFacturas facturaElegida={facturaElegida} onElegir={elegir} />
          {facturaElegida !== null && (
            <DetalleFactura orderId={facturaElegida} apertura={apertura} onCerrar={cerrar} />
          )}
        </div>
      </main>
    </div>
  )
}
