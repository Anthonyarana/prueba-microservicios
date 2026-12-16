# Especificación de la funcionalidad: Comunicación entre los dos microservicios

**Rama de la funcionalidad**: `003-comunicacion-microservicios` (se trabaja en `main`; Spec Kit no crea ramas)

**Creada**: 2026-12-15

**Estado**: Borrador (pendiente de plan, tareas e implementación)

**Entrada**: Descripción del usuario: "El docente pide que los 2 microservicios se comuniquen entre sí y que se
pueda explicar qué le pasa a uno cuando el otro falla. Al abrir una factura, el frontend pide la factura
completa a facturas-service en una sola petición; facturas-service obtiene la cabecera como hoy y además llama
a detalle-facturas-service dentro de la VM 1, sin pasar por Nginx, para obtener las líneas y el total. La
dependencia es en un solo sentido. Si el detalle está apagado, da error o tarda más de 2 s, facturas-service
responde igual con la cabecera e indica que las líneas no están disponibles y por qué. La comunicación debe
poder verse dentro de la VM 1 por SSH."

**Relación con otras funcionalidades**: enmienda [`001-consulta-facturas`](../001-consulta-facturas/spec.md)
(la consulta de una factura pasa de devolver solo la cabecera a devolver la factura completa) y
[`002-detalle-facturas`](../002-detalle-facturas/spec.md) (el detalle deja de juntarse en el navegador: ahora lo
pide `facturas-service`). Sigue la constitución 3.0.0, principio X "Comunicación controlada entre
microservicios".

## Escenarios de usuario y pruebas *(obligatorio)*

### Historia de usuario 1 - Abrir una factura completa con una sola petición (Prioridad: P1)

El usuario elige una factura en la tabla y ve su cabecera (fechas, cliente, destino y flete) y sus líneas
(producto, precio, cantidad, descuento, subtotal y total). El navegador hace una sola petición, a
`facturas-service`, y es este servicio el que le pide las líneas a `detalle-facturas-service`.

**Por qué esta prioridad**: es lo que pide el enunciado: que los dos microservicios se comuniquen. Sin esta
historia no hay comunicación que mostrar.

**Prueba independiente**: abrir la factura 10248 y comprobar en la pestaña Red del navegador una sola petición
(`/api/facturas/10248`) que trae cabecera y 3 líneas con total 440.00, y en el log de `facturas-service` una
llamada a `detalle-facturas-service` para la factura 10248.

**Escenarios de aceptación**:

1. **Dado** que los dos microservicios están encendidos, **cuando** el usuario abre la factura 10248, **entonces**
   ve la cabecera y las 3 líneas con total 440.00, y el navegador solo hizo una petición para esa factura.
2. **Dado** que los dos microservicios están encendidos, **cuando** se pide la factura 10248, **entonces**
   `facturas-service` llama exactamente una vez a `detalle-facturas-service` y `detalle-facturas-service` no
   llama a nadie.
3. **Dado** que se pide una factura que no existe (99999), **cuando** `facturas-service` no encuentra su
   cabecera, **entonces** responde "Factura no encontrada" y no llama a `detalle-facturas-service`.
4. **Dado** que se pide un número inválido (`abc`, `0`, `-1`), **cuando** llega la petición, **entonces** se
   responde "id debe ser un entero positivo" sin consultar la base ni llamar al otro servicio.

---

### Historia de usuario 2 - La factura se abre aunque falle el detalle (Prioridad: P1)

Si `detalle-facturas-service` está apagado, responde con un error o tarda demasiado, el usuario igualmente ve la
cabecera de la factura. En la zona de las líneas aparece un aviso que dice que no están disponibles y por qué,
con un botón para reintentar.

**Por qué esta prioridad**: es la pregunta del docente: qué le pasa a un microservicio cuando el otro falla.
Además evita que un fallo del detalle tumbe también a facturas (fallo en cascada).

**Prueba independiente**: con `detalle-facturas-service` parado, abrir la factura 10248: la cabecera aparece, el
aviso dice "El servicio de detalle no responde (apagado o inaccesible)", y el listado sigue funcionando.

**Escenarios de aceptación**:

1. **Dado** que `detalle-facturas-service` está apagado, **cuando** se abre una factura, **entonces** la
   cabecera aparece al instante y las líneas muestran el aviso "El servicio de detalle no responde (apagado o inaccesible)" (motivo `inaccesible`).
