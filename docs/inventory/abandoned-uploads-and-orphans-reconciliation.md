# Reconciliación de cargas abandonadas y objetos huérfanos — Inventory 360°

- **Alcance:** Bloque 3, Frente 8 (ronda 2). Procedimiento, no código ejecutado.
- **Estado:** BORRADOR. Las comprobaciones (`patrimonial-audit-recovery-checks.sql`)
  son solo aserciones en transacción con rollback y están NOT RUN: no hay
  acceso a Supabase QA en esta ronda (bloqueo B2). No se ejecutó nada en QA,
  no se borró ni se re-vinculó ningún objeto.
- **Casos del gate que cubre:** archivo privado sin metadatos tras revocación
  (`integration-release-gate.md:133`), identificador de actas de daño múltiples
  (`:149`), limpieza de cargas abandonadas (`:125`, `:149`) y conflictos de
  snapshot (`:125`).

## Principios (no negociables)

1. **Nunca borrar bytes ante una respuesta ambigua.** Si no se sabe si una
   carga se completó, se conserva y se concilia; no se reintenta un borrado.
2. **Nada se certifica sin evidencia.** Cada paso deja quién, cuándo y con qué
   identificador (intent, documento, objeto, sesión de conteo) se actuó.
3. **Las reversas son explícitas.** Una conciliación no edita historial
   (libro mayor, eventos de activo, recibos): crea eventos nuevos o marca
   estados, nunca reescribe.
4. **Toda eliminación la aprueba una persona distinta** de quien la propone,
   con permiso de aprobación en la ubicación. Las eliminaciones masivas están
   prohibidas; se concilia objeto por objeto.
5. **El reintento idempotente con `request_id` no se toca.** Este procedimiento
   lo complementa: cuando el reintento no basta (carga abandonada, objeto sin
   metadatos, snapshot en conflicto), se sigue lo de abajo.

## Caso 1 — Carga abandonada (intent de responsiva sin completar)

**Detectar:** `patrimonial-audit-recovery-checks.sql` §2 lista intents de
`inventory_responsiva_intents` con más de 24 h, `completed_at` nulo y sin
`sha256` acreditado.

**Conciliar:**
1. Con sesión autenticada, descargar el objeto en su `object_path` exacto
   (sin upsert) y comparar tamaño y SHA-256 con los bytes generados.
2. Si el objeto existe y coincide: acreditar solo desde servidor
   (`inventory_responsiva_attest`, service_role) y finalizar con
   `inventory_responsiva_finalize`. El reintento recupera los IDs reservados.
3. Si el objeto no existe o no coincide: cancelar el intent (nuevo intent si
   hace falta el documento) y registrar la cancelación con motivo. No crear
   otro intent con el mismo `request_id`.
4. Si la descarga es ambigua (error de red, respuesta perdida): no borrar,
   no finalizar; dejar el intent pendiente y repetir la verificación.

## Caso 2 — Objeto huérfano en Storage (bytes sin metadatos)

**Detectar:** checks §3: objetos del bucket privado
`inventory-asset-evidence` sin fila en `emp_doc_files` para su `object_path`
y sin intent cuyo `file_id` corresponda.

**Conciliar:**
1. Poner el objeto en cuarentena lógica: anotar `object_path`, tamaño,
   `created_at` y el intento de vinculación en el registro de la conciliación.
2. Buscar su origen: intent por `file_id`, documento por `file_id`, y
   responsable por propietario del path (`<org>/<usuario>/<file_id>`).
3. Si aparece el origen: vincular con el RPC de acreditación/finalización
   (caso 1), nunca con inserción directa en `emp_doc_files`.
4. Si no aparece tras la búsqueda: proponer la eliminación, que aprueba otra
   persona con permiso de aprobación; eliminar solo ese objeto y registrar
   `object_path`, aprobador y motivo. Sin aprobación no se elimina.

## Caso 3 — Archivo privado sin metadatos tras una revocación

