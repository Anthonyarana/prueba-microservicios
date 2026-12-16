# Especificación de la funcionalidad: Consulta de facturas de Northwind

**Rama de la funcionalidad**: `001-consulta-facturas` (se trabaja en `main`; Spec Kit no crea ramas)

**Creada**: 2026-12-11

**Estado**: Borrador

> **Enmienda por [003-comunicacion-microservicios](../003-comunicacion-microservicios/spec.md)** (constitución 3.0.0, principio X): los dos microservicios
> **sí se comunican**. `GET /api/facturas/:id` ya no devuelve solo la cabecera: `facturas-service` pide las líneas a
> `detalle-facturas-service` por HTTP dentro de la VM 1 y devuelve la factura completa; si el detalle falla, responde
> la cabecera y el motivo. El frontend hace una sola petición por factura. Lo que aquí dice "no se llaman entre sí" o
> "la interfaz junta cabecera y líneas" queda sustituido por 003.

**Entrada**: Descripción del usuario: "Consulta de facturas de Northwind (Entregable 1: todo en el host). El usuario
ve una tabla con las facturas (orders): número de orden, fecha, cliente, país de envío, flete y total. La tabla
está paginada de 20 en 20, se ordena de la más reciente a la más antigua y permite buscar por nombre de cliente o
número de orden. Al elegir una factura ve su detalle (order_details): producto, precio unitario, cantidad,
descuento y subtotal, con el total. Para demostrar el comportamiento entre componentes, cada consulta indica si los
datos vinieron de la caché o de la base de datos y cuánto tardó, hay un botón para recargar, y una franja muestra
si cada componente (API, caché, base de datos) está respondiendo. Solo lectura: no se crean ni modifican facturas.
Alcance de este entregable: todo corre en el host; el despliegue en las 3 VMs queda fuera de alcance y se hará en
una entrega posterior sin cambiar código."

## Aclaraciones

### Sesión 2026-12-11

- P: ¿Cuándo debe ejecutarse la búsqueda de facturas? → R: Al pulsar Enter o el botón "Buscar" (no mientras
  se escribe).
- P: ¿Dónde se muestra el detalle de la factura elegida? → R: En un panel lateral a la derecha de la tabla;
  la tabla sigue visible.
- P: ¿Qué recarga el botón "Recargar" y qué pasa al volver a abrir una factura ya vista? → R: Hay un "Recargar" en
  la tabla y otro en el panel de detalle; cada apertura o recarga hace una petición real al servicio, sin memoria
  en el navegador.

## Enmiendas

### 2026-12-15: separación en dos microservicios (constitución 2.0.0)

El enunciado pide **dos microservicios** que no se llamen entre sí. Por eso el detalle de la factura se reparte:

- `facturas-service` (esta funcionalidad) da el **listado** y la **cabecera** de la factura (`orders`).
- `detalle-facturas-service` da las **líneas** y el total de líneas (`order_details`). Se especifica en
  [`specs/002-detalle-facturas/`](../002-detalle-facturas/spec.md).

La interfaz pide la cabecera y las líneas a la vez y las junta en el panel lateral, con una insignia de origen
para cada una. La Historia 2, FR-006 y FR-009 se leen con esta división. Las demás historias no cambian.

## Escenarios de usuario y pruebas *(obligatorio)*

### Historia de usuario 1 - Ver el listado de facturas (Prioridad: P1)

Quien usa el sistema abre la página y ve una tabla con las facturas de Northwind: número de orden, fecha, cliente,
país de envío, flete y total. Ve 20 por página, de la más reciente a la más antigua, y sabe cuántas facturas hay
en total. Puede pasar de una página a otra.

**Por qué esta prioridad**: es lo que pide el docente ("el frontend muestra los datos en una tabla"). Sin esto no
hay entregable.

**Prueba independiente**: abrir la página con la base cargada. Se ven 20 facturas, el total indica 830 y al ir a
la página siguiente aparecen las 20 siguientes, sin repetir.

**Escenarios de aceptación**:

1. **Dado** que la base tiene 830 facturas, **cuando** se abre la página, **entonces** se ven las 20 más recientes
   y el indicador de total muestra 830.
2. **Dado** que se está en la página 1, **cuando** se pasa a la página 2, **entonces** se ven las facturas 21 a 40
   en el mismo orden (de la fecha más reciente a la más antigua y, si la fecha coincide, de mayor a menor número).
