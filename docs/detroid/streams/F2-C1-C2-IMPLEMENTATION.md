# C1 y C2 · Implementación candidata (autorizada por el propietario, 27 oct 2026)

Rama: `work/detroid-262-f2-c1-c2` (desde `work/detroid-262-intelligence`). Trabajo de F2 hecho por F4 con autorización explícita. **Nada instalado en Supabase remoto, sin flags activados, sin despliegue.** F2 conserva la decisión de adoptarlo, cambiarlo o reemplazarlo.

## C2 · Experiencias Detroid en el pasaporte — sin SQL nuevo

- `lib/detroid/passport-experiences.ts`: `readOwnPassportExperiences(actor, organizationId, deps)` recorre el índice privado existente (`list_detroid_attempts`, máx. 5 páginas de 10) y la lectura por id (`detroid_attempt_store` `read`); ambos verifican el perfil activo en cada llamada. Solo intentos propios, contexto personal, terminados y con escenario + mapping aprobados → `proposeDecisionEvidence` → `passportDetroidExperiences`.
- Organización: devuelve `supported:false` (el almacén actual rechaza contextos de organización), nunca vacío silencioso.
- `lib/detroid/server.ts`: `ownDetroidExperiences(org)`; las políticas de escenario y mapping de confianza se extrajeron (`trustedScenario`, `trustedMapping`) y las comparten el servicio de intentos y el pasaporte.
- `app/components/enterprise/competency-detroid-experiences.tsx` + sección en `/pasaporte` (fallo de lectura ⇒ sección oculta, nunca el pasaporte). No muestra comandos, opciones ni justificaciones; texto "práctica · revisión pendiente", sin niveles ni certificados. ES/EN/PT/FR.
- Activación: la existente de Detroid (`CODEZERO_DETROID=1` + sandbox). Sin cambio de alcance.

## C1 · Controles durables de recomendaciones

- `supabase/local_qa_drafts/learning_recommendation_controls.DRAFT.sql`: tabla `public.learning_recommendation_controls` (clave persona + contexto + actividad; `request_id` único por persona; `snoozed ⇔ until`), RLS de lectura **solo propia y con contexto vivo** (perfil activo; membresía activa en organización activa), sin política para líderes. Escrituras solo por `set_recommendation_control` / `clear_recommendation_control` (`security definer`, `search_path=''`, identidad `auth.uid()`), con idempotencia por `request_id` (`REQUEST_CONFLICT` si cambia el contenido) y límites de posposición (≤90 días) validados en BD.
- `lib/learning-recommendation-controls.ts`: decodificación estricta, escritura y lectura con el cliente RLS de la sesión; flag `GARCILOGA_RECOMMENDATION_CONTROLS=1` (apagado por defecto).
- `app/api/recommendation-controls/route.ts`: `POST` con origen confiable, `application/json`, cuerpo ≤2 KB, rate limit 60/10 min, sesión obligatoria; 404 si el flag está apagado.
- `lib/learning-recommendations-reader.ts`: con el flag activo, lee los controles propios y el recomendador los aplica en servidor; si la lectura falla, sigue sin controles de servidor. `competency-recommendations.tsx`: siempre guarda en el dispositivo y, con el flag, también en servidor (un fallo conserva la decisión local).

## QA ejecutado (local)

| Comprobación | Resultado |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| `tests/f2-c1-recommendation-controls.test.mjs` (SQL DRAFT real en PGlite, rol `authenticated`) | 5/5 PASS: persistencia por contexto, reintento idempotente, conflicto, borrado; pares y líder no ven controles; escritura directa denegada; no miembro, membresía/perfil inactivos y sin sesión denegados; límites en BD; decodificación estricta; flag apagado por defecto |
| `tests/f2-c2-passport-experiences.test.mjs` (almacén DRAFT real + adaptadores reales en PGlite) | 4/4 PASS: una experiencia por familia de caso, inconclusos omitidos, intentos ajenos fuera, perfil inactivo denegado por el almacén, organización `supported:false`, versión sin mapping omitida, paginación acotada, render 4 idiomas |
| `tests/f4-*` + `tests/f2-*` + `tests/detroid-*` | 194/194 PASS (antes de añadir la prueba de render C2) |
| `npm test` | 1932/1936; 4 fallos preexistentes de `detroid` (F4 §8) |
| `npm run build` | PASS, 225/225 |

