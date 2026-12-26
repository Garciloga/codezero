# Garciloga Prisma (Detroid) · revisión de integración del PR #276

**Corte:** 28/10/2026. **Repositorio:** `Garciloga/codezero`. **Alcance de la revisión:** compatibilidad de DBA/Supabase #276 con el PR padre #262 y los frentes 01-06. No es un merge, deploy, prueba E2E de UI ni autorización para migrar producción.

## Estado real comprobado en GitHub

- **PR #262**: base `main`, HEAD `616b58be362b22cdba9400e3757fc87427ab0dbe`, OPEN DRAFT, sin merge.
- **PR #276**: base `detroid`, HEAD auditado `3da6233e4ffc2476da9066c006a8f7082f88dceb`, OPEN DRAFT, `mergeable=true` según GitHub. El estado de GitHub es una evaluación de conflictos actuales, **no** un certificado de producto.
- QA DBA verificada previamente: migración SQL `20261028063750` `detroid_existing_qa_request_id_guard_20261028`; función OID `26439`, MD5 `d84a4900c9e0caa68b070a4221a46db1`. Esto no constituye despliegue de producción.
- El PR #276 cambia **29 archivos**: SQL versionado de instalación nueva, pruebas, runner, evidencias QA y documentación. **No modifica** `lib/detroid/`, `app/api/` ni componentes React.