2. **Dado** que `detalle-facturas-service` está vivo pero no contesta (colgado), **cuando** se abre una
   factura, **entonces** la respuesta llega en no más de 2 s (más el tiempo de la cabecera) con la cabecera y
   el aviso "El servicio de detalle tardó más de 2000 ms" (motivo `tiempo-agotado`).
3. **Dado** que `detalle-facturas-service` responde con un error, **cuando** se abre una factura, **entonces**
   se muestra la cabecera con el aviso "El servicio de detalle respondió con un error" (motivo `error`).
4. **Dado** que el aviso está en pantalla, **cuando** el detalle vuelve y el usuario pulsa "Reintentar",
   **entonces** la factura se muestra completa.
5. **Dado** que `detalle-facturas-service` está apagado, **cuando** el usuario navega por el listado,
   **entonces** el listado y sus totales funcionan igual que antes, porque no dependen del otro servicio.

---

### Historia de usuario 3 - Ver la comunicación en pantalla y dentro de la VM 1 (Prioridad: P2)

En el detalle, el usuario ve de dónde vino cada parte (caché o base de datos) y cuánto tardó: la cabecera, las
líneas y la llamada entre los dos servicios. Quien demuestra el sistema puede ver esa misma comunicación por
SSH dentro de la VM 1.

**Por qué esta prioridad**: es el centro de la demostración, pero la factura ya tiene valor sin ella.

**Prueba independiente**: con la caché vacía, abrir dos veces la factura 10248: la primera vez cabecera y
líneas dicen "PostgreSQL" y la segunda "Redis"; en las dos se ve el tiempo de la llamada interna.

**Escenarios de aceptación**:

1. **Dado** que se abre una factura, **cuando** llega la respuesta, **entonces** se ven por separado el origen y
   el tiempo de la cabecera, el origen y el tiempo de las líneas, y cuánto duró la llamada interna.
2. **Dado** que se abre una factura, **cuando** se mira el log de `facturas-service`, **entonces** hay una línea
   por llamada interna con la ruta llamada, el código de respuesta (o el motivo del fallo) y los milisegundos,
   sin nombres ni datos de clientes.
3. **Dado** que se abre una factura, **cuando** se mira el log de acceso de Nginx, **entonces** aparece una sola
   línea para esa factura: la llamada interna no pasa por el gateway.
4. **Dado** que se capturan los paquetes de la interfaz interna de la VM 1, **cuando** se abre una factura,
   **entonces** se ve a Nginx hablando con `facturas-service` y, a continuación, a `facturas-service` abriendo
   su propia conversación con `detalle-facturas-service`.
5. **Dado** que se observan los comandos que recibe Redis, **cuando** se abre una factura, **entonces** se ve
   primero la consulta de la clave de la cabecera y después la de las líneas (en cadena, no a la vez).

---

### Historia de usuario 4 - La salud muestra el estado de la comunicación (Prioridad: P2)

La salud de `facturas-service` informa, además de Redis y PostgreSQL, si puede comunicarse con
`detalle-facturas-service` y cuánto tarda. La franja de estado del frontend lo muestra.

**Por qué esta prioridad**: permite ver la dependencia sin abrir ninguna factura, pero no es imprescindible.

**Prueba independiente**: pedir la salud de `facturas-service` con todo encendido (detalle en `ok` con su
latencia) y con el detalle parado (detalle "sin respuesta", pero `facturas-service` sigue en `ok`).

**Escenarios de aceptación**:

1. **Dado** que todo está encendido, **cuando** se pide la salud de `facturas-service`, **entonces** incluye el
   estado `ok` de `detalle-facturas-service` y su latencia.
2. **Dado** que `detalle-facturas-service` está parado, **cuando** se pide la salud de `facturas-service`,
   **entonces** el detalle aparece como "sin respuesta" y la salud de `facturas-service` sigue siendo `ok`.
3. **Dado** que la franja de estado está visible, **cuando** se apaga `detalle-facturas-service`, **entonces** en
   menos de 10 s se marca tanto el servicio como la comunicación facturas → detalle en rojo.

---

### Historia de usuario 5 - El detalle no depende de facturas (Prioridad: P3)

