# Frontend (corre en el host Windows)

React + Vite + TypeScript. Se ejecuta en el host con `npm run dev` en `http://localhost:5173`.
Muestra las facturas de Northwind (`orders`) en una tabla y, al elegir una, su detalle (`order_details`).
**Solo se comunica con la API** (nunca con Redis ni PostgreSQL). Sin login.

## Stack

| Uso | Librería |
|---|---|
| Base | React + Vite + TypeScript (`npm create vite@latest` con plantilla `react-ts`) |
| Datos del servidor | TanStack Query |
| Estilos | Tailwind CSS |

No agregues otras librerías (ni router, ni librerías de tablas o gráficos) sin preguntar.

## Configuración

`frontend/.env.local` (no se sube a Git). Cambia según la fase:

```
# Sin backend todavía (Paso 2)
VITE_USAR_DATOS_PRUEBA=true
# Fase host (servicio en el host)
VITE_API_URL=http://localhost:3001/api
# Fase VMs (gateway de la VM 1)
# VITE_API_URL=http://192.168.56.10/api
```

Mientras el backend no exista (Paso 2 de `PLAN.md`), el frontend funciona con **datos de prueba**:
`VITE_USAR_DATOS_PRUEBA=true` hace que `src/api/facturas.ts` devuelva datos de `src/api/datosDePrueba.ts`
(5 facturas reales de Northwind, entre ellas la 10248 con sus 3 líneas) con `origen: 'prueba'`.
Cuando el backend esté listo, se pone en `false` y no cambia nada más.

Todo acceso a la API pasa por **un solo cliente**, `src/api/cliente.ts`, que:

- Lee la URL base de `import.meta.env.VITE_API_URL`.
- Devuelve `{ datos, origen, ms }` leyendo las cabeceras `X-Origen-Dato` y `X-Tiempo-Ms`.
- Convierte errores HTTP en mensajes en español.

## Estructura

```
frontend/src/
  api/cliente.ts
  api/facturas.ts          ← listarFacturas(pagina, tamano, buscar), obtenerFactura(id), salud()
  api/datosDePrueba.ts     ← datos fijos para trabajar antes de tener backend
  tipos/facturas.ts        ← FacturaResumen, FacturaDetalle, LineaFactura, RespuestaSalud (iguales a los DTO)
  componentes/TablaFacturas.tsx
  componentes/DetalleFactura.tsx      ← panel lateral o modal con las líneas
  componentes/InsigniaOrigen.tsx      ← "Redis" / "PostgreSQL" + ms
  componentes/EstadoMaquinas.tsx      ← franja con el estado de host, VM 1, VM 2, VM 3
  App.tsx                             ← una sola página
```

## Pantalla (una sola página)

1. **Franja de estado** arriba: host, API (VM 1), Redis (VM 2), PostgreSQL (VM 3), en verde o rojo,
   a partir de `GET /api/facturas/salud` (y `GET /api/gateway/salud` en la fase VMs). Se actualiza cada 5 s.
2. **Tabla de facturas**: N.º de orden, fecha, cliente, país de envío, flete y total. Paginación (20 por página),
   búsqueda por cliente o número de orden, botón "Recargar". Sobre la tabla, la insignia de origen y el tiempo.
3. **Detalle**: al hacer clic en una fila se muestran las líneas: producto, precio unitario, cantidad,
   descuento (%) y subtotal, más el total y el flete. También con su insignia de origen y tiempo.

Montos con 2 decimales y separador de miles; fechas en formato `dd/mm/aaaa`.

## Reglas para Claude

- Esta carpeta ya existe con este `CLAUDE.md`: al crear el proyecto Vite **no la borres**
  (si Vite pregunta por los archivos existentes, elige ignorarlos y continuar).
- Tipos en `src/tipos/`, alineados con los DTO de `backend/facturas-service/src/facturas/dto`.
  Si cambia un DTO, actualiza aquí el tipo.
- No mostrar datos de clientes en la consola del navegador.
- Antes de terminar: `npm run build` sin errores.