| Frente | HEAD verificado | Relación frente→`detroid` | Solapamiento exacto con los 29 archivos del DBA | Decisión |
| --- | --- | --- | --- | --- |
| 01 Motor | `793c929521108dd3cf44e6ad2239806ce8bc76a6` | Divergido: 90 ahead / 305 behind | **0** | Mantener tests de motor y autorización en integración maestra |
| 02 Capítulos | `bb612d358ffd220ae1861c7f7ff9b856b5f17182` | Divergido: 167 ahead / 305 behind | **0** | No activar 23 capítulos `unreleased` por editar catálogo |
| 03 Competencias | `c23ede2f39b5ae9da5e0742d9c2559e4ad956e17` | Ya es ancestro: 0 ahead / 128 behind | **0** | No reimportar commits antiguos |
| 04 Corporativo | `7f48119515a045c5703dd7015d44505b78d8536f` | Ya es ancestro: 0 ahead / 200 behind | **0** | No reimportar commits antiguos |
| 05 Experiencia | `235d6d8484eef8e85d6214f6562b510fc15c0830` | Divergido: 145 ahead / 305 behind | **0** | Mantener componentes desacoplados de SQL y permiso servidor |
| 06 Integración | `c887e158fea1507315d1b719d70140f016e52a84` | Divergido: 351 ahead / 305 behind | **0** | Reconciliar contra `detroid` actualizado antes de fusionar |
| 07 DBA (#276) | `3da6233e4ffc2476da9066c006a8f7082f88dceb` (corte) | 70 ahead / 0 behind | Referencia | Compatible por nombres de archivo con otros frentes, pendiente de CI integrado |

Los seis frentes **no** son independientes entre sí. Intersecciones exactas de archivos cambiados **respecto de `detroid`**: Frente 06 comparte **24** con 01, **63** con 02 y **43** con 05. Sin rebase/reconciliación, no fusionar sucesivamente 01→02→05→06 sobre la rama central.

## Validación contractual del código padre y SQL

Se leyeron directamente en `detroid` los adaptadores `lib/detroid/supabase-attempt-repository.ts`, `supabase-academic-evidence.ts`, `server.ts`, `app/api/detroid/route.ts`, y el código SQL versionado en la rama DBA:

- **Persistencia:** adaptador servidor `supabaseAttemptRepository` invoca `detroid_attempt_store` con `p_actor,p_action,p_id,p_expected,p_attempt`. La declaración SQL coincide. CAS/idempotencia se prueban en DBA.
- **Evidencia académica:** adaptador invoca `submit_detroid_case_evidence` con `p_actor,p_attempt,p_expected,p_request,p_draft,p_assistance`; firma SQL coincide, con `pending_human_review`. No atribuir certificados automáticamente.
- **Permisos:** API detrás de `detroidEnabled()`, `CODEZERO_DETROID==='1'` y `workspaceSandboxEnabled`; claves server-only. La persistencia rechaza `organizationId!==null` y el RPC SQL exige `organizationId:null`. **No existe en este PR una ruta DBA corporativa multiempresa.**
- **Contenido/UX:** el servidor del PR padre expone únicamente `FIRST_CHAPTER` y su evidencia mapeada. La versión actual no debe habilitar 24 capítulos ni widgets corporativos sin autorización, API y capa de datos revisadas.
- **Migraciones:** `supabase/config.toml` mantiene `[db.migrations] enabled = false`; falta reconstruir el baseline completo para una instalación nueva. Las dos migraciones frescas bajo `supabase/migrations/` NO deben aplicarse al QA existente. La actualización QA `20261028063750` ya está registrada y verificada **solo allí**.
- **No filtrar evidencia:** el adaptador, RLS y permisos restringen acceso a cliente; la UI nunca debe consumir `service_role` ni manejar registros sin comprobación de propietario.

Se agregó `tests/detroid-dba-crossfront-integration.test.mjs` al gate de contratos DBA para proteger esos límites. **4 comprobaciones pasaron** en una ejecución de validación JavaScript en memoria con archivos obtenidos de GitHub; **no se afirma que `node --test` se haya ejecutado en el checkout actualizado**. La última ejecución local previa del usuario (40/40 + PostgreSQL independiente PASS) precede a esta prueba nueva.

## Diferencias específicas detectadas entre 01/02/05 y 06

Se verificaron SHA de blobs de siete archivos compartidos en las ramas fuente y el Frente 06: **5 coincidencias exactas, 2 diferencias**.

- `lib/detroid/scenarios/public-catalog.ts`: el Frente 02 utiliza `Object.freeze` para la lista/cada entrada; el Frente 06 presenta una lista mutable. Ambos conservan 1 capítulo `sandbox` y 23 `unreleased`. **P0:** preservar inmutabilidad y semántica de disponibilidad al reconciliar.
- `app/components/detroid/experience/saved-attempt-comparison.tsx`: el Frente 05 importa `PresentedDecision/PresentedConsequences`; el Frente 06 deriva tipos de `SavedComparison`. La rama de integración ya documentó una adaptación intencional; **no reemplazar automáticamente el archivo con el de la fuente** sin revisión de compatibilidad y privacidad.

## Puertas de aceptación P0 antes de integración maestra

1. **Cerrada para QA:** auditoría de historial, migración incremental `20261028063750` aplicada, RLS/RPC intactos, prueba funcional y limpieza sintética verificadas.
2. **Pendiente:** rebasar o reconciliar el Frente 06 con `detroid` sin reintroducir versiones antiguas de 03/04. Conservar sólo una implementación de causalidad, escenarios, competencias y UI.
3. **Pendiente:** ejecutar conjuntamente el gate DBA actualizado, las suites de integración del Frente 06, `typecheck`, build y pruebas de rutas SSR/autorización, todo sobre un único SHA candidato. La documentación del Frente 06 reporta **62 suites preparadas, no 62 PASS**.
4. **Pendiente:** revisar el modelo multiempresa/RLS por separado. El adaptador DBA es **personal-only** y debe negar corporativos hasta implementación/revisión explícita.
5. **Pendiente:** reconciliar estrategia de baseline de instalaciones nuevas y ejecución de migraciones para producción; prohibido `supabase db push`, `migration repair` ficticio o despliegue en esta fase.
6. **No autorizado:** fusión del PR #276 o #262, publicación del capítulo 2+, activación de planes, cobranza, cambios a Stripe ni despliegue web/Android.

**Resultado:** el frente DBA no presenta choques directos de archivos con 01-06 y sus contratos esenciales coinciden con el backend existente. **No significa que 06 esté integrado o que haya QA integral del producto.** La ruta segura es revisión y pruebas en rama de integración dedicada antes de cualquier merge; mantener ambos PR DRAFT.