Si se apaga `facturas-service`, no se pueden ver ni el listado ni las facturas, pero `detalle-facturas-service`
sigue sano y responde por su propia ruta.

**Por qué esta prioridad**: completa la explicación de "qué le pasa al otro", mostrando que la dependencia es
en un solo sentido; no aporta funcionalidad nueva al usuario.

**Prueba independiente**: con `facturas-service` parado, pedir `GET /api/detalle-facturas/10248` por el gateway:
responde las 3 líneas, y su salud sigue en `ok`.

**Escenarios de aceptación**:

1. **Dado** que `facturas-service` está apagado, **cuando** se pide el detalle de una factura directamente a
   `detalle-facturas-service`, **entonces** responde con normalidad.
2. **Dado** que `facturas-service` está apagado, **cuando** el usuario intenta abrir el listado o una factura,
   **entonces** ve "No se pudo conectar con el servicio", y la franja marca `facturas-service` en rojo y
   `detalle-facturas-service` en verde.

---

### Casos límite

- **La factura existe pero no tiene líneas** (el detalle responde "no encontrado"): se muestra la cabecera con
  el aviso "La factura no tiene líneas" (motivo `sin-lineas`); no es un error del sistema. En Northwind no ocurre, pero se cubre.
- **El detalle responde algo que no se puede leer** (respuesta mal formada): se trata como error del detalle y
  se muestra la cabecera con el aviso.
- **El detalle tarda justo el límite**: pasado el límite se abandona la llamada; una respuesta que llegue
  después se descarta y no cambia lo que ya se respondió.
- **Redis caído**: los dos servicios siguen respondiendo desde PostgreSQL; la comunicación no cambia.
- **PostgreSQL caído**: si la cabecera no está en caché, `facturas-service` responde con error y no llama al
  detalle; si la cabecera está en caché y las líneas no, se muestra la cabecera con el aviso.
- **Muchas aperturas seguidas de una factura con el detalle colgado**: cada una espera como máximo el límite;
  ninguna petición queda colgada indefinidamente.
- **La dirección del detalle no está configurada**: `facturas-service` no arranca y dice qué variable falta.

## Requisitos *(obligatorio)*

### Requisitos funcionales

- **FR-001**: Al pedir una factura (`GET /api/facturas/:id`), `facturas-service` DEBE devolver la factura
  completa: la cabecera que ya obtenía y las líneas con su total, obtenidas de `detalle-facturas-service`.
- **FR-002**: `facturas-service` DEBE obtener las líneas pidiéndolas a `detalle-facturas-service` por HTTP; NO
  DEBE leer `order_details` ni las claves de caché del detalle para eso.
- **FR-003**: `detalle-facturas-service` NO DEBE llamar a `facturas-service` (dependencia en un solo sentido).
- **FR-004**: La llamada interna NO DEBE pasar por el gateway; su dirección DEBE leerse de una variable de
  entorno, y si falta, `facturas-service` no arranca e indica cuál falta.
- **FR-005**: `facturas-service` DEBE pedir las líneas solo después de encontrar la cabecera; con un número
  inválido o una factura inexistente NO DEBE llamar al detalle.
- **FR-006**: La llamada interna DEBE abandonarse a los 2 s (valor configurable) si no hay respuesta.
- **FR-007**: Si el detalle está apagado o inaccesible, responde con error, responde algo ilegible o supera el
  tiempo límite, `facturas-service` DEBE responder con éxito con la cabecera, marcar las líneas como no
  disponibles e indicar el motivo: `inaccesible`, `error`, `tiempo-agotado` o `sin-lineas`.
- **FR-008**: La respuesta completa DEBE informar por separado el origen (caché o base de datos) y el tiempo de
  la cabecera, el origen y el tiempo de las líneas (tal como los informó el detalle) y la duración de la
  llamada interna.
- **FR-009**: La respuesta completa NO DEBE guardarse en caché; `facturas-service` sigue guardando solo la
  cabecera y `detalle-facturas-service` sigue guardando solo las líneas.
- **FR-010**: `facturas-service` DEBE registrar en su log cada llamada interna con la ruta, el código de
  respuesta o el motivo del fallo y los milisegundos, sin nombres ni otros datos de clientes.
