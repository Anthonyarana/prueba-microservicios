# Modelo de datos (Fase 1): Comunicación entre los dos microservicios

No hay tablas nuevas ni consultas SQL nuevas: se siguen usando `SQL_CABECERA` (en `facturas-service`) y
`SQL_LINEAS` (en `detalle-facturas-service`). Cambia la forma de la respuesta de `GET /api/facturas/:id` y se
añaden tipos para la llamada interna y la salud.

## 1. Tipos que ya existen y no cambian

| Tipo | Servicio | Definido en |
|---|---|---|
| `CabeceraFacturaDto` | `facturas-service` | [`001/data-model.md`](../001-consulta-facturas/data-model.md) |
| `LineaFacturaDto`, `DetalleFacturaDto` | `detalle-facturas-service` | [`002/data-model.md`](../002-detalle-facturas/data-model.md) |
| Claves `fact:cab:{id}` y `detfact:item:{id}` | cada uno la suya | constitución, principio V |

`facturas-service` tiene su **propia copia** de `LineaFacturaDto` (en `detalle-cliente/dto/`): cada servicio se
construye solo (decisión 4 de `002/research.md`). Las dos copias deben ser iguales; lo comprueba la prueba e2e.

## 2. `FacturaCompletaDto` (respuesta de `GET /api/facturas/:id`)

| Campo | Tipo | Significado |
|---|---|---|
| `cabecera` | `CabeceraFacturaDto` | Igual que antes |
| `origenCabecera` | `'redis' \| 'postgres'` | De dónde salió la cabecera (igual que `X-Origen-Dato`) |
| `msCabecera` | entero ≥ 0 | Milisegundos que tardó en conseguirse la cabecera |
| `lineas` | `BloqueLineas` | Las líneas o el motivo por el que no están |
| `llamada` | `LlamadaInterna` | Datos de la llamada a `detalle-facturas-service` |

### `BloqueLineas` (uno de dos)

**Disponibles** (`disponible: true`):

| Campo | Tipo | Significado |
|---|---|---|
| `disponible` | `true` | |
| `lineas` | `LineaFacturaDto[]` | Al menos una línea |
| `totalLineas` | número, 2 decimales | Suma de subtotales (sin flete) |
| `origen` | `'redis' \| 'postgres'` | Copiado de `X-Origen-Dato` del detalle |
| `ms` | entero ≥ 0 | Copiado de `X-Tiempo-Ms` del detalle (lo que tardó él en conseguir las líneas) |

**No disponibles** (`disponible: false`):

| Campo | Tipo | Significado |
|---|---|---|
| `disponible` | `false` | |
| `motivo` | `'inaccesible' \| 'tiempo-agotado' \| 'error' \| 'sin-lineas'` | Ver la tabla de la decisión 3 de [research.md](research.md) |
| `mensaje` | texto en español | Para mostrar al usuario |

Mensajes:

| `motivo` | `mensaje` |
|---|---|
| `inaccesible` | `El servicio de detalle no responde (apagado o inaccesible)` |
| `tiempo-agotado` | `El servicio de detalle tardó más de {N} ms` |
| `error` | `El servicio de detalle respondió con un error` |
| `sin-lineas` | `La factura no tiene líneas` |

### `LlamadaInterna`

| Campo | Tipo | Significado |
|---|---|---|
| `servicio` | `'detalle-facturas-service'` | A quién se llamó |
| `ruta` | texto | `/api/detalle-facturas/{id}` (sin host ni puerto) |
| `estado` | entero o `null` | Código HTTP recibido; `null` si no hubo respuesta (inaccesible o tiempo agotado) |
| `ms` | entero ≥ 0 | Duración total de la llamada, medida por `facturas-service` |

