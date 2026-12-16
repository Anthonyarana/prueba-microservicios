# Especificación de la funcionalidad: Detalle de facturas de Northwind (microservicio 2)

**Rama de la funcionalidad**: `002-detalle-facturas` (se trabaja en `main`; Spec Kit no crea ramas)

**Creada**: 2026-12-15

**Estado**: Implementada (documentada después de construirla, a partir del código y de la constitución 2.0.0)

> **Enmienda por [003-comunicacion-microservicios](../003-comunicacion-microservicios/spec.md)** (constitución 3.0.0, principio X): el docente confirmó que los
> microservicios **deben comunicarse**. `detalle-facturas-service` pasa a ser llamado por `facturas-service` (además
> de por `curl`; el navegador solo le pide la salud) y su contrato no cambia. Sigue sin llamar a nadie (FR-010 se
> mantiene). La historia 2 ("sin que los servicios se llamen"), la respuesta de la sesión de aclaración y SC-006
> quedan sustituidas por 003: ahora es `facturas-service` quien junta cabecera y líneas.

**Entrada**: Descripción del usuario: "El enunciado pide dos microservicios que no se llamen entre sí. Crear
`detalle-facturas-service`, un segundo microservicio de solo lectura que devuelve las líneas de detalle de una
factura (order_details): producto, precio unitario, cantidad, descuento y subtotal, con el total de las líneas.
`facturas-service` se queda con el listado y la cabecera (orders). El frontend pide la cabecera a uno y las líneas
al otro a la vez y las junta en el panel de detalle. Igual que el primero: caché en Redis con su propio prefijo,
cabeceras de demostración (origen del dato y tiempo) y una ruta de salud. En la VM 1, el gateway Nginx reparte
las peticiones a cada servicio según la ruta."

**Relación con otras funcionalidades**: completa a [`001-consulta-facturas`](../001-consulta-facturas/spec.md).
La Historia 2 de 001 ("Ver el detalle de una factura") se cumple ahora entre los dos microservicios.

## Aclaraciones

### Sesión 2026-12-15

- P: ¿Puede `detalle-facturas-service` pedir la cabecera a `facturas-service` para devolver la factura completa?
  → R: No. El enunciado prohíbe las llamadas entre microservicios. El frontend junta las dos respuestas.
- P: ¿Cómo sabe el servicio que una factura no existe, si no lee `orders`? → R: Si la factura no tiene líneas en
  `order_details`, se responde 404 "Detalle de factura no encontrado". En Northwind toda orden tiene al menos una
  línea.
- P: ¿Comparten caché los dos servicios? → R: Usan el mismo Redis, pero cada uno con su prefijo (`fact:` y
  `detfact:`). Ninguno lee las claves del otro.
- P: ¿Qué pasa en la pantalla si uno de los dos servicios no responde? → R: El panel muestra lo que dio el otro y
  un error solo en la parte que falló, con su propio botón para reintentar.

## Escenarios de usuario y pruebas *(obligatorio)*

### Historia de usuario 1 - Ver las líneas de una factura (Prioridad: P1)

Al elegir una factura, el panel de detalle muestra sus líneas: producto, precio unitario, cantidad, descuento (%)
y subtotal, y debajo el total de las líneas. Estas líneas vienen del segundo microservicio, a la vez que la
cabecera viene del primero.

**Por qué esta prioridad**: el enunciado pide "detalle de factura" y dos microservicios. Sin esto no hay segundo
microservicio.

**Prueba independiente**: pedir directamente al servicio el detalle de la factura 10248, sin el frontend ni el
otro microservicio. Devuelve 3 líneas y un total de 440.00.

**Escenarios de aceptación**:

1. **Dado** que la factura 10248 existe, **cuando** se pide su detalle, **entonces** se reciben 3 líneas
   (productos 11, 42 y 72), ordenadas por producto, y el total de las líneas es 440.00.
2. **Dado** una línea con descuento guardado como 0.15, **cuando** se devuelve, **entonces** el descuento llega como
   fracción (0.15), la interfaz lo muestra como 15 % y el subtotal es precio × cantidad × (1 − descuento) con
   2 decimales (factura 10250: total 1552.60).
3. **Dado** que se pide una factura que no existe (99999), **cuando** se consulta, **entonces** el servicio responde
   "Detalle de factura no encontrado" (404) y la interfaz muestra un mensaje en español.
4. **Dado** un número de factura inválido (`abc`, `0`, `-1`), **cuando** se consulta, **entonces** el servicio lo
   rechaza (400) sin consultar la base de datos.

