# Garciloga Evolution · Corte 9 — evidencia de PostgreSQL local

**Fuente de la evidencia:** captura de PowerShell compartida en la conversación por el usuario, el 28 de octubre de 2026 (hora de Ciudad de México). Esta evidencia no procede de CI de GitHub ni de una ejecución remota del asistente.

## Ejecución constatada

El usuario ejecutó el comprobador incluido en el PR #293 dentro de un contenedor Node 22 conectado a PostgreSQL 17 local descartable mediante Docker. En la captura se ve la descarga satisfactoria de ambas imágenes y la terminación del proceso.

Salida relevante **visible en la captura**:

```text
REAL_POSTGRES_TWO_CONNECTION_CAS: PASS (1 approved, 1 SQLSTATE 40001, 2 audited events)
Disposable local DB remains for manual inspection; never run against remote or production.
PRUEBA DE CONCURRENCIA COMPLETADA
```

El script fuente `scripts/evolution-import-batch-parallel-postgres-check.mjs` usa dos conexiones PostgreSQL independientes y un tercer proceso que sostiene temporalmente el bloqueo. El PASS demuestra en esa ejecución local:

1. Una aprobación del lote gana y una segunda decisión concurrente recibe SQLSTATE 40001.
2. El estado final es approved, revisión 2.
3. El historial contiene exactamente dos eventos (prepare + approve), sin doble aprobación.
4. La suite incluye denegación de acceso al rol manager, lectura entre organizaciones y UPDATE directo sobre la tabla privada.

**Límites de lo demostrado:** la captura no contiene el log detallado de cada sentencia, aunque el mensaje final de éxito se emite después de las aserciones del script. No prueba producción, Supabase QA, integración completa de Next, idempotencia de reintento idéntico tras la aprobación, rollback de usuarios ni un endpoint público. La ejecución fue realizada por el usuario, no por el asistente. Ninguna migración quedó aplicada en Supabase remoto.

## Impacto de avance

- Gate de **concurrencia real de dos conexiones**: **PASS** con evidencia visual aportada.
- F4-02 (aprobación e idempotencia): permanece **PARCIAL** por prueba pendiente de reintentos idénticos y revisión de migración/privilegios; no afirmar certificación completa.
- Estado general: **10/25 hitos completos = 40%, +0 puntos**. El avance técnico es significativo, pero no altera los criterios de hitos terminados.
- La API de aprobación sigue detrás de dos banderas y no debe activarse hasta cerrar la validación. No hay ejecutor de altas ni invitaciones.
