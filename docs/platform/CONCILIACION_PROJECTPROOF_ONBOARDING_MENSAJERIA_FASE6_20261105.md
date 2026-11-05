# Garciloga 360° — Fase 6: evidencia, onboarding y mensajería (2026-11-05)

## Objetivo
Conciliar las rutas EXISTENTES de ProjectProof, Pasaporte, Certificados, Onboarding y Comunicador con el catálogo de suites, sin otorgar contratos, licencias, asientos ni modificar los permisos finales. Basado en la fase 5, PR #577.

## Seis nuevas preverificaciones (18 legacy en total)
| Feature ID | Ruta ya existente | Precondición de navegación | Control final que sigue vigente |
| --- | --- | --- | --- |
| skills.projectproof.personal | /project-proof | perfil personal activo y membresía actual | accountNavigation, personalPortfolioData y consentimiento para publicar |
| skills.projectproof.team | /teams/:organizationId/project-proof | rol owner/admin/manager/supervisor y dependencia de ruta personal | organizationView, alcance del equipo y revisión humana; permisos especiales del equipo pueden existir y se conservan en la ruta |
| skills.passport.view | /pasaporte | sesión y perfil activos | datos propios y filtros de user_id/subject_id |
| skills.certificates.view | /certificates | sesión activa y workspace habilitado | Supabase RLS y consultas solo de certificados del actor; la emisión no es automática |
| people.onboarding.manage | /teams/:organizationId/onboarding | membresía activa y toolLabsEnabled | onboarding_state_v2 (p_actor), can_manage por persona; set_onboarding_milestone_v2 vuelve a autorizar cada cambio |
| people.messages.open | /teams/:organizationId/messages | membresía activa; company_learning_plan(p_actor,p_org) = enterprise | filtros de canales, team membership/grants, permisos de envío y RPC send_company_message/remove_company_message |

## Límites intencionales
- `legacy_prerequisites_verified` significa **puede intentar acceder a la ruta existente**, NO permiso comercial, certificación de evidencias, lectura de todos los empleados ni garantía de disponibilidad.
- El plan Enterprise para mensajes solo se comprueba con `company_learning_plan` usando actor y organización reales de la sesión; fallo/error/resultado inesperado = `verification_unavailable`. Una respuesta válida diferente de `enterprise` = `entitlement_required` (no confundir falta de plan con módulo apagado).
- ProjectProof de equipo usa la lista conservadora de roles de supervisión como indicador; un grant de visibilidad más específico puede existir en `organizationView`. El catálogo no revoca, bloquea ni sustituye los grants.
- Onboarding se marca como disponible para navegación de un miembro con `toolLabsEnabled`, pero eso NO concede permiso para confirmar hitos; `can_manage` y `set_onboarding_milestone_v2` aplican por persona.
- Certificados y pasaporte son registros personales; no se publican automáticamente ni equivalen a títulos oficiales.
- No se cambian políticas RLS, SQL, pagos, contratos ni migraciones. Las páginas/endpoints originales conservan sus guards.

## Comprobaciones
- Prueba de catálogo de 18 reglas legacy + 3 Time Tracking con permiso y derecho identificados.
- Casos de roles learner vs supervisión, flags falsos o indeterminados, dependencias, enlaces internos con UUID validado y verificación Enterprise.
- Aserciones estáticas de los guards de las rutas y acciones de ProjectProof, certificados, onboarding y mensajería.
- Aún requieren ejecución real: `node --experimental-strip-types --test tests/legacy-capability-preflight.test.mjs tests/capability-decision.test.mjs`, `npm run typecheck`, `npm run build`; validación autenticada por rol, CI y preview.

## Estado
Desarrollo en rama de integración dependiente de #577. Ningún cambio de este documento implica producción ni justifica activar cobros o accesos sin contrato.