No ejecutado: Supabase remoto, Auth/JWT real, advisors, Chromium/E2E, Android. PGlite valida semántica SQL/RLS local, no el proyecto remoto.

## Para adoptar (F2)

1. Revisar y migrar la SQL de C1 (expand) en sandbox; ejecutar advisors; activar `GARCILOGA_RECOMMENDATION_CONTROLS=1` solo en sandbox.
2. C2 no requiere migración; depende de que el almacén de intentos esté instalado donde se active Detroid.
3. Contexto de organización para C2 requiere ampliar el almacén de intentos (fuera de este alcance).

## Revisión posterior (27 oct 2026)

- **C2:** las lecturas de cada página (≤10) se hacen en paralelo; cada una sigue verificando el perfil vivo. Máximo 5 páginas por render.
- **C1 · límite conocido:** la idempotencia compara con el `request_id` vigente de la fila. Si una petición antigua se reintenta *después* de que otra más nueva sobrescribió el control, se reaplica (último en escribir gana). Impacto bajo (solo preferencias propias de visualización) y el cliente no reintenta, pero F2 debería añadir una bitácora de `request_id` procesados si adopta la tabla.

## C5 · Conjunto autorizado para la cobertura de equipo (autorizado 27 oct 2026)

- `supabase/local_qa_drafts/training_coverage_targets.DRAFT.sql`: `public.training_coverage_targets(p_org)` (`security definer`, `search_path=''`, identidad `auth.uid()`) devuelve solo ids de `codezero_private.organization_access` para el viewer en esa organización — la misma autoridad que `training_history_read` y `team_members_read` — con guardas de contexto vivo: perfil activo, membresía activa de viewer **y** target, organización activa.
- `lib/competency-coverage-server.ts`: `viewerTeamCoverage(org, filters, dates)` obtiene el conjunto con esa función y llama a `readTeamCoverageSeries` (lectura RLS, supresión mínima y complementaria, sin filas por persona). Flag `GARCILOGA_TEAM_COVERAGE=1`, apagado por defecto. **Sin página cableada** (las vistas `/teams/*` no son de F4; propuesta de integración en F4 §10).
- **Decisión:** no se creó RPC agregada con conteos (punto 3 de C5): reimplementaría la regla canónica en SQL. F4 calcula sobre la evidencia que RLS autoriza.
- **Pruebas (PGlite):** `tests/f2-c5-coverage-targets.test.mjs` 4/4 PASS — paridad exacta con `training_history_read`, sin fuga desde otra organización, miembros sin filas de acceso y anónimos vacíos, target retirado excluido, viewer/perfil/organización inactivos ⇒ vacío, flag apagado por defecto.
- **Global:** `npm run build` PASS (225/225); `npm test` sin fallos nuevos (mismos 4 preexistentes de `detroid`).
- **Para adoptar (F2):** migrar la función en sandbox, advisors, activar el flag solo en sandbox y cablear la sección en la vista empresarial elegida.

## C3 · Exportación privada y revocable del pasaporte (autorizado 27 oct 2026)

