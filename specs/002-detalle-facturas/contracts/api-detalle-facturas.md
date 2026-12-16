# Contrato HTTP: detalle-facturas-service

Microservicio 2 de 2. Tabla principal: `order_details`. El microservicio 1 (`facturas-service`) tiene su contrato
en [`specs/001-consulta-facturas/contracts/`](../../001-consulta-facturas/contracts/api-facturas.md). Los dos no se
llaman entre sí: el frontend pide a cada uno lo suyo y junta las respuestas.

Base en el host (Entregable 1): `http://localhost:3002/api/detalle-facturas`
Base en la fase VMs (mismo contrato, por el gateway Nginx de la VM 1): `http://192.168.56.10/api/detalle-facturas`

Todas las respuestas son JSON en UTF-8. Los errores siguen el formato estándar de NestJS, con mensajes en español.

CORS: origen permitido `CORS_ORIGIN` (`http://localhost:5173`). Cabeceras expuestas: `X-Origen-Dato`, `X-Tiempo-Ms`.

---

## GET /api/detalle-facturas/:id

Líneas de una factura y su total. Tipos en [data-model.md](../data-model.md#lineasdefactura-respuesta-de-get-apidetalle-facturasid).

**200**. Cabeceras: `X-Origen-Dato: postgres|redis`, `X-Tiempo-Ms: <int>`, `Cache-Control: no-store`.
Clave de Redis: `detfact:item:{id}`.

```json
{
  "orderId": 10248,
  "lineas": [
    { "productId": 11, "producto": "Queso Cabrales", "precioUnitario": 14, "cantidad": 12, "descuento": 0, "subtotal": 168 },
    { "productId": 42, "producto": "Singaporean Hokkien Fried Mee", "precioUnitario": 9.8, "cantidad": 10, "descuento": 0, "subtotal": 98 },
    { "productId": 72, "producto": "Mozzarella di Giovanni", "precioUnitario": 34.8, "cantidad": 5, "descuento": 0, "subtotal": 174 }
  ],
  "totalLineas": 440
}
```

**400**: `{ "statusCode": 400, "message": "id debe ser un entero positivo", "error": "Bad Request" }` cuando `id`
no es un entero (`abc`), es ≤ 0 o es mayor que 2147483647. No se consulta la base de datos.

**404**: `{ "statusCode": 404, "message": "Detalle de factura no encontrado", "error": "Not Found" }` cuando la
factura no tiene líneas. No se guarda en caché.

Con Redis caído: **200** igual, con `X-Origen-Dato: postgres`.

---

## GET /api/detalle-facturas/salud

Estado de los componentes vistos desde este servicio. Siempre responde **200** mientras la API esté viva, con
`Cache-Control: no-store` y sin `X-Origen-Dato`. Esta ruta DEBE resolverse antes que `/:id`. Cada comprobación
tiene un límite de 1,5 s.

```json
{
  "servicio": "detalle-facturas-service",
  "entorno": "host",
  "redis":    { "ok": true, "ms": 1, "host": "localhost:6379" },
  "postgres": { "ok": true, "ms": 3, "host": "localhost:5433", "lineas": 2155 }
}
```

Con Redis caído: `"redis": { "ok": false, "ms": null, "host": "localhost:6379" }`.

---

## Gateway (fase VMs)

| Modo de la VM 1 | Archivo | Regla |
|---|---|---|
| Docker | `backend/nginx.conf` | `location /api/detalle-facturas { proxy_pass http://detalle-facturas-service:3002; }` |
| Sin Docker | `backend/sin-docker/nginx-sin-docker.conf` | `location /api/detalle-facturas { proxy_pass http://127.0.0.1:3002; }` |

El puerto 3002 no se publica fuera de la VM 1: el navegador del host siempre entra por el puerto 80.

## Lo que este servicio NO ofrece

- Listado ni búsqueda de facturas, ni la cabecera: son de `facturas-service`.
- Ninguna ruta de escritura (`POST`, `PUT`, `PATCH`, `DELETE`).
