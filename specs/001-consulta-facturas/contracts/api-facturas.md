# Contrato HTTP: facturas-service

Base en el host (Entregable 1): `http://localhost:3001/api/facturas`
Base en la fase VMs (posterior, mismo contrato): `http://192.168.56.10/api/facturas`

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

Detalle de una factura. Tipos en [data-model.md](../data-model.md#facturadetalle-respuesta-del-detalle).

**200**. Mismas cabeceras que el listado.

```json
{
  "factura": { "orderId": 10248, "fecha": "1996-07-04", "fechaRequerida": "1996-08-01", "fechaEnvio": "1996-07-16",
               "clienteId": "VINET", "cliente": "Vins et alcools Chevalier", "enviarA": "Vins et alcools Chevalier",
               "ciudad": "Reims", "pais": "France", "flete": 32.38 },
  "lineas": [
    { "productId": 11, "producto": "Queso Cabrales", "precioUnitario": 14, "cantidad": 12, "descuento": 0, "subtotal": 168 },
    { "productId": 42, "producto": "Singaporean Hokkien Fried Mee", "precioUnitario": 9.8, "cantidad": 10, "descuento": 0, "subtotal": 98 },
    { "productId": 72, "producto": "Mozzarella di Giovanni", "precioUnitario": 34.8, "cantidad": 5, "descuento": 0, "subtotal": 174 }
  ],
  "totalLineas": 440
}
```

**400**: `id` no es un entero positivo (`abc`, `0`, `-1`).
**404**: `{ "statusCode": 404, "message": "Factura no encontrada", "error": "Not Found" }`. No se guarda en caché.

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