3. **Dado** el listado, **cuando** se mira cualquier fila, **entonces** los montos tienen 2 decimales con separador
   de miles y la fecha tiene el formato dd/mm/aaaa.

---

### Historia de usuario 2 - Ver el detalle de una factura (Prioridad: P1)

Al elegir una factura de la tabla, se ve su detalle: los datos de cabecera (número, fecha, cliente, destino) y sus
líneas, con producto, precio unitario, cantidad, descuento (%) y subtotal. Debajo aparecen el total de las líneas
y el flete por separado.

**Por qué esta prioridad**: el enunciado pide "factura y detalle de factura". Es la segunda mitad obligatoria.

**Prueba independiente**: elegir la factura 10248. Se ven 3 líneas y un total de 440.00.

**Escenarios de aceptación**:

1. **Dado** el listado, **cuando** se elige la factura 10248, **entonces** se ven sus 3 líneas y el total de las
   líneas es 440.00.
2. **Dado** una línea con descuento guardado como 0.15, **cuando** se muestra, **entonces** el descuento se ve como
   15 % y el subtotal es precio × cantidad × (1 − descuento) con 2 decimales.
3. **Dado** que se pide una factura que no existe (por ejemplo, 99999), **cuando** se consulta, **entonces** el
   sistema dice "Factura no encontrada" en lugar de un error genérico.

---

### Historia de usuario 3 - Buscar facturas (Prioridad: P2)

Se escribe un texto en el buscador y la tabla muestra solo las facturas cuyo cliente contiene ese texto (sin
distinguir mayúsculas) o cuyo número de orden es exactamente ese texto. La paginación y el total se refieren al
resultado filtrado.

**Por qué esta prioridad**: facilita la demostración y la revisión, pero el listado ya tiene valor sin búsqueda.

**Prueba independiente**: buscar "10248" devuelve una sola factura; buscar un fragmento del nombre de un cliente
devuelve solo facturas de ese cliente; borrar el texto devuelve las 830.

**Escenarios de aceptación**:

1. **Dado** el listado completo, **cuando** se busca "10248", **entonces** aparece solo la factura 10248 y el total
   es 1.
2. **Dado** el listado completo, **cuando** se busca una parte del nombre de un cliente en minúsculas,
   **entonces** aparecen solo las facturas de los clientes cuyo nombre lo contiene, en el orden habitual.
3. **Dado** una búsqueda sin resultados, **cuando** termina, **entonces** se muestra "No hay facturas que coincidan"
   y no se ve un error.
4. **Dado** una búsqueda activa, **cuando** se vacía el buscador, **entonces** vuelve el listado completo en la
   página 1.

---

### Historia de usuario 4 - Ver de dónde vino el dato y cuánto tardó (Prioridad: P2)

Sobre la tabla, y también en el detalle, una insignia indica si los datos vinieron de la **caché** o de la
**base de datos**, junto con el tiempo de respuesta en milisegundos. Un botón "Recargar" repite la consulta: la
primera vez (o cuando la caché expiró) el dato viene de la base de datos y, si se repite dentro del tiempo de vida
de la caché, viene de la caché y tarda menos.

**Por qué esta prioridad**: es el centro de la demostración de la arquitectura. Depende de que existan el listado
y el detalle.

**Prueba independiente**: con la caché vacía, cargar la tabla muestra "Base de datos". Pulsar "Recargar" enseguida
muestra "Caché" con menos milisegundos. Lo mismo ocurre al abrir dos veces la factura 10248 o al pulsar
"Recargar" en su panel de detalle.

**Escenarios de aceptación**:

1. **Dado** que la caché no tiene la página 1, **cuando** se carga la tabla, **entonces** la insignia dice
   "PostgreSQL" (base de datos) y muestra el tiempo.
2. **Dado** que la página 1 se acaba de consultar, **cuando** se pulsa "Recargar" antes de que expire la caché,
   **entonces** la insignia dice "Redis" (caché) y el tiempo es menor.
3. **Dado** que pasó el tiempo de vida de la caché (60 s), **cuando** se recarga, **entonces** vuelve a decir
   "PostgreSQL".
4. **Dado** que la caché no responde, **cuando** se carga la tabla, **entonces** los datos se muestran igual, con
   la insignia "PostgreSQL", sin mensaje de error.

---

### Historia de usuario 5 - Franja de estado de los componentes (Prioridad: P3)

En la parte superior, una franja muestra en verde o rojo si responden la API, la caché y la base de datos, con su
tiempo de respuesta y el nombre del entorno (en este entregable, "host"). Se actualiza sola cada 5 segundos.

