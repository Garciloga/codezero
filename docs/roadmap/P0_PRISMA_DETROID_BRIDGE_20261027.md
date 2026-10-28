# P0 · Puente Garciloga Prisma ↔ Detroid (sin duplicar motores)

**Estado:** diseño y adaptador de presentación implementados en **PR #274 DRAFT**, no fusionados ni desplegados. El código base Detroid permanece en **PR #262 DRAFT** sin edición por este frente.

## Contrato confirmado al inspeccionar Detroid #262

- `lib/detroid/campaign.ts`: `FIRST_CHAPTER` tiene escenario `account-in-risk`, versión `1`, con nodos ejecutables. `DETROID_STAGES` incluye capítulos editoriales adicionales, **no todos ejecutables**.
- `lib/detroid/server.ts`: `personalDetroidSession` funciona en sandbox, vinculando repositorio de intentos, campaña autorizada y datos de evidencias mediante una sesión; sin acceso general a producción.
- `lib/detroid/progress.ts`: contratos `completion`, `competencySignals`, `campaignProgress`. No generan certificaciones automáticamente.
- Las fuentes no se copiaron ni modificaron en el PR #274.

## Puente creado aquí

- `lib/p0/starter-prisma.mjs`: solo capítulos realmente publicados con selector Starter de un capítulo, Pro con los publicados y Free sin acceso.
- `lib/p0/prisma-starter-view.mjs` + `.d.mts`: proyecta el capítulo autorizado a los números de UI; descarta intentos/evidencias de otros usuarios, compañías, capítulos y estados no revisados; evita repetir un identificador como progreso adicional.
- `app/components/p0/prisma-starter-dashboard.tsx`: muestra progreso y competencias con CSS responsive, sin reclamar certificación ni mostrar contenido bloqueado.
- Tests: `tests/p0-prisma-starter-view.test.mjs` y `tests/p0-commercial-policy.test.mjs`.

## Siguiente integración (en Frente 6, cuando PR #262 esté reconciliado)

1. Fijar el capítulo Starter **por su identidad de escenario y versión**, hoy `account-in-risk@1`; nunca elegir el “primero de la lista” por orden inestable.
2. Crear lector server-only de `personalDetroidSession()` / repositorio de intentos. No pasar progreso ni IDs de terceros desde el navegador.
3. Resolver la pertenencia organizacional y la posición asignada mediante tablas activas y reglas RLS/RPC, antes de construir el view model.
4. Validar públicación editorial explícita; no marcar como publicados capítulos que solo existen en `DETROID_STAGES`.
5. Convertir nodos/etapas e intentos verificados a `completedStageRecords`; revisiones académicas a `decisionRecords` y `evidenceRecords`. Cuando falte información, mostrar cero o “sin evidencia”, nunca completar con valores inventados.
6. Enlazar el componente de Starter en dashboard PC/Android y proteger la API del lector por plan y usuario, no solo ocultar enlaces.
7. Probar Starter / Free / Pro, intento de cambio de plan, cross-tenant, membresía revocada, duplicados, capítulos inéditos, actualización de curso, 320px y Android.
8. Mantener la revisión humana para competencias/certificados y exigir feedback transparente de prácticas simuladas.

## Bloqueo QA confirmado mediante lectura real de metadatos

El proyecto aislado **garciloga-qa** tiene `organizations`, `organization_memberships`, `profiles`, `support_tickets`, `learning_activity_catalog`, `learning_practice_submissions` y `learning_evidence_history`. Sin embargo:

- `submit_position_practice` y `position_level_passed` **no existen en QA**.
- `codezero_private.position_assessments` y `codezero_private.position_programs` **no existen en QA**.
- Las migraciones existentes `20261008235031_position_curriculum.sql` y `20261009051500_position_programs.sql` definen esos componentes, pero sus versiones **no figuran aplicadas** en el historial de QA.
- Los esquemas P0 de descuentos, auditoría y snapshot de tickets permanecen sin instalar, deliberadamente.

**Acción requerida antes de QA real:** reconciliar todas las migraciones previas, dependencias, permisos y datos de prueba en QA. No aplicar solo fragmentos de RPC ni promover este borrador a producción.

## Evidencia y puerta

El adaptador cumple pruebas unitarias de contrato en copia aislada. Esto NO acredita compilación de Next, acceso Prisma server-only ni QA end-to-end. **Zona de abordaje: todavía bloqueada.**


## Refinamiento de integridad de indicadores

El view model Starter bloquea además evidencias sin `organizationId` explícito, identidad de empresa inválida, completaciones/observaciones fechadas en el futuro y deduplicados inestables de evidencias académicas. El contador de capítulos se mantiene basado solo en contenido realmente publicado, nunca en índices editoriales. Tres pruebas regresivas adicionales PASS en Node aislado. Esto sigue siendo un adaptador puro, **no integrado aún a la sesión server-only de PR #262**.


## Continuación · determinismo en evidencias Prisma Starter

- `starterPrismaDashboardView` compara fechas mediante `Date.parse` para detectar instantes equivalentes aunque las representaciones ISO difieran (p. ej., `Z` y `+00:00`).
- Ante observaciones del mismo ID/instante se conserva el nivel menor, con orden estable por competencia en caso de empate completo; las fortalezas de la misma competencia también prefieren el nivel más conservador si comparten instante.
- Nueva regresión `tests/p0-prisma-starter-view.test.mjs` invierte el orden de dos observaciones equivalentes y exige la misma fortaleza de nivel 1 en ambos casos.
- Esta corrección **no** implica que Prisma #262 ya esté conectado al servicio ni que existan datos de evidencias reales en QA. Certificación y QA móvil/escritorio continúan pendientes.
