# Fase 7 — Formación avanzada, Prisma y Business Intelligence

Fecha de implementación: 2026-11-04. Rama: `feat/conciliacion-formacion-inteligencia-20261104`. Base apilada: `feat/conciliacion-evidencia-personas-20261104` (PR #578).

## Propósito
Conciliar **12 rutas operativas adicionales** con sus banderas reales, membresía y evidencia de licencia vigente, sin alterar los controles de autorización que ya ejecutan las páginas y APIs.

Esta etapa **no entrega una nueva licencia** ni un permiso. Su resultado `legacy_prerequisites_verified` solo informa que los requisitos iniciales de la ruta se superaron; cada destino sigue comprobando contrato, alcance, RLS, elegibilidad y disponibilidad.

## Reglas añadidas

| Capacidad | Fuente de preflight | Autoridad final |
|---|---|---|
| `academy.positions.learn` | Perfil activo + `roleTrainingEnabled` | `roleTrainingSession` y controles por puesto/organización |
| `academy.practice.start` | Sesión y membresía activa | Página de práctica, secciones individuales, gates propios |
| `academy.workshops.join` | Perfil activo + `workshopsEnabled` | RLS de talleres, capacidad e inscripción |
| `academy.campaigns.manage` | Liderazgo + `courseAssignmentsEnabled` + dependencia de asignaciones | `courseAssignmentContext`; campañas ampliadas condicionadas por `growthAdvancedEnabled` |
| `prisma.evidence.review` | `prismaAcademyEnabled` + sesión personal Prisma revalidada + capítulo | `personalPrismaLearning` y permisos de evidencia |
| `people.performance.review` | `performanceReviewsEnabled` + `has_module_access(p_org,'performance_reviews')` del actor autenticado | `/desempeno`: pertenencia vigente, ficha de ciclo y RLS de evaluaciones |
| `intelligence.analytics.open` | Perfil activo | `AnalyticsScreen`, ámbito individual y rol owner/admin para informes de empresa |
| `intelligence.learning_roi.view` | Owner/admin + miembro **employee** + `workspaceEnabled` | `/impact`, estudios/planes de la empresa autorizada |
| `intelligence.talent_radar.view` | Líder de equipo | `organizationView`, evidencias filtradas y privacidad por tamaño de grupo |
| `intelligence.readiness.view` | Líder + `toolLabsEnabled` | RPC `organization_activity_progress` y alcance del actor |
| `intelligence.succession.view` | Miembro **employee** + `workspaceEnabled` | `/succession`, privacidad, nominaciones con consentimiento y rol admin para cambios |
| `intelligence.monthly.view` | Líder | `loadMonthlyReport`, RLS y filtro de equipo realmente visible |

### Distinción especial: Desempeño
El módulo original `/desempeno` hace llamadas a `has_module_access` con la clave **`performance_reviews`**. La Fase 7 reutiliza esa **misma** llamada desde `ctx.supabase` (sesión del actor), pero conserva `entitlementKey=null` en `FEATURE_CATALOG`: no se ha cotejado ese permiso contra el catálogo comercial, el checkout y sus condiciones contractuales. No debe interpretarse como incluido en ningún plan o producto, ni hacer `verified=true` en el API de catálogo.

- El servidor devuelve `entitlement_required` si el RPC dice `false`.
- Devuelve `verification_unavailable` si el RPC falla, carece de evidencia o no puede validarse la respuesta.
- El acceso solo muestra un enlace interno. La página de desempeño verifica de nuevo cada operación.

### Privacidad de datos de personas
El nuevo preflight exige `member_kind==='employee'` para sus reglas de audiencia laboral (Learning ROI y sucesión). Es intencionalmente conservador: en onboarding personal la ruta antigua excluye `partner`; la nueva clasificación de enlaces requiere la condición explícita de empleado, **sin modificar la ruta antigua**. Para radar, readiness y reporte mensual, la autorización real sigue en `organizationView` o el RPC del servidor, no se sustituye por un rol de la tabla.

### Validación SQL de infraestructura, solo lectura
Se consultaron **QA** (`garciloga-qa`) y **producción** (`codezero`) sin seleccionar datos de usuarios ni modificar registros. En ambas:
- existen `public.perf_review_cycles`, `public.perf_reviews` y `public.organization_module_entitlements`;
- RLS está habilitado en ciclos y evaluaciones de desempeño;
- `authenticated` puede ejecutar `public.has_module_access(uuid,text)`;
- `public.organization_messages` falta en QA y existe en producción, diferencia detectada en la fase anterior y todavía pendiente de migración controlada.

Esto verifica la **estructura**, no derechos efectivos de ningún usuario ni ejecución funcional de los flujos.

## Cobertura general
- **48 capacidades registradas**, sin agregar títulos, rutas futuras o SKU inventados en esta fase.
- **3** permisos comerciales exactos, correspondientes a Time Tracking.
- **32** rutas con preflight operativo heredado (incluido Desempeño con verificación de licencia en RPC, pero sin SKU comercial conciliado).
- **13** capacidades aún sin dicha conciliación: `skills.passport.view`; 6 funciones de Growth & Career; 2 de Workforce planificadas; y 4 de Talent con operación/cobro independiente.

La cobertura **35/48 = 72.9%** mide clasificación técnica de prerrequisitos, **no** porcentaje de desarrollo, certificación ni disponibilidad en producción.

## Seguridad y no regresión
- Ninguna migration, RLS, SQL de escritura, asignación de licencia, contrato, precio, Stripe ni API de negocio existente se modifica.
- No se consulta `user_metadata`; el actor se obtiene de la sesión de `companyContext`.
- El backend usa `ctx.supabase.rpc('has_module_access',...)` para rendimiento/performance, sin `createAdminSupabase` en la nueva vía de lectura.
- Se preserva el `enterpriseMessagingContractPreflight` (requiere un RPC server-only + tabla RLS legible) de la fase 6.
- `company-capabilities` conserva `verified` para permisos comerciales comprobados y `routePreflight` para los prerrequisitos de rutas heredadas; no se mezclan.
- No se conceden enlaces para IDs, ámbitos o UUID externos arbitrarios. No se bloquean los endpoints anteriores cuando el preflight desconoce sus permisos.

## Pruebas añadidas y pendientes
Se incorporó `tests/advanced-learning-intelligence-preflight.test.mjs` para probar los 12 ID, banderas apagadas, rol learner vs. líder, administración de ROI, empleado vs. partner, licencia de desempeño `true/false/null`, dependencia Prisma y campañas, enlaces seguros y separación de `verified` vs. `routePreflight`. Se actualizaron los tests heredados de fases 5 y 6 para 32 reglas.

Solicitar CI y `tsc`, antes de merge:
```sh
node --experimental-strip-types --test \
 tests/advanced-learning-intelligence-preflight.test.mjs \
 tests/evidence-people-preflight.test.mjs \
 tests/legacy-capability-preflight.test.mjs \
 tests/capability-decision.test.mjs \
 tests/feature-catalog-navigation.test.mjs \
 tests/plan-capability-matrix.test.mjs
npx tsc --noEmit
```
QA autenticado con owner/admin/manager/supervisor/learner/partner, plan/seat con y sin `performance_reviews`, contrato vencido, dos empresas, visual PC/móvil y accesibilidad en ES/EN/PT/FR. La verificación de casos reales no se deduce del resultado de los tests unitarios.

## Próximo frente
Cerrar `skills.passport.view` y Growth & Career, conservando sus contratos y consentimientos personales. Talent requiere conciliación comercial y de permisos por orden/empresa **independiente**. Las dos entradas Workforce futuras permanecen planificadas hasta que exista ruta verificada. Resolver por separado la disparidad de schema `organization_messages` de QA, utilizando la migración correcta ya existente.
