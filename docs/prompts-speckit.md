# Prompts de Spec Kit, en orden

Se escriben dentro de Claude Code (`claude`), abierto en la raíz del proyecto.

**Nombre de los comandos:** las versiones recientes de Spec Kit los instalan con guion (`/speckit-specify`);
las anteriores con punto (`/speckit.specify`). Escribe `/speckit` y usa la forma que aparezca.

`@ruta/archivo` hace que Claude lea ese archivo.

---

## 0. Arranque (una sola vez)

```
Lee @CLAUDE.md, @PLAN.md, @docs/arquitectura.md y @docs/enunciado-docente.md, y los CLAUDE.md de
frontend/, backend/facturas-service/, docker-host/, backend/, redis/ y postgres/.
No escribas código todavía. Resume en una tabla qué hace cada máquina, qué carpeta le corresponde y qué
pide el docente, y lista dudas o contradicciones.
```

## 1. Constitución (una sola vez)

```
/speckit-constitution Crea la constitución de este proyecto académico a partir de @CLAUDE.md y
@docs/arquitectura.md. Principios: arquitectura fija de 4 máquinas (host con React; VM 1 192.168.56.10 con
Nginx y facturas-service en Docker; VM 2 192.168.56.11 con Redis; VM 3 192.168.56.12 con PostgreSQL y
Northwind); primero se desarrolla y prueba en el host con docker-host y después se despliega a las VMs sin
cambiar código, solo variables de entorno; el microservicio es de solo lectura (SELECT parametrizado sobre
orders y order_details con el usuario nw_lector); el frontend solo habla con la API; Redis es caché con
prefijo fact: y TTL, y si falla se responde desde PostgreSQL; cabeceras X-Origen-Dato y X-Tiempo-Ms y
endpoint /salud; configuración por variables de entorno; sin datos de clientes en logs; TypeScript estricto
con controlador/servicio/repositorio/dto; pruebas por historia; simplicidad (sin login ni ORM);
documentación en español.
```

## 2. Feature 001: consulta de facturas

### specify (qué y por qué)

```
/speckit-specify Consulta de facturas de Northwind. El usuario ve una tabla con las facturas (orders):
número de orden, fecha, cliente, país de envío, flete y total. La tabla está paginada de 20 en 20, se
ordena de la más reciente a la más antigua y permite buscar por nombre de cliente o número de orden. Al
elegir una factura ve su detalle (order_details): producto, precio unitario, cantidad, descuento y subtotal,
con el total. Para demostrar el comportamiento entre máquinas, cada consulta indica si los datos vinieron
de la caché o de la base de datos y cuánto tardó, hay un botón para recargar, y una franja muestra si cada
máquina (API, caché, base de datos) está respondiendo. Solo lectura: no se crean ni modifican facturas.
Considera @docs/enunciado-docente.md.
```

### clarify

```
/speckit-clarify
```

### plan (cómo)

```
/speckit-plan Implementa en backend/facturas-service (NestJS, pg, ioredis) y en frontend/ (React + Vite +
TanStack Query + Tailwind), siguiendo exactamente @backend/facturas-service/CLAUDE.md, @frontend/CLAUDE.md
y la skill endpoint-cache-aside. Las consultas SQL de referencia están en el CLAUDE.md del servicio.
Desarrollo y pruebas contra @docker-host/docker-compose.yml (Postgres con Northwind y Redis en Docker
Desktop). Despliegue posterior con @backend/docker-compose.yml detrás de @backend/nginx.conf.
```

### tasks y analyze

```
/speckit-tasks
```

```
/speckit-analyze
```

### implement (por partes, en el orden de `PLAN.md`)

Paso 2 de `PLAN.md` (frontend con datos de prueba):

```
/speckit-implement Implementa solo las tareas del frontend usando datos de prueba
(VITE_USAR_DATOS_PRUEBA=true), según @frontend/CLAUDE.md. Al terminar ejecuta npm run build en frontend/,
dime cómo verlo en http://localhost:5173 y detente.
```

Paso 5 de `PLAN.md` (backend, con docker-host ya corriendo):

```
/speckit-implement Implementa ahora solo las tareas del backend en backend/facturas-service. Al terminar ejecuta
npm run build y npm test, prueba con Invoke-RestMethod http://localhost:3001/api/facturas, muéstrame el resultado
y las cabeceras X-Origen-Dato y X-Tiempo-Ms, y detente.
```

Si tu versión tiene `/speckit-converge`, ejecútalo después de implementar.

## 3. Pasar a las VMs

Ver los Pasos 7 y 8 de `PLAN.md`: se sube a GitHub y cada VM hace `git clone` y usa solo su carpeta (`backend/`, `redis/`, `postgres/`).

## 4. Cuando algo cambie

- Cambio de lo que hace el sistema → `/speckit-specify` o `/speckit-clarify` sobre la feature, luego `plan`, `tasks`, `implement`.
- Cambio técnico pequeño → pídelo directo a Claude mencionando el archivo con `@`.
- Cambio de reglas generales → `CLAUDE.md` o `/speckit-constitution`.
