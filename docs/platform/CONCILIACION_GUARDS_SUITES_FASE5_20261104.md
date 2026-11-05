# Fase 5 — Conciliación de prerrequisitos de Academy, Prisma, Skills y People

**Base:** PR #576 `feat/motor-acceso-capacidades-20261104`. **Nueva rama:** `feat/conciliacion-guards-suites-20261104`. 

## Qué cambió
- `lib/legacy-capability-preflight.ts` mantiene un registro **de 12 rutas ya existentes** y la comprobación puramente informativa de sus prerrequisitos conocidos. Tiene resultado distinto de `permission_verified` para no convertir permisos legacy en una supuesta licencia.
- `lib/legacy-capability-preflight-server.ts` usa `companyContext` con la membresía y perfil activo del actor. Reutiliza exactamente las banderas de servidor `courseAssignmentsEnabled`, `playbooksEnabled`, `growthAdvancedEnabled`, `toolLabsEnabled`, `detroidEnabled`, `prismaExperienceEnabled`, `conversationEnabled`. Para Prisma usa adicionalmente **la sesión personal existente** (`personalDetroidSession().revalidate()`), sin utilizar `user_metadata`.
- El catálogo de capacidades empresariales incorpora el estado de la **preverificación de ruta** y enlaza a la URL legítima existente cuando pasa. Las rutas destino conservan sus reglas de RLS, privacidad, permisos de equipo, contratos, publicación y disponibilidad.
- `GET /api/company-capabilities` ahora incluye `routePreflight` separado del campo `verified`; este último sigue representando exclusivamente verificaciones de permiso comercial del grupo Time Tracking.
- Se corrigió la ruta canónica `academy.assignments.manage` para apuntar al gestor de cursos que existe en `/teams/[organizationId]/courses`, no a la pantalla legacy `/assign`.

## Cobertura

| Suite | Capacidad | Fuente de prerrequisito | Verificación final queda en |
|---|---|---|---|
| Academy | Cursos publicados | Sesión activa | Catálogo publicado y lector de cursos |
| Academy | Academia empresarial | Membresía activa en organización | RLS, visibilidad de artículos y editor |
| Academy | Asignación de cursos | Rol directivo + bandera courseAssignments | `courseAssignmentContext`, alcance de equipo y acción servidor |
| Academy | Playbooks | Membresía + bandera playbooks | `playbookContext`, RLS de documentos |
| Prisma | Capítulos | Bandera Prisma + sesión personal y revalidación | `personalDetroidSession`, capítulo/plan/historial |
| Prisma | Experiencia y árbol | Bandera experiencia + sesión Prisma | RLS propietario e intentos válidos |
| Prisma | Conversation Lab | Bandera conversación + sesión Prisma | Sesión de Prisma y validación de intentos |
| Skills | Mis competencias | Sesión activa | `accountNavigation` y lector de evidencias |
| Skills | Competencias del equipo | Rol directivo + bandera toolLabs | RPC `organization_activity_progress` con actor y organización |
| People | Organigrama | Rol directivo + membresía | `requireOrganization`, RLS de equipo |
| People | Progreso del equipo | Rol directivo + membresía | `requireOrganization` y alcance autorizado |
| People | One-on-One | Membresía + bandera GrowthAdvanced | RLS de reuniones y API de propuestas |

## Lo que NO se ha concedido
- `legacy_prerequisites_verified`: indica **solo** sesión/membresía/rol y banderas conocidas; no afirma licencia comercial, asiento, funcionamiento, contrato válido o acceso final. Es distinto de `permission_verified` de Time Tracking.
- `role_required`: la cuenta no cumple la precondición de rol que se ha clasificado. Esto **no restringe** accesos legacy especiales por grants de equipo; las rutas siguen siendo autoridad.
- `feature_disabled`: bandera de entorno desactivada, sin cambiarla.
- `personal_access_required`: la sesión Prisma no está autorizada para la persona, sin inferir el estado del contrato empresarial.
- `verification_unavailable`: error o evidencia incompleta, nunca se transforma en acceso.
- No se asignó una clave comercial nueva a Academy, Prisma, Skills ni People. Sus combinaciones por Free/Starter/Pro/Enterprise aún requieren cotejar los contratos aceptados y los sistemas heredados.

## Comprobaciones de infraestructura QA (solo lectura)
En `garciloga-qa` se verificaron las firmas de `organization_activity_progress`, `onboarding_state_v2`, `company_learning_plan`, `has_module_access` y `tt_my_context` (procedimientos públicos, `security invoker`). RLS está habilitado sobre `organization_memberships`, `organization_academies`, `organization_playbooks`, `organization_course_assignments` y `organization_team_grants`.

Estos resultados **no son pruebas de que un usuario concreto tenga acceso**, no certifican eficacia de RLS para todos los roles y no implican que una función de la suite esté desplegada en producción.

## Validaciones pendientes
```sh
node --experimental-strip-types --test tests/legacy-capability-preflight.test.mjs tests/capability-decision.test.mjs tests/feature-catalog-navigation.test.mjs tests/plan-capability-matrix.test.mjs
npx tsc --noEmit
```
Posteriormente: QA de propietario, administrador, team leader, supervisor, colaborador; grants especiales, usuarios en dos empresas, publicaciones sin contenido, PRISMA activado/desactivado, contratos activos/vencidos y análisis móvil/PC EN/PT/FR. Sin esas evidencias, dejar PR en borrador.

## Riesgos y próximos pasos
1. Los permisos de equipos de `organizationView` tienen grants personalizados: esta capa usa una regla directiva conservadora para generar enlaces, sin negar acceso directo que la ruta sí autorice.
2. En Skills la RPC del backend aporta el alcance definitivo. Nunca basta solo con detectar el rol desde una membresía.
3. Completar conciliación de ProjectProof, certificaciones, onboarding, mensajería Enterprise y Talent requiere analizar reglas operativas y acuerdos contractuales distintos.
4. Este PR no añade SQL ni muta Stripe, permisos, contratos o licencias; por tanto no modifica la superficie de autorización real.
