# Guía de validación rápida: Entregable 1 (todo en el host)

Escenarios que demuestran que la funcionalidad cumple la especificación. Comandos en PowerShell desde la raíz del
repositorio. Corresponden a los Pasos 2 a 6 de `PLAN.md`.

## Requisitos previos

| Herramienta | Comprobar | Estado al 2026-12-11 |
|---|---|---|
| Node.js LTS ≥ 20 | `node -v` | ✅ v24.12.0 |
| npm | `npm -v` | ✅ 11.6.2 |
| Docker Desktop | `docker version` | ❌ falta (se instala en el Paso 3) |

## A. Frontend con datos de prueba (Paso 2, sin backend)

1. `frontend/.env.local` con `VITE_USAR_DATOS_PRUEBA=true`.
2. `cd frontend; npm install; npm run dev` y abrir `http://localhost:5173`.

| Verificar | Resultado esperado |
|---|---|
| Tabla | 5 facturas reales de Northwind, insignia "Datos de prueba" |
| Clic en 10248 | Panel lateral con 3 líneas, total 440.00, flete 32.38 |
| `npm run build` | Sin errores |

## B. Redis y PostgreSQL en Docker Desktop (Paso 4)

1. Descargar `docker-host/init/01-northwind.sql` (ver `docker-host/CLAUDE.md`).
2. El usuario crea `docker-host/.env` desde `.env.example` (contraseñas solo con letras y números).
3. `cd docker-host; docker compose up -d`

| Verificar | Resultado esperado |
|---|---|
| `SELECT count(*) FROM orders` con `nw_lector` | 830 |
| `SELECT count(*) FROM order_details` con `nw_lector` | 2155 |
| `INSERT` con `nw_lector` | `permission denied` |
| `redis-cli -a <clave> ping` | `PONG` |

## C. Servicio en el host (Paso 5)

1. El usuario crea `backend/facturas-service/.env` desde `.env.example`, con las claves de `docker-host/.env`.
2. `cd backend/facturas-service; npm install; npm run build; npm test; npm run start:dev`

| # | Petición | Resultado esperado |
|---|---|---|
| C1 | `Invoke-WebRequest http://localhost:3001/api/facturas` | 200, 20 facturas, `total` 830, `X-Origen-Dato: postgres` |
| C2 | La misma petición otra vez antes de 60 s | `X-Origen-Dato: redis` y `X-Tiempo-Ms` menor |
| C3 | `/api/facturas/10248` | Solo la cabecera: `cliente` "Vins et alcools Chevalier", `flete` 32.38, sin `lineas` (las líneas: quickstart de 002) |
| C4 | `/api/facturas/99999` | 404 "Factura no encontrada" |
| C5 | `/api/facturas?tamano=0` y `/api/facturas/abc` | 400 |
| C6 | `/api/facturas?buscar=10248` | `total` 1 |
| C7 | `/api/facturas?buscar=%25` (un `%` literal) | 200 sin error (búsqueda literal) |
| C8 | `/api/facturas/salud` | 200, `entorno: host`, `redis.ok` y `postgres.ok` en `true`, `facturas` 830 |
| C9 | `cd docker-host; docker compose stop redis` y repetir C1 | 200 con `postgres`; en `/salud`, `redis.ok: false`. Luego `docker compose start redis` |

Comando útil para ver las cabeceras:

```powershell
$r = Invoke-WebRequest http://localhost:3001/api/facturas; $r.Headers['X-Origen-Dato']; $r.Headers['X-Tiempo-Ms']
```

## D. Frontend contra el servicio (Paso 6)

Requiere los **dos** microservicios encendidos (`facturas-service` en 3001 y `detalle-facturas-service` en 3002,
ver el quickstart de 002). `frontend/.env.local` (copiado de `.env.example`):
`VITE_API_FACTURAS_URL=http://localhost:3001/api` y `VITE_API_DETALLE_URL=http://localhost:3002/api`. Reiniciar
`npm run dev`.

| Verificar | Resultado esperado |
|---|---|
| Franja | Los dos servicios, Redis y PostgreSQL en verde, entorno "host" |
| Tabla | 20 facturas, total 830, insignia "PostgreSQL" |
| "Recargar" de la tabla | Insignia "Redis", menos ms |
| Buscar "10248" + Enter | 1 resultado. Al abrirla: cabecera y 3 líneas, total 440.00, con dos insignias ("Cabecera" y "Líneas") |
| Abrir la 10248 dos veces o usar "Recargar" del panel | Las dos insignias pasan de PostgreSQL a Redis |
| Detener solo `detalle-facturas-service` | El panel sigue mostrando la cabecera y un error solo en las líneas |
| Detener Redis | La franja pasa a rojo en Redis en menos de 10 s; la tabla sigue cargando |
| Consola del navegador | Sin nombres de clientes |