**Detectar:** checks §4: filas de `emp_doc_files` cuyo `object_path` ya no
existe en `storage.objects` (metadato colgado) y objetos sin metadato (caso 2).

**Conciliar:**
1. Revocar las URLs firmadas vigentes del objeto afectado y registrar la
   revocación.
2. Metadato colgado (archivo ya no existe): marcar el documento como no
   disponible con motivo, sin borrar el metadato; si el documento era una
   responsiva, el intent queda para regenerarse con un intent nuevo.
3. Objeto sin metadato: seguir el caso 2.
4. No se certifica la limpieza hasta que los checks §3 y §4 devuelvan cero
   filas pendientes y la revisión la firme otra persona.

## Caso 4 — Actas de daño múltiples de un mismo evento

**Regla:** un evento de custodia admite una sola acta por tipo
(`inventory_asset_documents` es único por evento y tipo). Varias actas de
daño del mismo evento necesitan **un identificador de incidencia propio**
cada una: primero se registra la incidencia (`inventory_asset_incidents`) y
cada acta se vincula a su incidencia, no dos actas al mismo evento.

**Detectar:** checks §1: cualquier par de documentos con el mismo
`(organization_id, custody_event_id, kind)` es una violación y aborta la
suite.

**Conciliar:**
1. No borrar el duplicado: los documentos son inmutables.
2. Determinar cuál acta corresponde al evento (firma, fecha, responsable) y
   registrar la otra como acta de una incidencia distinta, con su propio
   identificador, mediante el flujo normal de documentos.
3. Anotar la corrección con ambos identificadores y el aprobador.

## Caso 5 — Conflictos de snapshot (conteo contra saldo cambiado)

**Detectar:** checks §5: sesiones de conteo abiertas o enviadas cuyo
`snapshot_revision` ya no coincide con la revisión actual del saldo
(`inventory_stock_balances.revision`).

**Conciliar:**
1. Nunca forzar la aprobación: `count_approve` rechaza el saldo cambiado
   (`stock changed; recount required`) y tiene razón.
2. Recontar con una sesión nueva (nuevo `request_id`) sobre el saldo actual.
3. Si la auditoría patrimonial ya vinculó la sesión en conflicto
   (`inventory_patrimonial_audit_lines.count_session_id`), la línea queda
   pendiente hasta que la sesión nueva se apruebe y se vincule; la sesión
   vieja se cancela (`count_cancel`) por quien contó.
4. Un conflicto no es un error del sistema: es la protección funcionando.
   Si los conflictos se repiten en una ubicación, revisar quién mueve
   existencias durante los conteos antes de cambiar nada.

## Caso 6 — Operaciones fallidas (DLQ)

**Detectar:** panel «Operaciones fallidas» (`inventory_command_failure_page`)
o checks §6.

**Conciliar:**
1. Pendiente: reintentar desde la pantalla original con el mismo
   `request_id`, sin cambiar los datos.
2. Si el reintento falla con el mismo código: revisar la causa (permiso,
   estado, lote caducado) antes de volver a intentar; no reintentar en bucle.
3. Resuelto por otra vía: marcar como resuelto con nota (quién, cómo).
4. Sin arreglo posible: marcar como muerto con nota y aprobación. Un fallo
   muerto que vuelve a fallar con el mismo `request_id` se reabre como
   pendiente automáticamente.

## Ejecución

1. Ejecutar `patrimonial-audit-recovery-checks.sql` en QA (transacción con
   rollback, sin cambios). Registrar el resultado por sección.
2. Conciliar los candidatos uno por uno con este documento; cada acción con
   aprobador distinto del proponente cuando implique eliminar o cancelar.
3. Volver a ejecutar los checks: las secciones de violaciones deben dar cero;
   las de candidatos, cero pendientes o una lista explícita de pendientes con
   motivo y responsable.
4. Registrar el resultado en el informe de avance; no declarar la limpieza
   certificada sin los checks en verde y la revisión independiente.
