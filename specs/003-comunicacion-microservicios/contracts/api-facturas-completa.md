# Contrato HTTP: factura completa y llamada interna

Enmienda el contrato de `GET /api/facturas/:id` de
[`001/contracts/api-facturas.md`](../../001-consulta-facturas/contracts/api-facturas.md). El listado
(`GET /api/facturas`) no cambia. El contrato de `detalle-facturas-service`
([`002/contracts/api-detalle-facturas.md`](../../002-detalle-facturas/contracts/api-detalle-facturas.md)) no cambia:
ahora lo usan el navegador (salud) y `facturas-service` (líneas).

## 1. `GET /api/facturas/:id` (público, a través del gateway)

| Caso | Código | Cuerpo | ¿Llama al detalle? |
|---|---|---|---|
| `id` no es entero, ≤ 0 o > 2147483647 | 400 | `{ "message": "id debe ser un entero positivo", ... }` | No |
| La cabecera no existe | 404 | `{ "message": "Factura no encontrada", ... }` | No |
| PostgreSQL caído y la cabecera no está en Redis | 500 | error de Nest | No |
| La cabecera existe | **200** | `FacturaCompletaDto` ([data-model.md](../data-model.md) §2) | Sí, una vez |

El 200 se devuelve **también** cuando el detalle falla: entonces `lineas.disponible` es `false` con su `motivo`.

### Cabeceras HTTP de la respuesta 200

| Cabecera | Valor | Nueva |
|---|---|---|
| `X-Origen-Dato` | `redis` \| `postgres`: origen de la cabecera | no |
| `X-Tiempo-Ms` | tiempo total en `facturas-service` (cabecera + llamada) | no (cambia su significado) |
| `X-Origen-Lineas` | `redis` \| `postgres` \| `no-disponible` | sí |
| `X-Tiempo-Llamada-Ms` | duración de la llamada interna | sí |
| `Cache-Control` | `no-store` | no |

CORS: `exposedHeaders` pasa a ser `X-Origen-Dato`, `X-Tiempo-Ms`, `X-Origen-Lineas` y `X-Tiempo-Llamada-Ms`.

## 2. Llamada interna (no pública, dentro de la VM 1)

| Campo | Valor |
|---|---|
| Origen | `facturas-service` |
| Destino | `${DETALLE_FACTURAS_URL}/api/detalle-facturas/{id}` |
| Método | `GET`, sin cuerpo, sin autenticación |
| Límite | `DETALLE_TIMEOUT_MS` (2000 por defecto); al pasarlo se cancela la petición |
| Reintentos | ninguno |
| Pasa por Nginx | no |
| Se usa | `X-Origen-Dato`, `X-Tiempo-Ms` y el cuerpo `DetalleFacturaDto` |

Correspondencia del resultado (detalle en research §3):

| Respuesta del detalle | `lineas` en la factura completa | `llamada.estado` | Log de `facturas-service` (nivel) |
|---|---|---|---|
| 200 con cuerpo correcto | disponibles | 200 | `GET /api/detalle-facturas/10248 → 200 en 12 ms` (log) |
| 404 | `sin-lineas` | 404 | `… → 404 en 5 ms` (warn) |
| 500, 502… | `error` | el código | `… → 500 en 9 ms` (warn) |
| 200 con cuerpo inválido | `error` | 200 | `… → respuesta no válida en 6 ms` (warn) |
| Conexión rechazada / sin resolver | `inaccesible` | `null` | `… → inaccesible en 2 ms` (warn) |
| Sin respuesta en el límite | `tiempo-agotado` | `null` | `… → tiempo agotado (2000 ms)` (warn) |

El log nunca incluye nombres, el cuerpo de la respuesta ni la URL con host (solo la ruta).

## 3. `GET /api/facturas/salud` (cambia)

Respuesta 200 (siempre, mientras `facturas-service` esté vivo), con un campo nuevo:

```json
{
  "servicio": "facturas-service",
  "entorno": "VM1-sin-docker",
  "redis":    { "ok": true, "ms": 1, "host": "192.168.56.11:6379" },
  "postgres": { "ok": true, "ms": 4, "host": "192.168.56.12:5432", "facturas": 830 },
  "detalle":  { "ok": true, "ms": 6, "host": "127.0.0.1:3002" }
}
```

Con el detalle caído: `"detalle": { "ok": false, "ms": null, "host": "127.0.0.1:3002" }`. Límite: 1,5 s.

## 4. Lo que no cambia

- `GET /api/facturas` (listado) no llama al detalle.
- `GET /api/detalle-facturas/:id` y `GET /api/detalle-facturas/salud` siguen públicos por el gateway, con el
  mismo contrato.
- Nginx (`nginx.conf` y `nginx-sin-docker.conf`) y los firewalls no cambian: el puerto 3002 sigue cerrado hacia
  fuera.
