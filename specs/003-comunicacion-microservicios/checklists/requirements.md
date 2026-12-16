# Lista de calidad de la especificación: Comunicación entre los dos microservicios

**Propósito**: validar que la especificación está completa y tiene calidad antes de planificar
**Creada**: 2026-12-15
**Funcionalidad**: [spec.md](../spec.md)

## Calidad del contenido

- [x] Sin detalles de implementación (lenguajes, frameworks, APIs)
- [x] Centrada en el valor para el usuario y en las necesidades del proyecto
- [x] Escrita para personas no técnicas
- [x] Todas las secciones obligatorias completas

## Completitud de los requisitos

- [x] No quedan marcadores [NEEDS CLARIFICATION]
- [x] Los requisitos se pueden probar y no son ambiguos
- [x] Los criterios de éxito son medibles
- [x] Los criterios de éxito no dependen de la tecnología
- [x] Todos los escenarios de aceptación están definidos
- [x] Los casos límite están identificados
- [x] El alcance está claramente delimitado
- [x] Las dependencias y los supuestos están identificados

## Preparación de la funcionalidad

- [x] Todos los requisitos funcionales tienen criterios de aceptación claros
- [x] Los escenarios de usuario cubren los flujos principales
- [x] La funcionalidad cumple los resultados medibles de los criterios de éxito
- [x] No se filtran detalles de implementación en la especificación

## Notas

- Excepciones justificadas, igual que en 001 y 002: se nombran los dos servicios, las rutas
  `/api/facturas/:id` y `/api/detalle-facturas/:id`, el gateway, "HTTP", la caché y los logs. Los fijan el
  enunciado del docente y la constitución 3.0.0 (principios I, VI y X); son requisitos de la demostración,
  no decisiones de implementación. Cómo se hace la llamada (librería, formato exacto de la respuesta,
  nombre de las variables) se decide en el plan.
- Sin marcadores de aclaración: las decisiones con más impacto (degradación en vez de fallo en cascada,
  límite de 2 s, dependencia en un solo sentido, cabecera primero y líneas después) se acordaron con el
  usuario el 2026-12-15 y están en la constitución o en los supuestos.
- Siguiente paso: `/speckit-plan` (o `/speckit-clarify` si se quiere revisar algún supuesto).