---

### Historia de usuario 2 - Juntar cabecera y líneas sin que los servicios se llamen (Prioridad: P1)

El panel de detalle pide a la vez la cabecera (microservicio 1) y las líneas (microservicio 2) y las muestra
juntas. Cada parte tiene su propia insignia de origen y tiempo. Si un servicio falla, la otra parte se sigue
viendo.

**Por qué esta prioridad**: demuestra la regla del enunciado (sin llamadas entre microservicios) y que cada
servicio falla por separado.

**Prueba independiente**: abrir la factura 10248 y comprobar en la pestaña Red del navegador dos peticiones
simultáneas, una a `/api/facturas/10248` y otra a `/api/detalle-facturas/10248`. En los logs de los servicios no
hay ninguna petición de uno al otro.

**Escenarios de aceptación**:

1. **Dado** que los dos servicios están encendidos, **cuando** se abre la factura 10248, **entonces** se ven la
   cabecera y las 3 líneas, con dos insignias: "Cabecera" y "Líneas".
2. **Dado** que `detalle-facturas-service` está apagado, **cuando** se abre una factura, **entonces** se ve la
   cabecera y, en lugar de las líneas, un error en español con "Reintentar".
3. **Dado** que `facturas-service` está apagado, **cuando** se abre una factura desde un listado ya cargado,
   **entonces** se ven las líneas y su total, y un error solo en la cabecera.

---

### Historia de usuario 3 - Ver de dónde vinieron las líneas y cuánto tardaron (Prioridad: P2)

La insignia "Líneas" indica si las líneas vinieron de la caché o de la base de datos, y en cuántos milisegundos.
Al repetir la consulta dentro del tiempo de vida de la caché, vienen de la caché y tardan menos. Si la caché no
responde, las líneas se siguen mostrando desde la base de datos.

**Por qué esta prioridad**: es el centro de la demostración, pero las líneas ya tienen valor sin ella.

**Prueba independiente**: con la caché vacía, pedir dos veces el detalle de la 10248: la primera dice
"postgres" y la segunda "redis" con menos milisegundos.

**Escenarios de aceptación**:

1. **Dado** que la caché no tiene el detalle de la 10248, **cuando** se pide, **entonces** el origen es la base de
   datos ("PostgreSQL") y se informa el tiempo.
2. **Dado** que se acaba de pedir, **cuando** se pide otra vez antes de 60 s, **entonces** el origen es la caché
   ("Redis") y el tiempo es menor.
3. **Dado** que la caché está detenida, **cuando** se pide el detalle, **entonces** se responde igual desde la base
   de datos, sin error para el usuario.

---

### Historia de usuario 4 - Salud del segundo microservicio (Prioridad: P3)

El servicio ofrece su propia consulta de salud: nombre del servicio, entorno y, para la caché y la base de datos,
si responden, su tiempo y a qué destino se conectan. La franja de estado del frontend la consulta cada 5 segundos
y muestra este servicio por separado del primero.

**Por qué esta prioridad**: completa la franja de estado, pero el detalle funciona sin ella.

**Prueba independiente**: pedir la salud del servicio con todo encendido: caché y base de datos en `ok` y el
número de líneas de detalle (2155). Detener la caché y repetir: la caché aparece como caída.

**Escenarios de aceptación**:

1. **Dado** que todo está encendido, **cuando** se pide la salud, **entonces** responde con `servicio`
   "detalle-facturas-service", `entorno` "host" y 2155 líneas.
2. **Dado** que la caché está detenida, **cuando** se pide la salud, **entonces** la caché aparece caída y la base
   de datos sigue en `ok`.
3. **Dado** cualquier estado, **cuando** se pide la salud, **entonces** el destino de cada componente nunca incluye
   usuario ni contraseña.

---

### Casos límite

- `id` no numérico, cero, negativo o mayor que el máximo de un entero de PostgreSQL (2147483647): 400 con
  "id debe ser un entero positivo", sin consultar la base de datos.
- Factura inexistente: 404 y no se guarda en caché (si se carga después, aparece sin esperar al TTL).
- La ruta de salud (`/salud`) no debe confundirse con un número de factura: siempre responde 200, nunca 400.
- La caché se cae a mitad de la demostración: se responde desde la base de datos y se registra una sola
  advertencia por caída, sin claves ni datos de clientes.
- La base de datos no responde: el detalle devuelve un error y la franja marca la base de datos en rojo; la caché
  puede seguir sirviendo lo que ya tenía guardado.

## Requisitos *(obligatorio)*