- **FR-011**: La salud de `facturas-service` DEBE incluir el estado de `detalle-facturas-service` (`ok` o "sin
  respuesta") y su latencia, sin que un detalle caído cambie el estado propio de `facturas-service`.
- **FR-012**: El frontend DEBE pedir la factura completa en una sola petición a `facturas-service` y mostrar la
  cabecera, las líneas o el aviso de líneas no disponibles con su motivo y un botón "Reintentar".
- **FR-013**: La franja de estado DEBE mostrar, además de cada servicio, el estado de la comunicación
  facturas → detalle según la salud de `facturas-service`.
- **FR-014**: `detalle-facturas-service` DEBE seguir respondiendo por su propia ruta pública
  (`GET /api/detalle-facturas/:id` y su salud) a través del gateway, sin cambios en su contrato.
- **FR-015**: El listado de facturas NO DEBE depender de `detalle-facturas-service`.
- **FR-016**: Los totales DEBEN seguir coincidiendo: el total de una factura en el listado y el total de sus
  líneas en la factura completa son iguales (la factura 10248 da 440.00 en los dos).

### Entidades clave

- **Factura completa**: lo que devuelve `facturas-service` al pedir una factura. Tiene la cabecera, el bloque de
  líneas y los datos de la comunicación.
- **Cabecera**: la de `001-consulta-facturas` (número, fechas, cliente, destino, flete), con su origen y tiempo.
- **Bloque de líneas**: o bien las líneas y su total (como las da `002-detalle-facturas`) con su origen y
  tiempo, o bien la marca "no disponible" con su motivo.
- **Llamada interna**: la petición de `facturas-service` a `detalle-facturas-service` para una factura: ruta,
  resultado (código o motivo del fallo) y duración. Se registra en el log y se informa en la respuesta.
- **Estado de la comunicación**: lo que informa la salud de `facturas-service` sobre `detalle-facturas-service`:
  `ok` o "sin respuesta", y la latencia.

## Criterios de éxito *(obligatorio)*

### Resultados medibles

- **SC-001**: Al abrir cualquier factura con los dos servicios encendidos, el navegador hace exactamente 1
  petición de datos para esa factura y muestra cabecera y líneas completas.
- **SC-002**: Con el servicio de detalle apagado, el 100 % de las facturas existentes se abren mostrando su
  cabecera y el aviso de líneas no disponibles; ninguna muestra un error general.
- **SC-003**: Con el servicio de detalle colgado, ninguna factura tarda más de 3 s en mostrarse (2 s de límite
  más el tiempo normal de la cabecera).
- **SC-004**: Con el servicio de detalle apagado, el listado sigue funcionando igual que con todo encendido.
- **SC-005**: Por cada factura abierta, el log del gateway tiene 1 línea y el log de `facturas-service` tiene 1
  registro de llamada interna, sin ningún dato de clientes.
- **SC-006**: Una persona que hace la demostración puede mostrar los tres casos (todo bien, detalle apagado,
  facturas apagado) y la comunicación dentro de la VM 1 en menos de 10 minutos siguiendo la guía.
- **SC-007**: El total de cada factura coincide entre el listado y la factura completa en el 100 % de los casos.

## Supuestos

- La llamada interna no lleva autenticación: viaja dentro de la VM 1 (por la interfaz interna o la red interna
  de Docker) y el puerto del detalle no está abierto hacia fuera.
- No se reintenta la llamada interna de forma automática: un reintento duplicaría la espera con el detalle
  colgado; el usuario reintenta con el botón.
- La cabecera se pide primero y las líneas después (en cadena), porque sin cabecera no hace falta llamar al
  detalle y así la secuencia se ve claramente en la demostración.
- La salud de `facturas-service` consulta la salud de `detalle-facturas-service` con el mismo límite de tiempo.
- La ruta pública del detalle se mantiene para la demostración (probar el detalle solo y mostrar que sigue sano
  cuando facturas cae) y para la franja de estado.
- No se usan librerías nuevas ni patrones avanzados (reintentos con espera, cortacircuitos): el límite de
  tiempo y la degradación bastan para un trabajo académico.
- Las enmiendas a `001` y `002` (contrato de la factura y forma de juntar los datos) y la actualización de
  guías, `docs/arquitectura.md` y el documento del sistema se registran en las tareas de esta funcionalidad.
