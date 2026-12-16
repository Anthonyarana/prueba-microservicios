# Frontend (corre en el host Windows)

React + Vite + TypeScript. Se ejecuta en el host con `npm run dev` en `http://localhost:5173`.
Muestra las facturas de Northwind (`orders`) en una tabla y, al elegir una, su detalle (`order_details`).
**Solo se comunica con la API** (nunca con Redis ni PostgreSQL). Sin login.

Hay **dos microservicios**. El frontend pide los datos a `facturas-service` (listado y factura completa en **una**
petición: él le pide las líneas a `detalle-facturas-service`). De `detalle-facturas-service` solo consulta la
salud, para la franja. El frontend no junta datos de los dos servicios.

## Stack

| Uso | Librería |
|---|---|
| Base | React + Vite + TypeScript (`npm create vite@latest` con plantilla `react-ts`) |
| Datos del servidor | TanStack Query |
| Estilos | Tailwind CSS |

No agregues otras librerías (ni router, ni librerías de tablas o gráficos) sin preguntar.

## Configuración

`frontend/.env.local` (no se sube a Git; plantilla en `frontend/.env.example`). Una URL por microservicio:

```
# Fase host (cada servicio en su puerto)
VITE_API_FACTURAS_URL=http://localhost:3001/api
VITE_API_DETALLE_URL=http://localhost:3002/api
# Fase VMs (las dos al gateway de la VM 1, que reparte por la ruta)
# VITE_API_FACTURAS_URL=http://192.168.56.10/api
# VITE_API_DETALLE_URL=http://192.168.56.10/api
```

El frontend siempre consulta la API: no hay datos de prueba locales. Si la API no responde, la tabla y el
detalle muestran un estado de error claro con el botón **Reintentar** (`componentes/EstadoError.tsx`), y la franja
marca el servicio en rojo. Si cae solo `detalle-facturas-service`, la factura se abre con la cabecera y un aviso
ámbar en lugar de las líneas (`componentes/AvisoLineas.tsx`, con "Reintentar").

Todo acceso a la API pasa por **un solo cliente**, `src/api/cliente.ts`, que:

- Lee la URL base de cada servicio de `VITE_API_FACTURAS_URL` y `VITE_API_DETALLE_URL`: `pedir('facturas' | 'detalle', ruta)`.
- Devuelve `{ datos, origen, ms }` leyendo las cabeceras `X-Origen-Dato` y `X-Tiempo-Ms`.
- Convierte errores HTTP en mensajes en español.

## Estructura

```
frontend/src/
  api/cliente.ts
  api/facturas.ts          ← facturas-service: listarFacturas(pagina, tamano, buscar), obtenerFactura(id), saludFacturas()
  api/detalle-facturas.ts  ← detalle-facturas-service: saludDetalle()
  tipos/facturas.ts        ← FacturaResumen, CabeceraFactura, FacturaCompleta, BloqueLineas, LlamadaInterna,
                              SaludFacturas (con detalle), SaludDetalle (iguales a los DTO)
  componentes/TablaFacturas.tsx
  componentes/DetalleFactura.tsx      ← panel lateral fijo (escritorio) u hoja a pantalla completa (móvil)
  componentes/InsigniaOrigen.tsx      ← "Redis" / "PostgreSQL" + ms (con etiqueta opcional: "Cabecera", "Líneas")
  componentes/EstadoMaquinas.tsx      ← franja: Host, Facturas (+ comunicación con detalle), Detalle (VM 1), Redis, PostgreSQL
  componentes/EstadoError.tsx         ← error de un bloque con botón "Reintentar"
  componentes/AvisoLineas.tsx         ← líneas no disponibles (detalle caído, colgado o con error) + "Reintentar"
  componentes/BotonRecargar.tsx       ← el único "Recargar" de cada bloque ("Recargando…" sin mover nada)
  App.tsx                             ← una sola página
```

## Pantalla (una sola página)

1. **Franja de estado** arriba, 5 tarjetas en verde o rojo: Host, Facturas y Detalle (los 2 microservicios de la
   VM 1), Redis (VM 2) y PostgreSQL (VM 3). La tarjeta Facturas lleva una línea más con su propio punto,
   "→ Detalle (interna) · N ms", con la comunicación facturas → detalle (campo `detalle` de su salud).
   Todo sale de `GET /api/facturas/salud` y `GET /api/detalle-facturas/salud`, cada 5 s.
2. **Tabla de facturas**: N.º de orden, fecha, cliente, país de envío, flete y total. Paginación (20 por página),
   búsqueda por cliente o número de orden, botón "Recargar". Sobre la tabla, la insignia de origen y el tiempo.
3. **Detalle**: al hacer clic en una fila se pide la factura completa (`GET /api/facturas/:id`): cabecera y
   líneas (producto, precio unitario, cantidad, descuento (%) y subtotal), más el total y el flete. **Tres
   insignias**: "Cabecera" y "Líneas" (origen y ms de cada parte; pueden ser distintos) y "Llamada interna · N ms".

Montos con 2 decimales y separador de miles; fechas en formato `dd/mm/aaaa`.

## Reglas para Claude

- Esta carpeta ya existe con este `CLAUDE.md`: al crear el proyecto Vite **no la borres**
  (si Vite pregunta por los archivos existentes, elige ignorarlos y continuar).
- Tipos en `src/tipos/`, alineados con los DTO de `backend/facturas-service/src/facturas/dto` y
  `backend/detalle-facturas-service/src/detalle/dto`.
  Si cambia un DTO, actualiza aquí el tipo.
- No mostrar datos de clientes en la consola del navegador.
- Antes de terminar: `npm run build` sin errores.