**Por qué esta prioridad**: completa la demostración (ver caer y volver la caché), pero el resto funciona sin ella.

**Prueba independiente**: con todo encendido la franja está en verde. Al detener la caché, en 5 a 10 segundos la
caché pasa a rojo mientras la tabla sigue cargando. Al encenderla vuelve a verde.

**Escenarios de aceptación**:

1. **Dado** que todo está encendido, **cuando** se abre la página, **entonces** API, caché y base de datos están en
   verde y el entorno dice "host".
2. **Dado** que se detiene la caché, **cuando** pasa la siguiente actualización, **entonces** la caché aparece en
   rojo y la API y la base de datos siguen en verde.
3. **Dado** que la API está apagada, **cuando** se abre la página, **entonces** la franja muestra la API en rojo y
   la tabla muestra "No se pudo conectar con el servicio".

---

### Casos límite

- La página pedida es mayor que el número de páginas: se devuelve una lista vacía con el total correcto y la
  interfaz no permite avanzar más allá de la última página.
- Parámetros inválidos (página 0, tamaño 0 o mayor que 100, número de factura no numérico): el servicio rechaza la
  petición como inválida (400) con un mensaje claro y no consulta la base de datos.
- Texto de búsqueda con caracteres especiales (`%`, `_`, comillas, `;`): se trata como texto literal, sin errores ni
  riesgo de inyección.
- Búsqueda vacía o solo con espacios: equivale a no buscar.
- Una factura inexistente o una búsqueda sin resultados no se guarda en caché.
- La base de datos no responde: el listado muestra un error en español y la franja marca la base de datos en rojo.
  La caché puede seguir sirviendo lo que ya tenía guardado.

## Requisitos *(obligatorio)*

### Requisitos funcionales

- **FR-001**: El sistema DEBE mostrar un listado de facturas con número de orden, fecha, cliente (nombre de la
  empresa), país de envío, flete y total de la factura.
- **FR-002**: El listado DEBE estar paginado (20 por defecto, máximo 100 por página) e informar el total de facturas
  que cumplen el filtro actual.
- **FR-003**: El listado DEBE ordenarse por fecha descendente y, a igual fecha, por número de orden descendente.
- **FR-004**: El usuario DEBE poder buscar por coincidencia parcial del nombre del cliente, sin distinguir
  mayúsculas, o por número de orden exacto. La búsqueda se ejecuta solo al pulsar Enter o el botón "Buscar"
  (una consulta por búsqueda, no una por tecla) y vuelve a la página 1.
- **FR-005**: El total de una factura DEBE calcularse como la suma de precio unitario × cantidad × (1 − descuento) de
  sus líneas, redondeado a 2 decimales. El flete se muestra por separado y no se suma a ese total.
- **FR-006**: Al elegir una factura (clic en su fila, que queda resaltada), el sistema DEBE mostrar en un panel
  lateral a la derecha de la tabla, sin ocultarla, su cabecera (número, fecha, fecha requerida, fecha de
  envío, cliente, nombre de envío, ciudad, país, flete) y sus líneas (producto, precio unitario, cantidad,
  descuento en %, subtotal), además del total de las líneas. *(Enmienda 2026-12-15: la cabecera la da
  `facturas-service` y las líneas `detalle-facturas-service`; ver 002.)*
- **FR-007**: Si la factura pedida no existe, el sistema DEBE responder "no encontrada" (404) y la interfaz DEBE
  mostrar un mensaje en español.
- **FR-008**: El sistema DEBE validar los parámetros (página ≥ 1, tamaño entre 1 y 100, número de factura entero
  positivo) y rechazar los inválidos (400) con un mensaje en español.
- **FR-009**: Cada respuesta de datos DEBE indicar su origen (caché o base de datos) y el tiempo empleado en
  milisegundos, y la interfaz DEBE mostrarlos en una insignia sobre el listado y sobre el detalle (en el
  detalle, una insignia para la cabecera y otra para las líneas, porque vienen de servicios distintos).
- **FR-010**: Las consultas repetidas dentro de 60 segundos (valor configurable) DEBEN servirse desde la caché; al
  expirar, DEBEN volver a consultarse en la base de datos.
- **FR-011**: Si la caché falla, el sistema DEBE seguir respondiendo desde la base de datos, sin error para el
  usuario.
