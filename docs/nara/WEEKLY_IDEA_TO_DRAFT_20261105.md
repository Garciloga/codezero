# Nara · Campañas semanales convertidas en borradores internos
**Fecha:** 5 de noviembre de 2026

## Desarrollo terminado en el PR #591
Se completó el vínculo entre `nara.editorial_weekly_ideas` (ideas generadas por Nara) y `nara.publication_jobs` (cola interna). Una idea es materializable una sola vez como **borrador**, sin aprobación individual, sin programarla y sin entrar en contacto con redes sociales.

### Flujo
1. `GET /api/cron/nara-editorial-plan` calcula la **próxima semana CDMX**, consulta política delegada, métricas e historial y genera hasta tres ideas.
2. `public.nara_editorial_prepare_week` las guarda en registros privados e inmutables.
3. Únicamente cuando `GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED=1`, el cron consulta `public.nara_editorial_service_week`, resuelve cada destino frente a la allowlist del servidor y usa `buildDraft` para normalización y huella SHA-256 canónica de contenido.
4. `public.nara_editorial_materialize_drafts` crea hasta tres trabajos **exclusivamente con `status='draft'`** y `authorization_source='per_post'` por defecto, sin marcar una aprobación inexistente. Cada trabajo conserva la idea de origen mediante la FK única `editorial_idea_id`. Esta operación no pide una aprobación por pieza: la posterior programación autónoma tiene su propio control de política delegada y exige validación adicional.
5. En el Centro Editorial aparecen ideas de la semana corriente y propuestas de la próxima semana. Los borradores ya están visibles a través de la cola interna del propietario cuando el módulo esté habilitado.

### Seguridad
- La política de autonomía debe estar habilitada, el actor ser propietario activo, los canales deben estar autorizados y el gasto publicitario prohibido.
- Registro atómico con bloqueo transaccional, selección por semana y máximo tres ranuras; reintentos del mismo cron devuelven **0 nuevos borradores**, sin duplicados. Se rechaza un mismo slot repetido dentro de una solicitud.
- No se permite crear borradores cuyo horario esté en el pasado o fuera de la semana del concepto. Las fechas predefinidas de la próxima semana son lunes, miércoles y viernes al mediodía CDMX (18:00 UTC durante 2026).
- La huella SHA-256 y el destino real se generan en servidor a partir de una cuenta configurada, no de parámetros de un navegador.
- Ningún nuevo borrador tiene `approved_by`, `approved_revision`, `claim_token` o comprobante. El motor editorial no llama `createPost`, ni a Buffer ni a Metricool.
- Las funciones SQL están retiradas de `public`, `anon` y `authenticated`; solo `service_role` accede a ellas.

### Migraciones y QA
- `20261105151500_nara_weekly_ideas_to_drafts.sql`: columna `editorial_idea_id`, FK, índice único, lectura servidor de ideas y materialización.
- `20261105152500_nara_weekly_draft_duplicate_guard.sql`: rechazo de slots duplicados.
- `20261105153500_nara_draft_partial_unique_conflict.sql`: corrección del destino `ON CONFLICT` para el índice único parcial. Las tres están aplicadas **solo a `garciloga-qa`**.
- QA `BEGIN/ROLLBACK`: se preparó una idea de la próxima semana y se convirtió en un borrador; una segunda invocación devolvió 0; se rechazó una ranura duplicada; se verificó `status='draft'`, sin aprobación, intentos, recibos ni publicaciones. No persistieron datos de prueba.
- Regression: `tests/nara-idea-draft-materialization.test.mjs` incorporado a `test:nara:publishing`/prebuild.

## Estado real
La operación de **preparación de contenido** está desarrollada y verificada en QA. `GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED` y `GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED` siguen apagadas. Aún hace falta la activación controlada del cron, la confirmación con sesiones reales y la integración externa con los proveedores. El autopiloto de ChatGPT continúa siendo el único publicador operativo.

Este flujo no equivale a desplegar o publicar y no aumenta el gasto.
