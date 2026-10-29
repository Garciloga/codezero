# Garciloga Evolution — Corte 13: F4-02, idempotencia PostgreSQL PASS

**Evidencia:** captura de Windows PowerShell aportada por el usuario el 29 de octubre de 2026, desde su checkout `codezero`, ejecutando el comprobador de PostgreSQL 17 en Docker. La imagen permanece en la conversación. La ejecución fue realizada por el usuario, no por el asistente ni por GitHub Actions.

## Salida visible

```text
# tests 11
# pass 11
# fail 0
REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS (exact retries unchanged, mismatched action IDs 23505, concurrent identical approvals 1 event)
REAL_POSTGRES_TWO_CONNECTION_CAS: PASS (1 approved, 1 SQLSTATE 40001, 2 audited events)
EVOLUTION IMPORT: PRUEBAS COMPLETADAS (incluida idempotencia)
Contenedor PostgreSQL temporal eliminado.
```

La captura muestra también que no hubo pruebas canceladas ni omitidas.

## Alcance del PASS

- **Contrato:** 11/11 pruebas de Node, sin fallos.
- **Idempotencia de aprobación:** los reintentos idénticos no cambian revisión ni auditan dos veces; los intentos que reutilizan el actionId alterando los parámetros devuelven conflicto 23505.
- **Idempotencia de preparación:** el mismo lote con mismo solicitante, huella y filas conserva su expiración original y un único evento prepare.
- **Dos solicitudes idénticas simultáneas:** ambas pueden devolver éxito sin duplicar el evento approve.
- **Concurrencia competitiva:** una de dos solicitudes distintas gana y la otra recibe SQLSTATE 40001; dos eventos de auditoría para el lote.
- **Aislamiento mínimo de laboratorio:** el ejecutor incluye controles de lectura denegada a manager/cross-tenant y bloqueo de escrituras directas a tablas privadas, que deben pasar antes de emitir los mensajes finales.
- **Contenedor desechable:** eliminado en el cierre del lanzador PowerShell.

## Hito

F4-02 «Plan de lote aprobado e idempotencia» cambia de **PARTIAL a DONE en el alcance de implementación y certificación local del motor de intención**. No significa listo para producción. La aprobación es una **intención**, no ejecuta altas ni permisos. Las migraciones siguen en `docs/garciloga-evolution/sql/`, sin instalación en Supabase QA ni producción.

Continúan pendientes de forma independiente:
- F4-03: escritor transaccional de personal, control de cupos, RLS real y reversión de altas; aún no implementado.
- F4-04: integración/ensayo de API Next autenticada con permisos reales en QA y errores operativos.
- F4-05: UI de auditoría/aprobación real, historial completo, reversión operativa y validación PC/Android.
- Antes de una promoción/deploy, revisar diff de migración, permisos ejecutables, políticas RLS y pruebas integradas en una base QA aislada.

## Avance del maestro

**11/25 hitos completos = 44% (+4 puntos porcentuales frente a 40%)**. F4: 2/5 = 40%; siete hitos parciales. PR #293 permanece DRAFT, sin merge ni despliegue, SQL remoto sin aplicar y doble feature flag de aprobación sin activar.
