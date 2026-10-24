# Garciloga · Frente 5 · checkpoint de reconciliación de evidencias · 2026-10-16

**Ámbito exclusivo:** Soporte y Customer Operations. Rama: `workstream/support-operations`.
**Estado:** código versionado y revisión local parcial; **NO certificado para producción**.
**Punto de partida confirmado:** `c614079bb6b1d86e84025d1d37437bd7d1e9da8d`. Continuación de `GARCILOGA_W5_CHECKPOINT_ALERTS_REPORTS_20261016.md`.

## Cambios nuevos de este ciclo
1. `lib/support-evidence-journal.mjs` y `.d.mts`: función pura `prepareSupportEvidenceJournal` que produce rutas privadas `<owner_uuid>/<evidence_uuid>.webp` con SHA-256 validado, sin permitir rutas arbitrarias. `reviewSupportEvidenceJournal` clasifica muestras de hasta 100 registros como vinculados, en periodo de gracia (48 horas) o **solo candidatos de revisión manual**. No inspecciona Storage ni efectúa borrados.
2. `docs/operations/drafts/garciloga-support-evidence-journal.DRAFT.sql`: tabla independiente de Soporte con clave `(owner_id,evidence_id)`, `storage_path` único y validado, RLS y acceso solo a `service_role`, más RPC `register_support_evidence_upload` con autorización de usuario activo, protección de reenvíos y conflicto de huellas.
3. `app/api/support/tickets/route.ts`: en sandbox con `GARCILOGA_SUPPORT_EVIDENCE_JOURNAL=1`, registrar la evidencia **antes** de subirla. Ante RPC ausente, ambiguo, denegado o fallido, devuelve 503 y **no sube archivo**. Sin la bandera, sigue el comportamiento anterior. No altera otros módulos ni los PR originales.
4. `app/api/admin/support/evidence-review/route.ts`: GET protegido por sesión, `requireAdmin`, rate limit y las banderas `CODEZERO_ENVIRONMENT=sandbox`, `GARCILOGA_SUPPORT_OPERATOR_DESK=1`, `GARCILOGA_SUPPORT_EVIDENCE_JOURNAL=1`. Consulta como máximo 100 registros de journal y sus referencias en tickets. Solo retorna conteos permitidos, limitación de muestra y `deletionEnabled:false`. **No enumera, descarga ni elimina objetos de Storage**.
5. `app/admin/support/reports/page.tsx`: enlace a diagnóstico solo si journal está habilitado.
6. Tests añadidos: `tests/support-evidence-journal.test.mjs`, `tests/support-evidence-journal-contracts.test.mjs` y `tests/support-evidence-journal-postgres.test.mjs` (fixture PostgreSQL aislado).

## Evidencia verificada específicamente aquí
- `node --test tests/support-evidence-journal.test.mjs` ejecutado dos veces en Node 22.16.0: **9/9 PASS**. Archivos locales y blobs de GitHub idénticos por `git hash-object`:
  - `lib/support-evidence-journal.mjs`: `6872ab987290edeeb6fe1f72e69531fd66ac0799`
  - `tests/support-evidence-journal.test.mjs`: `c6f3e85c1626d182f270676ffc839313e097b2ac`
  - `lib/support-evidence-journal.d.mts`: `560b9238eed5f85dbfb844e05ed386d762e4fbb6`
- Contrato TypeScript aislado: `tsc --noEmit --strict --module nodenext --moduleResolution nodenext --target ES2022 --skipLibCheck contracts.mts` → **PASS**. No certifica la compilación completa de Next.
- Inspección estática directa de código remoto: **8/8 verificaciones** de permisos, orden registro/subida, triple bandera, limitación, no filtración, sin acciones de Storage y navegación condicionada.
- La prueba PostgreSQL/PGlite fue **escrita, no ejecutada** por no disponer de la dependencia local. Las pruebas de contrato estáticas están almacenadas y aún falta ejecutarlas junto con la suite de proyecto.
- No se ejecutó `npm ci`, `npm test` global, `npm run typecheck`, build Next, pruebas con sesión real, concurrencia o navegadores. No se aplicó SQL ni se realizó despliegue.

## Riesgos, límites y siguiente ciclo
- Los registros del journal son **solo subidas nuevas con bandera activada**. Las evidencias históricas anteriores no tienen registro automático y no están cubiertas por esta consulta.
- Un registro antiguo sin referencia **no prueba** que el objeto siga en Storage ni autoriza eliminación. Puede faltar carga, existir error compensado o haberse actualizado el ticket en paralelo. No hay ejecutor de limpieza, outbox de reconciliación ni aprobación de borrado.
- Solo se inspeccionan 100 filas por consulta, con indicador de muestra parcial. La autorización actual es de administradores globales, no de operadores delegados por organización (pendiente del Frente 1).
- **Siguiente ciclo prioritario:** ejecutar SQL y pruebas de permisos en PostgreSQL desechable; test de endpoint con sesiones y fallos de red; reconciliación histórica escalonada y segura, verificación de existencia de objeto bajo permisos, trazabilidad/auditoría y aprobación doble de cualquier limpieza posterior. Revisar después la cola y el envío de alertas con Frente 8.
- Respetar rama exclusiva; no tocar `main`, PR #75/#91/#76 y sus ramas, ni producción/Supabase QA compartido. No declarar Frente 5 terminado.
