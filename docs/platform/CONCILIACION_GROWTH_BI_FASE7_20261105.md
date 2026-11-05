# Garciloga 360° — Fase 7: Growth + Inteligencia (2026-11-05)

## Objetivo y alcance
Continuación de fases 1–6 (#573–#577, #587). Once nuevas preverificaciones read-only de navegación en rutas **ya existentes**. No se inventan derechos comerciales ni se sustituyen controles de páginas, APIs, consentimientos, RLS o RPC.

## Rutas conciliadas (11)
| Función | Ruta | Preflight | Control vigente en destino |
| --- | --- | --- | --- |
| growth.plan90.view | /plan-90 | persona miembro activo | accountNavigation, perfil activo, entrenamiento personal y evidencias antes de ofrecer metas; una propuesta no es un plan aprobado |
| growth.plan90.team | /teams/:org/growth-plan | owner/admin/manager/supervisor | trainingPlanContext y gestión de personas autorizadas, aceptación del colaborador |
| growth.mobility.view | /growth/mobility | perfil activo + roleTrainingEnabled | trainingPerson y pertenencia verificada; metas privadas, sin cambios laborales automáticos |
| growth.mentoring.personal | /mentoring | email confirmado | socialSession, filtrado de sesiones y confirmación/pago separados |
| growth.mentoring.team | /teams/:org/mentor-match | membresía activa + growthAdvancedEnabled | miembro actual, consentimiento bilateral y my_colleagues(p_actor,p_org) |
| intelligence.analytics.open | /analytics | perfil activo | AnalyticsScreen vuelve a comprobar sesión/empresa y restringe vista corporativa a owner/admin |
| intelligence.learning_roi.view | /teams/:org/impact | owner/admin + member_kind=employee | verificación original de rol activo/empleado y endpoints de estudios |
| intelligence.talent_radar.view | /teams/:org/radar | owner/admin/manager/supervisor | organizationView + filtros del equipo + umbral de privacidad |
| intelligence.readiness.view | /teams/:org/readiness | miembro + toolLabsEnabled | organization_activity_progress(p_actor,p_org) y visibilidad individual |
| intelligence.succession.view | /teams/:org/succession | member_kind=employee | el empleado solo ve sus nominaciones; solo owner/admin gestiona candidaturas y requiere consentimiento |
| intelligence.monthly.view | /teams/:org/monthly | owner/admin/manager/supervisor | loadMonthlyReport + organizationView, alcance autorizado por RLS |

## Datos de sesión
- `emailConfirmed`: derivado de `ctx.user.email_confirmed_at` (getUser), no de entradas del cliente. Si no confirmado: `email_confirmation_required`.
- `organizationMemberKind`: consulta `organization_memberships.member_kind` con el Supabase del actor autenticado, filtrado por organización, usuario y active. Error, lectura imposible o valor ausente: `verification_unavailable`. Valores distintos de `employee`: `company_employee_required`.
- La fuente `ownerEmployee` requiere ambos requisitos: rol owner/admin y membresía employee.
- Consultas exclusivamente de lectura; el guard original vuelve a autorizar cada operación.

## Excepciones pendientes
`growth.opportunities.view` **no se activa** por una membresía genérica: su acceso comercial proviene de `hasOpportunitiesAccess`, `opportunitiesIncluded` y un complemento individual `account_addons` con vigencia; requiere conciliación individual expresa para no regalar ni negar acceso pagado. No se registra en LEGACY_CAPABILITY_RULES.

Ninguna ruta preflight equivale a un derecho contractual garantizado. Las vistas con `organizationView` pueden tener grants que no se modelan en la sugerencia del catálogo; siguen vigentes directamente en el módulo.

## Cobertura acumulada
- 29 preverificaciones legacy + 3 acciones Time Tracking con contrato/permisos comprobables = **32 de 45** funciones con diagnóstico específico.
- Las 13 restantes mantienen los controles originales; no se declara acceso gratuito ni se permite saltarse los guardas.

## QA y liberación pendientes
Ejecutar realmente: `node --experimental-strip-types --test tests/legacy-capability-preflight.test.mjs tests/capability-decision.test.mjs`, `npm run typecheck`, `npm run build`, matrices autenticadas de roles y contratos; verificar Vercel preview y despliegue. Las E2E no son un bloqueo automático. Esta rama depende de #587 y no constituye despliegue ni activación comercial.