- **FR-012**: La interfaz DEBE tener un botón "Recargar" en la tabla y otro en el panel de detalle; cada uno repite
  su consulta contra el servicio. Toda apertura de una factura (aunque ya se haya visto) y toda recarga DEBE hacer
  una petición real al servicio, sin reutilizar datos guardados en el navegador, para que la insignia refleje
  siempre el origen de esa petición.
- **FR-013**: El sistema DEBE ofrecer una consulta de salud con el nombre del entorno y el estado y tiempo de
  respuesta de la caché y de la base de datos. La interfaz DEBE mostrarla en una franja que se actualiza cada
  5 segundos.
- **FR-014**: El sistema DEBE ser de solo lectura: ninguna acción del usuario crea, modifica ni borra datos.
- **FR-015**: El sistema NO DEBE registrar en los logs ni en la consola del navegador nombres de clientes,
  direcciones ni el texto buscado.
- **FR-016**: La interfaz siempre consulta el servicio (sin datos de prueba locales). Si el servicio no responde,
  la tabla y el detalle DEBEN mostrar un mensaje de error claro con un botón "Reintentar", y la franja de estado
  DEBE marcar la API en rojo. (Antes: modo de datos de prueba del Paso 2, retirado al conectar el servicio.)
- **FR-017**: Todos los textos de la interfaz y los mensajes de error DEBEN estar en español.

### Entidades clave

- **Factura (resumen)**: una orden de Northwind vista en el listado. Tiene número de orden, fecha, identificador y
  nombre del cliente, país de envío, flete y total calculado.
- **Factura (detalle)**: la cabecera completa de una orden (fechas de pedido, requerida y de envío, cliente, nombre,
  ciudad y país de envío, flete) más sus líneas y el total de las líneas.
- **Línea de factura**: un producto dentro de una orden. Tiene producto, precio unitario, cantidad, descuento
  (fracción de 0 a 1) y subtotal calculado.
- **Respuesta con origen**: cualquier dato devuelto, acompañado de su origen (caché o base de datos) y del tiempo en
  milisegundos.
- **Estado de salud**: nombre del servicio, entorno, y para la caché y la base de datos: si responde, tiempo de
  respuesta y destino al que se conecta (sin credenciales). Para la base de datos incluye además el número de
  facturas.

## Criterios de éxito *(obligatorio)*

### Resultados medibles

- **SC-001**: Al abrir la página se ven las 20 facturas más recientes y el total de 830 en menos de 2 segundos con
  la caché vacía.
- **SC-002**: La factura 10248 muestra exactamente 3 líneas y un total de 440.00. El 100 % de los totales del
  listado coincide con la suma de sus líneas.
- **SC-003**: Una consulta repetida dentro del tiempo de vida de la caché indica "caché" y tarda menos que la
  primera, en al menos 9 de cada 10 intentos.
- **SC-004**: Con la caché detenida, el 100 % de las consultas del listado y del detalle se siguen respondiendo, y la
  franja marca la caché en rojo en menos de 10 segundos.
- **SC-005**: El 100 % de los parámetros inválidos y de las facturas inexistentes produce un mensaje claro en
  español y nunca un error genérico.
- **SC-006**: Una persona sin conocimiento previo puede, en menos de 1 minuto, encontrar una factura por número,
  abrir su detalle y decir de dónde vino el dato.
- **SC-007**: El mismo código sirve después en las VMs cambiando solo la configuración, sin tocar el código
  (se verifica en la entrega posterior).

## Supuestos

- **Alcance del Entregable 1**: todo corre en el host Windows (interfaz en modo desarrollo; caché y base de datos en
  contenedores locales; servicio en modo desarrollo). El despliegue en las 3 VMs, el gateway y el firewall quedan
  fuera de alcance y se harán en una entrega posterior.
- En este entregable la franja de estado muestra API, caché y base de datos con el entorno "host". El estado del
  gateway solo se añade en la fase VMs.
- Los datos son la base Northwind estándar (830 órdenes y 2155 líneas), cargada sin modificaciones.
- Hay un solo tipo de usuario (quien hace la demostración), sin inicio de sesión ni permisos.
- La interfaz se usa en un navegador de escritorio. El diseño para móviles no es prioridad.
- La caché guarda cada página del listado por combinación de página, tamaño y búsqueda, y cada factura por su
  número, con un tiempo de vida de 60 segundos.
- El listado no permite ordenar por otras columnas ni filtrar por fecha o país: no se pidió.
- Los criterios de evaluación del docente aún no están en `docs/enunciado-docente.md`. Si al recibirlos piden algo
  más, se enmendará esta especificación.
