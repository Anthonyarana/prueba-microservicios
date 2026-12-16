# Guía de validación rápida: detalle-facturas-service

Escenarios que demuestran que el microservicio 2 cumple la especificación. Comandos en PowerShell desde la raíz del
repositorio. Requisito: `docker-host/` encendido (Redis y PostgreSQL/Northwind; ver el
[quickstart de 001](../001-consulta-facturas/quickstart.md), sección B).

## Requisitos previos

| Herramienta | Comprobar |
|---|---|
| Node.js 24 LTS | `node -v` |
| Docker Desktop con `docker-host` encendido | `docker compose -f docker-host/docker-compose.yml ps` |

## A. Pruebas automáticas (sin Docker)

```powershell
cd backend/detalle-facturas-service
npm install
npm run build
npm test
```

Resultado esperado: compila sin errores y pasan las 4 suites (`cache.service`, `configuracion`,
`detalle.repository` y `detalle.e2e`).

## B. Servicio en el host

1. El usuario crea `backend/detalle-facturas-service/.env` desde `.env.example`, con las mismas claves que
   `backend/facturas-service/.env` (cambia solo `PORT=3002`).
2. `cd backend/detalle-facturas-service; npm run start:dev`

| # | Petición | Resultado esperado |
|---|---|---|
| B1 | `Invoke-WebRequest http://localhost:3002/api/detalle-facturas/10248` | 200, 3 líneas (11, 42, 72), `totalLineas` 440, `X-Origen-Dato: postgres` |
| B2 | La misma petición antes de 60 s | `X-Origen-Dato: redis` y `X-Tiempo-Ms` menor |
| B3 | `/api/detalle-facturas/10250` | Descuentos 0.15 en los productos 51 y 65, `totalLineas` 1552.6 |
| B4 | `/api/detalle-facturas/99999` | 404 "Detalle de factura no encontrado" |
| B5 | `/api/detalle-facturas/abc`, `/0` y `/-1` | 400 "id debe ser un entero positivo" |
| B6 | `/api/detalle-facturas/salud` | 200, `servicio` "detalle-facturas-service", `entorno` "host", `lineas` 2155 |
| B7 | `cd docker-host; docker compose stop redis` y repetir B1 | 200 con `postgres`; en `/salud`, `redis.ok: false`. Luego `docker compose start redis` |
| B8 | Comparar B1 con `/api/facturas?buscar=10248` de `facturas-service` | El `total` del listado y el `totalLineas` del detalle son iguales (440) |

Ver las cabeceras y la clave en Redis:

```powershell
$r = Invoke-WebRequest http://localhost:3002/api/detalle-facturas/10248; $r.Headers['X-Origen-Dato']; $r.Headers['X-Tiempo-Ms']
```

```powershell
docker compose -f docker-host/docker-compose.yml exec redis redis-cli -a <clave> --scan --pattern 'detfact:*'
```

(La clave de Redis la escribe el usuario; no se pone en scripts ni en el chat.)

## C. Frontend con los dos servicios

`frontend/.env.local`: `VITE_API_FACTURAS_URL=http://localhost:3001/api` y
`VITE_API_DETALLE_URL=http://localhost:3002/api`. Con los dos servicios encendidos, `cd frontend; npm run dev`.

| Verificar | Resultado esperado |
|---|---|
| Abrir la factura 10248 | Cabecera y 3 líneas, total 440.00, insignias "Cabecera" y "Líneas" |
| Pestaña Red del navegador | Dos peticiones a la vez: `:3001/api/facturas/10248` y `:3002/api/detalle-facturas/10248` |
| "Recargar" del panel | La insignia "Líneas" pasa de PostgreSQL a Redis |
| Detener `detalle-facturas-service` (Ctrl+C) y abrir otra factura | Se ve la cabecera y, en las líneas, un error en español con "Reintentar" |
| Franja de estado | `detalle-facturas-service` en rojo; `facturas-service` sigue en verde |
| Encender de nuevo y pulsar "Reintentar" | Aparecen las líneas |

## D. Fase VMs (VM 1, por el gateway)

Con la VM 1 desplegada (skill `desplegar-vm1`, o el modo sin Docker de `docs/guia-vm1-sin-docker.md`):

| # | Petición desde el host | Resultado esperado |
|---|---|---|
| D1 | `Invoke-WebRequest http://192.168.56.10/api/detalle-facturas/10248` | 200, 3 líneas, `X-Origen-Dato` |
| D2 | `http://192.168.56.10/api/detalle-facturas/salud` | `entorno` "VM1" (o "VM1-sin-docker"), Redis `192.168.56.11:6379`, PostgreSQL `192.168.56.12:5432` |
| D3 | `Test-NetConnection 192.168.56.10 -Port 3002` | Falla: el puerto no está abierto hacia fuera |
