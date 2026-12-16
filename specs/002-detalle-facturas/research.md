# Investigación (Fase 0): Detalle de facturas de Northwind (microservicio 2)

Cada decisión resuelve una duda técnica del plan. Formato: Decisión / Razón / Alternativas descartadas.
Las decisiones comunes con el primer servicio (versiones, carga de `.env`, tipos de `pg`, Redis con degradación
rápida, frontend sin caché del navegador) están en [`001/research.md`](../001-consulta-facturas/research.md) y se
reutilizan sin cambios.

## 1. Dónde partir la factura entre los dos servicios

- **Decisión**: `facturas-service` lee `orders` (listado y cabecera) y `detalle-facturas-service` lee
  `order_details` (líneas y total). El listado de `facturas-service` sigue calculando el total de cada factura con
  `order_details`, porque es un `SELECT` agregado de solo lectura y evita que el listado dependa del otro servicio.
- **Razón**: es la división natural de Northwind (cabecera y detalle) y la que nombra el enunciado ("factura y
  detalle de factura"). Cada servicio queda pequeño y se explica en una frase.
- **Alternativas descartadas**: que el listado pida los totales a `detalle-facturas-service` (sería una llamada
  entre microservicios, prohibida) y separar por cliente o por producto (no corresponde con lo que pide el
  enunciado).

## 2. Sin llamadas entre microservicios: el frontend junta los datos

> **Sustituida** por la decisión 1 de [003/research.md](../003-comunicacion-microservicios/research.md):
> `facturas-service` pide las líneas a `detalle-facturas-service` por HTTP (fetch de Node, límite de 2 s,
> degradación) y el frontend hace una sola petición. Se conserva como historia.

- **Decisión**: `DetalleFactura.tsx` lanza dos `useQuery` a la vez (`['factura-cabecera', id, apertura]` y
  `['factura-lineas', id, apertura]`) y pinta cada parte cuando llega. Cada una tiene su insignia y su error.
- **Razón**: cumple el principio X de la constitución y muestra en la demostración que los servicios son
  independientes: se puede apagar uno y el otro sigue respondiendo.
- **Alternativas descartadas**: un endpoint "compositor" en el gateway (Nginx no compone JSON; habría que añadir
  otro servicio) y que un servicio llame al otro (prohibido por el enunciado).

## 3. Cómo detectar una factura inexistente sin leer `orders`

- **Decisión**: si `SQL_LINEAS` no devuelve filas, el cargador devuelve `null`, no se guarda en caché y el
  servicio responde 404 "Detalle de factura no encontrado".
- **Razón**: en Northwind toda orden tiene al menos una línea; consultar `orders` desde este servicio rompería la
  separación de tablas del principio III.
- **Alternativas descartadas**: devolver 200 con `lineas: []` (la interfaz no podría distinguir "no existe" de
  "sin líneas") y consultar `orders` (tabla del otro servicio).

## 4. Prefijo de caché propio

- **Decisión**: clave `detfact:item:{id}`, con el mismo TTL (`CACHE_TTL_SEGUNDOS`, 60 s) y el mismo
  `cache.service.ts` (copiado, no compartido).
- **Razón**: los dos servicios usan el mismo Redis de la VM 2; con prefijos distintos se ve en `redis-cli` qué
  clave es de quién y ninguno pisa al otro.
- **Alternativas descartadas**: una librería común entre los dos servicios (acopla los despliegues y el enunciado
  pide servicios independientes) y bases de Redis distintas (`SELECT 1`), que complican la demostración.

## 5. Subtotal y total: dónde se calculan

- **Decisión**: el subtotal de cada línea se calcula en SQL
  (`ROUND((unit_price * quantity * (1 - discount))::numeric, 2)`) y `totalLineas` en el servicio, sumando los
  subtotales y redondeando con `aDosDecimales`.
- **Razón**: el subtotal en SQL es el mismo cálculo que usa el listado de `facturas-service`, así los dos totales
  coinciden (SC-002). La suma en el servicio evita una segunda consulta.
- **Alternativas descartadas**: calcular todo en JavaScript con `real` (errores de coma flotante) o hacer otra
  consulta `SUM(...)` solo para el total.

## 6. Validación del id

- **Decisión**: `ParseIntPipe` con mensaje propio y una comprobación `id <= 0 || id > 2147483647` → 400
  "id debe ser un entero positivo". El parámetro se pasa como `$1::int`.
- **Razón**: un id fuera del rango de `int` haría fallar la consulta con 500; se rechaza antes de tocar la base.
- **Alternativas descartadas**: un DTO con `class-validator` para un único parámetro de ruta (más código para lo
  mismo).

## 7. `/salud` frente a `/:id`

- **Decisión**: `SaludModule` se importa en `AppModule` antes que `DetalleModule`, igual que en el primer servicio,
  y una prueba e2e comprueba que `GET /api/detalle-facturas/salud` responde 200 y no 400. La salud cuenta las filas
  de `order_details` (2155).
- **Razón**: NestJS registra las rutas en el orden de los módulos y Express 5 no admite regex en las rutas.
  Contar `order_details` demuestra que `nw_lector` puede leer la tabla de este servicio.
- **Alternativas descartadas**: contar `orders` (tabla del otro servicio).

## 8. Puerto y prefijo global

- **Decisión**: puerto 3002 en el host (`PORT`) y `setGlobalPrefix('api/detalle-facturas')`.
- **Razón**: en el host los dos servicios corren a la vez; en la VM 1 Nginx reparte por la ruta
  (`location /api/detalle-facturas`) sin reescribirla, así el contrato es igual en las dos fases.
- **Alternativas descartadas**: el mismo puerto con otro host (no posible en el host Windows) y reescribir rutas en
  Nginx (más difícil de explicar).

## 9. Despliegue en la VM 1

- **Decisión**: el servicio tiene su `Dockerfile` (multi-etapa sobre `node:lts-slim`) y su entrada en
  `backend/docker-compose.yml`, sin `ports` publicados: solo el gateway lo alcanza. En el modo sin Docker corre
  como unidad systemd (`backend/sin-docker/detalle-facturas-service.service`, `PORT=3002`,
`NOMBRE_ENTORNO=VM1-sin-docker`) y Nginx le pasa las peticiones a `127.0.0.1:3002`; `ufw` solo abre 22 y 80.
- **Razón**: el mismo código en los dos modos permite comparar Docker con procesos nativos sin tocar el servicio.
- **Alternativas descartadas**: abrir el 3002 en `ufw` (la constitución solo permite 22 y 80 en la VM 1).

## 10. Pruebas

- **Decisión**: Vitest + `supertest`, con `PostgresService` y `RedisService` simulados:
  - `test/cache.service.spec.ts`: hit, miss, `get` falla, `set` falla y vacío no se guarda.
  - `test/configuracion.spec.ts`: variable que falta, TTL inválido y `hostDeUrl` sin credenciales.
  - `test/detalle.repository.spec.ts`: `aDosDecimales` y el mapeo de una fila a `LineaFactura`.
  - `test/detalle.e2e-spec.ts`: 10248 → 3 líneas y 440, clave `detfact:item:10248` y segunda vez desde Redis,
    99999 → 404 sin caché, Redis caído → 200 desde postgres, `/salud` 200 sin credenciales y con Redis caído.
- **Razón**: mismas herramientas que el primer servicio (principio IX); las pruebas no necesitan Docker.
- **Alternativas descartadas**: Jest (el proyecto se migró a Vitest) y pruebas contra una base real (lentas y
  dependen de Docker Desktop).