Reglas:
- Si la cabecera no existe → 404 y **no** hay llamada (no se construye `FacturaCompletaDto`).
- `lineas.disponible === true` ⇔ `llamada.estado === 200` y el cuerpo tenía la forma correcta.
- `llamada.ms` ≥ `lineas.ms` cuando las líneas están disponibles (la llamada incluye el trabajo del detalle más
  el viaje).
- La respuesta completa no se guarda en Redis.

## 3. Resultado interno de `DetalleClienteService.obtenerLineas(id)`

Tipo interno de `facturas-service` (no sale tal cual por la API):

```text
ResultadoDetalle =
  | { disponible: true,  lineas, totalLineas, origen, ms, ruta, estado: 200, msLlamada }
  | { disponible: false, motivo, mensaje, ruta, estado: number | null, msLlamada }
```

El servicio lo convierte en `lineas` + `llamada` de `FacturaCompletaDto`. El método nunca lanza excepciones.

## 4. Salud de `facturas-service` (cambia)

`RespuestaSalud` añade:

| Campo | Tipo | Significado |
|---|---|---|
| `detalle.ok` | booleano | `detalle-facturas-service` respondió su `/salud` dentro del límite |
| `detalle.ms` | entero o `null` | Tiempo de la comprobación; `null` si no respondió |
| `detalle.host` | texto | `host:puerto` de `DETALLE_FACTURAS_URL` (por ejemplo `127.0.0.1:3002`) |

La salud de `detalle-facturas-service` no cambia.

## 5. Configuración de `facturas-service` (cambia)

| Variable | Obligatoria | Validación | Campo |
|---|---|---|---|
| `DETALLE_FACTURAS_URL` | sí | URL `http://` o `https://`; se quita la barra final | `detalleUrl` |
| `DETALLE_TIMEOUT_MS` | no (2000) | entero positivo | `detalleTimeoutMs` |

## 6. Tipos del frontend (cambian)

- Nuevo `FacturaCompleta` con la misma forma que `FacturaCompletaDto` (y `BloqueLineas`, `LlamadaInterna`).
- `SaludFacturas` añade `detalle: EstadoConexion`.
- Se borra `LineasDeFactura` si ya no se usa (el frontend deja de pedir las líneas por separado).

## 7. Ejemplo: factura 10248 con todo encendido

```json
{
  "cabecera": { "orderId": 10248, "fecha": "1996-07-04", "fechaRequerida": "1996-08-01",
    "fechaEnvio": "1996-07-16", "clienteId": "VINET", "cliente": "Vins et alcools Chevalier",
    "enviarA": "Vins et alcools Chevalier", "ciudad": "Reims", "pais": "France", "flete": 32.38 },
  "origenCabecera": "redis",
  "msCabecera": 2,
  "lineas": { "disponible": true, "totalLineas": 440, "origen": "postgres", "ms": 7,
    "lineas": [
      { "productId": 11, "producto": "Queso Cabrales", "precioUnitario": 14, "cantidad": 12, "descuento": 0, "subtotal": 168 },
      { "productId": 42, "producto": "Singaporean Hokkien Fried Mee", "precioUnitario": 9.8, "cantidad": 10, "descuento": 0, "subtotal": 98 },
      { "productId": 72, "producto": "Mozzarella di Giovanni", "precioUnitario": 34.8, "cantidad": 5, "descuento": 0, "subtotal": 174 }
    ] },
  "llamada": { "servicio": "detalle-facturas-service", "ruta": "/api/detalle-facturas/10248", "estado": 200, "ms": 12 }
}
```

## 8. Ejemplo: factura 10248 con el detalle apagado

```json
{
  "cabecera": { "orderId": 10248, "...": "igual que arriba" },
  "origenCabecera": "redis",
  "msCabecera": 2,
  "lineas": { "disponible": false, "motivo": "inaccesible",
    "mensaje": "El servicio de detalle no responde (apagado o inaccesible)" },
  "llamada": { "servicio": "detalle-facturas-service", "ruta": "/api/detalle-facturas/10248", "estado": null, "ms": 3 }
}
```
