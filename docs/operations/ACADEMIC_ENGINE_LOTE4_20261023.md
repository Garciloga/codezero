# Lote 4 · Motor académico y práctica · 23 de octubre de 2026

Los laboratorios dejan de calificarse en el navegador: el servidor califica cada intento y lo guarda una sola vez. Con eso se puede medir el avance por persona y por compañía. Migración aditiva `20261023090000_academic_activity_attempts.sql`, aplicada en QA y en producción, sin `drop` ni `delete`.

## 4.1 · Contrato común de intentos

- Tabla `activity_attempts`: persona, compañía opcional, tipo y clave de actividad, versión del contenido, respuestas, resultado por pregunta, aciertos y total.
- Cada envío lleva un identificador de solicitud único por persona. Si se reintenta, se devuelve el intento guardado y no se crea uno nuevo. Si el mismo identificador llega con otra actividad, se rechaza (`REQUEST_REUSED`).
- `record_activity_attempt` solo la ejecuta el servidor (`service_role`). Exige una persona activa y, cuando se trabaja desde una compañía, una membresía activa en ella.
- RLS: cada persona solo lee sus propios intentos. Ningún cliente puede escribir.
- Es práctica: no cuenta como evidencia de competencia, cuota ni diploma.

## 4.2 · Diploma con la misma firma en QA y producción

- **Antes:** en producción existe `issue_workspace_diploma(p_user, p_level integer)`, pero QA solo tenía `(p_user, p_level_id bigint)`, así que en QA la emisión fallaba.
- **Ahora:** la migración agrega en QA la firma por número de bloque. Esa firma busca el bloque del curso principal (`codezero`) y delega en la versión de QA, con todos sus requisitos. En producción la firma ya existía, así que no se modificó nada.

## 4.3 · Laboratorios que guardan resultados

- `/tool-labs` envía las respuestas a `/api/tool-labs/attempt`. Esa ruta:
  - valida el origen, la sesión y el límite de uso (60 envíos cada 10 min);
  - comprueba la forma de las respuestas y califica en el servidor;
  - guarda el intento.
- El navegador nunca envía una calificación.
- Cada laboratorio muestra el mejor resultado, el número de intentos y si ya está dominado.

## 4.4 · Ocho laboratorios avanzados

| Laboratorio | Herramienta |
|---|---|
| Retención por cohorte | SQL |
| Movimiento de MRR y retención neta | Hoja de cálculo avanzada |
| Cálculo de NPS | Encuestas |
| Mediana e incumplimientos de primera respuesta | Mesa de ayuda avanzada |
| Pronóstico ponderado | CRM avanzado |
| Prueba A/B | Experimentos |
| Puntaje de salud de una cuenta | Customer Success |
| Errores 5xx y 4xx en registros de API | Registros de API |

- Todos usan datos ficticios.
- Están traducidos a inglés, portugués y francés.
- Las respuestas se comprueban contra los propios datos en `tests/activity-attempts.test.mjs`.

## 4.5 · Casos semanales con rúbrica

Ya existían y siguen igual:
- Los casos de Cuenta Faro se entregan con `submit_training_practice`.
- La revisión humana es por etapas y puntúa cada competencia de 0 a 4 en `/role-training/review`.

No se duplicó ese flujo.

## 4.6 · Avance por persona y compañía

- **Persona:** la vista `activity_progress_v1` (con los permisos de quien consulta) muestra el mejor intento y si el laboratorio está dominado. En `/tool-labs` aparece el resumen «X de 11 laboratorios dominados».
- **Compañía:** `/teams/[organizationId]/labs` usa `organization_activity_progress`. Solo cuenta intentos hechos desde esa compañía y solo de las personas que quien consulta puede ver; a cualquier otra persona se le niega el acceso. Se enlaza desde el panel del equipo.
- **Centro de mando:** dos indicadores nuevos, intentos de laboratorio en 30 días y porcentaje de dominio en 30 días.
- **Inventario DAT-01:** se clasificaron las dos relaciones nuevas.

## Validación

- TypeScript y `next build` correctos.
- `tests/activity-attempts.test.mjs`: 6 pruebas.
- `scripts/academic-activity-db-check.mjs` en PGlite: 7 verificaciones PASS. Cubren idempotencia, rechazos, avance personal, avance por compañía, RLS, la firma del diploma en QA y que esa firma no cambia nada donde ya existía.
- En QA y en producción se comprobaron los permisos: solo `service_role` ejecuta las funciones y la tabla tiene RLS.
- Suite completa: 777/782. Las 5 fallas ya existían en `main`.

## Límites

- Los laboratorios siguen detrás de `GARCILOGA_TOOL_LABS` y del espacio de trabajo.
- La prueba integral por rol queda para el cierre del roadmap.

## Reversión

Revertir el commit de aplicación. Las tablas y funciones nuevas pueden quedarse sin uso: no afectan otras rutas. La firma del diploma de QA delega en la existente.
