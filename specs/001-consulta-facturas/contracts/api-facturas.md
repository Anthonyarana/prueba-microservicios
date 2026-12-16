# Contrato HTTP: facturas-service

Microservicio 1 de 2. Tabla principal: `orders`. El microservicio 2 (`detalle-facturas-service`) tiene su propio
contrato en [`specs/002-detalle-facturas/contracts/`](../../002-detalle-facturas/contracts/api-detalle-facturas.md).
~~Los dos no se llaman entre sí.~~ **Enmienda por 003**: `facturas-service` llama a `detalle-facturas-service`
para armar la factura completa (nunca al revés).

Base en el host (Entregable 1): `http://localhost:3001/api/facturas`
Base en la fase VMs (mismo contrato, por el gateway Nginx de la VM 1): `http://192.168.56.10/api/facturas`

Todas las respuestas son JSON en UTF-8. Los errores siguen el formato estándar de NestJS, con mensajes en español:
`{ "statusCode": 400, "message": ["tamano debe estar entre 1 y 100"], "error": "Bad Request" }`.

CORS: origen permitido `CORS_ORIGIN` (`http://localhost:5173`). Cabeceras expuestas: `X-Origen-Dato`, `X-Tiempo-Ms`.

---

## GET /api/facturas

Listado paginado. Tipos en [data-model.md](../data-model.md#listafacturas-respuesta-del-listado).

| Query | Tipo | Por defecto | Regla |
|---|---|---|---|
| `pagina` | entero | 1 | ≥ 1 |
| `tamano` | entero | 20 | 1–100 |
| `buscar` | texto | vacío | ≤ 100 caracteres; coincidencia parcial del cliente (sin distinguir mayúsculas) o número de orden exacto |

**200**. Cabeceras: `X-Origen-Dato: postgres|redis`, `X-Tiempo-Ms: <int>`, `Cache-Control: no-store`.

```json
{
  "datos": [
    { "orderId": 11077, "fecha": "1998-05-06", "clienteId": "RATTC", "cliente": "Rattlesnake Canyon Grocery",
      "pais": "USA", "flete": 8.53, "total": 1255.72 }
  ],
  "total": 830,
  "pagina": 1,
  "tamano": 20
}
```

**400**: `pagina`, `tamano` o `buscar` inválidos. No se consulta la base de datos.
Una página fuera de rango devuelve **200** con `datos: []` y el `total` real, y no se guarda en caché.

---

## GET /api/facturas/:id

> **Enmienda por [003-comunicacion-microservicios](../../003-comunicacion-microservicios/spec.md)**: esta ruta devuelve ahora la
> **factura completa** (`{ cabecera, origenCabecera, msCabecera, lineas, llamada }`) con las cabeceras nuevas
> `X-Origen-Lineas` y `X-Tiempo-Llamada-Ms`. Contrato vigente:
> [api-facturas-completa.md](../../003-comunicacion-microservicios/contracts/api-facturas-completa.md). Lo que sigue
> es el contrato original (solo cabecera), que se conserva como historia.

**Solo la cabecera** de una factura (`orders` + `customers`). Las líneas las da el otro microservicio con
`GET /api/detalle-facturas/:id`. Tipos en [data-model.md](../data-model.md#cabecerafactura-respuesta-de-la-cabecera).

**200**. Mismas cabeceras que el listado. Clave de Redis: `fact:cab:{id}`.

```json
{ "orderId": 10248, "fecha": "1996-07-04", "fechaRequerida": "1996-08-01", "fechaEnvio": "1996-07-16",
  "clienteId": "VINET", "cliente": "Vins et alcools Chevalier", "enviarA": "Vins et alcools Chevalier",
  "ciudad": "Reims", "pais": "France", "flete": 32.38 }
```

**400**: `{ "statusCode": 400, "message": "id debe ser un entero positivo", "error": "Bad Request" }` cuando `id`
no es un entero positivo (`abc`, `0`, `-1` o mayor que 2147483647).
**404**: `{ "statusCode": 404, "message": "Factura no encontrada", "error": "Not Found" }`. No se guarda en caché.

> Historia: antes de la separación, esta ruta devolvía `{ factura, lineas, totalLineas }` con la clave
> `fact:item:{id}`. Se dividió al crear `detalle-facturas-service` (constitución 2.0.0, principio X).

---

## GET /api/facturas/salud

Estado de los componentes. Siempre responde **200** mientras la API esté viva, con `Cache-Control: no-store` y sin
`X-Origen-Dato`. Esta ruta DEBE resolverse antes que `/:id`.

```json
{
  "servicio": "facturas-service",
  "entorno": "host",
  "redis":    { "ok": true, "ms": 1, "host": "localhost:6379" },
  "postgres": { "ok": true, "ms": 4, "host": "localhost:5433", "facturas": 830 }
}
```

Con Redis caído: `"redis": { "ok": false, "ms": null, "host": "localhost:6379" }`, y el listado sigue respondiendo con
`X-Origen-Dato: postgres`.

---

## Fuera de este entregable

`GET /api/gateway/salud` solo existe detrás de Nginx en la VM 1 (fase VMs). El frontend no lo consulta cuando
`entorno` es `host`.

En la VM 1, Nginx reparte por la ruta: `/api/facturas` → `facturas-service:3001` y `/api/detalle-facturas` →
`detalle-facturas-service:3002` (`backend/nginx.conf`; sin Docker, `backend/sin-docker/nginx-sin-docker.conf`).