- `supabase/local_qa_drafts/passport_exports.DRAFT.sql`: `passport_exports` (solo hash SHA-256 de 32 bytes del token, caducidad ≤30 días, `revoked_at`, idempotencia por `request_id`) y `passport_export_access` (bitácora de cada acceso con `served/expired/revoked/context_inactive`). Crear y revocar con `auth.uid()`; el titular ve sus exportaciones pero **nunca** el hash. `resolve_passport_export` solo para `service_role`: desconocido, caducado, revocado o contexto perdido devuelven lo mismo (`unavailable`). Perder la membresía o desactivar perfil/organización revoca en la práctica.
- **Defecto encontrado y corregido durante QA:** la idempotencia comparaba token y caducidad, que el servidor regenera en cada reintento ⇒ todo reintento legítimo era conflicto. Ahora compara la intención (contexto, alcance, formato) y el reintento devuelve la exportación original **sin volver a revelar el token**.
- `lib/passport-export.ts`: token `base64url` de 32 bytes aleatorios; alcance estricto (competencias, ventana de fechas, partes `levels/cases/timeline`); documento JSON construido al servir desde la evidencia actual con la vista canónica: aviso `not_a_certificate_or_diploma`, distinción práctica/provisional/revisada, versión de definiciones y perfil; sin ids internos, claves de caso ni revisores.
- `lib/passport-export-server.ts` + `app/api/passport-exports` (`POST create|revoke`, sesión RLS, rate limit 10/h) y `app/api/passport-exports/view` (`GET` con el token en cabecera `x-passport-token`, nunca en la URL; `noindex`, `no-store`, rate limit por IP; 404 uniforme). La lectura de evidencia al servir usa `service_role` **solo** tras resolución válida y limitada al titular y su contexto. Flag `GARCILOGA_PASSPORT_EXPORT=1`, apagado. PDF y firma criptográfica: diferidos (requieren modelo de amenaza).
- **Pruebas:** `tests/f2-c3-passport-export.test.mjs` 5/5 PASS.

## C4 · Persistencia del laboratorio corporativo (autorizado 27 oct 2026)

- `supabase/local_qa_drafts/corporate_lab.DRAFT.sql`: criterios sembrados de la plantilla aprobada (paridad probada con `LAB_CASE_TEMPLATES`), propuestas (una abierta por persona/plantilla; aceptar/descartar no crea asignación), corridas y participantes, revisiones por participante y criterio **append-only** con revisión optimista (las correcciones conservan historial), resultado compartido sin columna de persona.
- Líder = fila viva en `organization_access` hacia la persona + rol owner/admin/manager/supervisor (nunca uno mismo); criterio con `reviewer_role='admin'` exige owner/admin. Revisor ≠ participante. Resultado compartido solo por quien lidera a todos los participantes y no participa.
- **Defecto encontrado y corregido durante QA:** recursión infinita de RLS entre `lab_runs` y `lab_participants`; se resolvió con funciones `security definer` de visibilidad (`lab_can_see`, `lab_run_visible`).
- `lib/corporate-lab-store.ts`: valida contra el catálogo aprobado antes de llamar a la BD (plantilla conocida, competencias dentro de la plantilla, ids, longitudes); errores como promesas rechazadas. Flag `GARCILOGA_CORPORATE_LAB=1`, apagado. Sin rutas API ni UI (pertenecen a F3).
- **No incluido:** conciliación de revisiones con `learning_evidence_history` (B2) y creación de asignaciones al aceptar (flujo existente del líder).
- **Pruebas:** `tests/f2-c4-corporate-lab.test.mjs` 5/5 PASS — paridad de criterios; propuestas solo de líderes, idempotentes, únicas, invisibles para la persona y compañeros; decisión irrepetible; corridas sin liderar a todos rechazadas; corrección obsoleta rechazada; autorrevisión, criterio inventado y líder de otra empresa rechazados; sin UPDATE/DELETE de revisiones; participantes no se ven entre sí; resultado compartido único y no atribuible; líder u organización inactivos sin escritura.

## Estado global de la rama (C1, C2, C3, C5, C4)

`tests/f2-*` + `tests/f4-*` 77/77 PASS · `npx tsc --noEmit` PASS · `npm run build` PASS (225/225) · `npm test` 1946/1950 con los mismos 4 fallos preexistentes de `detroid` · auditoría de traducciones sin problemas nuevos. Nada instalado en remoto; todos los flags apagados.