### Requisitos funcionales

- **FR-001**: El servicio DEBE devolver, para un número de factura, sus líneas con: código y nombre del producto,
  precio unitario, cantidad, descuento (fracción de 0 a 1) y subtotal.
- **FR-002**: Las líneas DEBEN ir ordenadas por código de producto.
- **FR-003**: El subtotal de cada línea DEBE ser precio unitario × cantidad × (1 − descuento), redondeado a
  2 decimales, y el total de las líneas la suma de los subtotales con 2 decimales. El flete NO se incluye
  (lo da el primer servicio en la cabecera).
- **FR-004**: Si la factura no tiene líneas, el servicio DEBE responder 404 "Detalle de factura no encontrado".
- **FR-005**: El servicio DEBE validar el número de factura (entero positivo que quepa en un entero de
  PostgreSQL) y rechazar los inválidos (400) con un mensaje en español.
- **FR-006**: Cada respuesta de datos DEBE indicar su origen (caché o base de datos) y el tiempo en milisegundos.
- **FR-007**: Las consultas repetidas dentro de 60 segundos (valor configurable) DEBEN servirse desde la caché, con
  un espacio de claves propio que no se mezcle con el del primer servicio.
- **FR-008**: Si la caché falla, el servicio DEBE seguir respondiendo desde la base de datos, sin error para el
  usuario. Los 404 y los resultados vacíos no se guardan en caché.
- **FR-009**: El servicio DEBE ofrecer una consulta de salud con su nombre, el entorno y el estado, tiempo y
  destino (sin credenciales) de la caché y de la base de datos, con el número de líneas de detalle.
- **FR-010**: El servicio NO DEBE llamar al primer microservicio ni leer sus claves de caché.
- **FR-011**: El frontend DEBE pedir la cabecera y las líneas a la vez, mostrar una insignia de origen por cada una
  y un error independiente si una de las dos falla.
- **FR-012**: El servicio DEBE ser de solo lectura y NO DEBE registrar en logs datos de clientes ni claves de caché.
- **FR-013**: En la fase VMs, el servicio DEBE ser accesible solo a través del gateway de la VM 1 (ruta
  `/api/detalle-facturas`), no directamente desde fuera de la VM.
- **FR-014**: Todos los mensajes de error DEBEN estar en español.

### Entidades clave

- **Línea de factura**: un producto dentro de una orden: código y nombre del producto, precio unitario, cantidad,
  descuento (fracción de 0 a 1) y subtotal calculado.
- **Líneas de una factura**: número de orden, lista de líneas y total de las líneas.
- **Respuesta con origen**: los datos devueltos, con su origen (caché o base de datos) y el tiempo en ms.
- **Estado de salud del servicio**: nombre del servicio, entorno y, para la caché y la base de datos: si responde,
  tiempo y destino. Para la base de datos, además, el número de líneas de detalle.

## Criterios de éxito *(obligatorio)*

### Resultados medibles

- **SC-001**: La factura 10248 devuelve exactamente 3 líneas y un total de 440.00; la 10250, un total de 1552.60.
- **SC-002**: El 100 % de los totales de línea del servicio coincide con el total que muestra el listado del primer
  servicio para la misma factura.
- **SC-003**: Una consulta repetida dentro del tiempo de vida de la caché indica "caché" y tarda menos que la
  primera, en al menos 9 de cada 10 intentos.
- **SC-004**: Con la caché detenida, el 100 % de las consultas de detalle se siguen respondiendo.
- **SC-005**: Con uno de los dos servicios apagado, el panel de detalle sigue mostrando la parte del otro en el
  100 % de los casos.
- **SC-006**: Ni el código ni los logs muestran llamadas de un microservicio al otro (se verifica en la revisión y
  con los logs del gateway).
- **SC-007**: El mismo código sirve en el host y en la VM 1 (con Docker o sin Docker) cambiando solo la
  configuración.

## Supuestos

- Los datos son la base Northwind estándar (830 órdenes y 2155 líneas), sin modificaciones. Toda orden tiene al
  menos una línea, así que "sin líneas" equivale a "la factura no existe".
- En el host, el servicio corre en el puerto 3002 con su propio archivo `.env`; en la VM 1 lee el mismo
  `backend/.env` que el primer servicio.
- La caché guarda el detalle de cada factura por su número, con un tiempo de vida de 60 segundos.
- No hay endpoints de listado de líneas ni búsqueda por producto: no se pidieron.
- Hay un solo tipo de usuario (quien hace la demostración), sin inicio de sesión.
