# Garciloga Evolution · Corte 19 — Vinculación de equipos, posiciones y personas importadas

**PR #293 · DRAFT.** Se implementa el vínculo técnico dentro del flujo F4-03 y un resumen administrativo de grupos dentro de F4-05. **QA y E2E se aplazan al cierre integral por instrucción del propietario.** Sin migraciones remotas, producción ni envíos.

## Fuente de verdad reutilizada

- Las filas importadas permanecen en `public.company_import_rows`, mediante el escritor empresarial canónico `public.stage_company_import`.
- Los equipos se identifican por `public.organization_teams(organization_id,id)`; no se generan equipos con nombres desconocidos ni se cambian equipos de otra empresa.
- Las posiciones profesionales deben existir en `codezero_private.position_programs(position_key)`, el catálogo publicado por la migración histórica `20261009051500_position_programs.sql`.
- El rol importado sigue siendo exclusivamente **`learner`**. Una posición profesional vinculada NO se convierte automáticamente en `job_title`, cargo, rol, curso obligatorio, certificación ni `learning_position_key` de membresía.

## Nueva tabla privada

Se amplió el **borrador SQL**, no una migración aplicada, `docs/garciloga-evolution/sql/import_stage_bridge_staging.sql` con `codezero_private.evolution_import_row_links`:

- `organization_id` + `batch_id` → intención F4 vigente.
- `canonical_row_id` → fila real del importador empresarial, con referencia y borrado en cascada antes de pasar a cola.
- `team_id` → equipo real de la misma organización.
- `position_key` → programa profesional válido del catálogo privado.
- `external_employee_id` → clave del CSV aprobado, conservada solamente en este esquema privado para futura reconciliación de identidad.
- Claves únicas por fila canónica y por `(organization_id,external_employee_id)`; evita reutilizar un empleado externo en dos lotes todavía vigentes.
- RLS habilitado, sin `SELECT/INSERT/UPDATE/DELETE` para `anon` o `authenticated`, sin endpoint que exponga los identificadores externos ni correos.

**Atención a datos personales:** `external_employee_id` puede funcionar como identificador de empleado y se considera un dato confidencial. El histórico de auditoría público del módulo no lo contiene. Solo se persiste en el staging privado ya aprobado; se elimina con la fila canónica al revertir un lote pendiente. Los identificadores de lotes que llegaron a cola deben conservarse según una política futura de retención empresarial, no borrarse arbitrariamente.

## Operación transaccional

La función existente `evolution_import_stage` recalcula SHA256 del JSON aprobado en PostgreSQL. Antes de escribir valida cada `externalEmployeeId` (`1–120`, sintaxis segura), `positionKey` (clave publicada), equipo y rol. Después del `stage_company_import` canónico, localiza **cada fila por organización + lote canónico + correo + rol `learner`**, verifica que `team_id` coincida y escribe el vínculo de identidad/posición. Una ausencia, duplicado, posición desconocida o desajuste de equipo cancela **toda la transacción**; no hay importación parcial aceptada.

Los reintentos con el mismo `actionId` también comprueban que continúe completo el conjunto de vínculos. La reversión solo procede cuando todas las filas siguen `pending` y sin `invitation_id`; al borrarse las filas canónicas, desaparecen en la misma transacción sus vínculos. La auditoría sigue siendo inmutable y conserva la acción de reversión.

## Resumen administrativo protegido

- Nueva función `public.evolution_import_stage_summary` con `SECURITY DEFINER`, `search_path` vacío y `GRANT EXECUTE` solamente para `service_role`. Revalida organización y owner/admin activos.
- `GET /api/evolution/import-stage` verifica sesión y organización en el servidor, aplica rate-limit y solo invoca el RPC privado si las tres banderas F4 están activas. Respuesta: estado, número de filas vinculadas y agregados por equipo/posición.
- Solo se muestran agregados de **cinco o más personas** por combinación equipo/posición. No aparecen emails, claves externas, identificadores individuales ni contenidos del CSV.
- `import-lifecycle-client.tsx` ahora muestra este resumen al consultar un lote `staged` o `rolled_back`. En un rollback los vínculos restantes deben ser cero.

## Correspondencia del adaptador TypeScript

`planApprovedImportStaging` incorpora `publishedPositionKeys` como catálogo verificado externamente, rechaza cualquier clave desconocida y prepara `positionLinks` exclusivamente en el contrato interno server-side. No otorga permisos ni modifica usuarios. La autoridad definitiva sigue siendo SQL y la sesión empresarial.

## Preparado para validación final, NO ejecutado

- Actualizado el fixture sintético de F4-03 para usar `team_id UUID` y proporcionar el catálogo de posiciones del laboratorio.
- El fixture del importador canónico real incorpora una definición **sintética mínima** de `position_programs` (no afirma cargar toda la migración de aprendizaje).
- Añadidos escenarios de vínculos, privacidad de grupos pequeños y reversión al comprobador PostgreSQL simulado y al comprobador que carga el SQL canónico real.
- Escritas pruebas de contrato en `tests/evolution-import-position-mapping-contract.test.mjs` y del adaptador puro; el PowerShell de certificación final las incluye.
- **Por instrucción del propietario, no se han ejecutado tests, QA, E2E, PostgreSQL, Next build ni pruebas visuales durante este corte.** No se declara PASS funcional de esta integración.

## Avance

F4-03 y F4-05 continúan **PARCIALES**, a falta de finalizar la integración completa y certificar al final. Evolution permanece en **11/25 hitos completos = 44% (+0 puntos porcentuales)**, 8 hitos parciales.

PR #293 sigue DRAFT, no se ha fusionado ni desplegado nada, las tres banderas de escritura siguen OFF y no se han creado usuarios, membresías ni invitaciones.
