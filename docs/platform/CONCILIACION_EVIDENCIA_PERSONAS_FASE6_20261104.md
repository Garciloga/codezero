# Fase 6 — Evidencias, certificados, onboarding y mensajería Enterprise

Fecha de inicio: 2026-11-04. Base: `feat/conciliacion-guards-suites-20261104` (fase 5). Rama: `feat/conciliacion-evidencia-personas-20261104`.

## Objetivo
Completar la conciliación de **ocho capacidades adicionales** que ya usan rutas y autorizaciones distintas. No convertir una pantalla existente en una licencia nueva ni dar por implementadas funciones no certificadas.

## Cambios implementados
- **3 funciones nuevas en el catálogo:** `skills.credentials.internal` (credenciales internas empresariales), `skills.evidence.team` (matriz de evidencias revisadas) y `people.onboarding.personal` (incorporación individual). Se distinguen de certificación oficial, ProjectProof y onboarding directivo.
- **8 nuevas reglas de preflight:** ProjectProof personal y empresarial, certificados personales, credenciales empresariales, evidencia validada del equipo, onboarding individual y empresarial, y mensajes Enterprise.
- La nueva categoría `workspace` reutiliza `workspaceEnabled` para certificados e identidades empresariales.
- `employeeAudience` valida mediante sesión RLS la membresía activa y `member_kind != 'partner'` antes de proponer acceso al onboarding personal; la ruta mantiene su validación `onboarding_state_v2`.
- `enterpriseMessagingContractPreflight` utiliza en el servidor la misma `company_learning_plan(p_actor,p_org)` que el comunicador actual, con el `user.id` de `companyContext`, nunca desde el navegador. Además verifica que el usuario autenticado pueda consultar `organization_messages`; la ausencia de tabla o acceso se reporta como **verificación no disponible**, no como permiso.
- Estados adicionales: `contract_required` y `audience_required`. Nunca se convierten en concesión de plan o licencia.
- La interfaz y el endpoint de capacidades conservan `verified` para los derechos comerciales comprobados de Time Tracking, y `routePreflight` para las rutas legacy.

## Fuentes de autorización que se conservan

| Función | Preverificación | Autorización final |
|---|---|---|
| ProjectProof personal | Perfil activo y membresía | Portafolio y evidencia personal autorizada |
| ProjectProof empresarial | Rol directivo, membresía y dependencia personal | `organizationView`, listado permitido y revisión humana |
| Certificados personales | Sesión activa + workspace habilitado | `certificates` y `certificate_publications` con `user_id` y RLS |
| Credenciales internas | Membresía activa + workspace habilitado | `organization_credentials` / `organization_credential_awards`; permisos para expedir o revocar propios de API |
| Evidencias de equipo | Rol directivo + membresía | `loadCompetencyMatrix`, `organizationView` y RLS de historial |
| Mi onboarding | Membresía de empleado + bandera toolLabs | RPC `onboarding_state_v2` limitada al actor |
| Onboarding empresarial | Rol directivo + bandera toolLabs | RPC `onboarding_state_v2`, `can_manage`, permisos y auditoría |
| Comunicador empresarial | Membresía + contrato Enterprise verificado + tabla accesible | Contrato vigente, canales de equipo, team grants y permisos de envío/lectura |

## Evidencia real en bases de datos (consulta de metadatos únicamente)
- **QA** (`garciloga-qa`): tablas `certificates`, `certificate_publications`, `learning_project_review_runs`, `organization_credentials`, `organization_credential_awards`, `organization_contracts`, `organization_memberships` presentes con RLS habilitado.
- En QA, `public.company_learning_plan(uuid,uuid)` y `public.onboarding_state_v2(uuid,uuid,uuid)` existen, son `security invoker` y no permiten ejecución directa al rol `authenticated`: sus rutas actuales las invocan desde el servidor bajo comprobaciones de contexto.
- **Diferencia QA/producción detectada:** `public.organization_messages` **no existe en QA** (`to_regclass = NULL`), pero **sí existe en producción**. El nuevo preflight comprueba accesibilidad con la sesión RLS para no anunciar que la mensajería funciona en un entorno que carece de almacenamiento.
- No se cambiaron ni desplegaron migraciones. Resolver la ausencia de `organization_messages` en QA es una tarea de paridad de esquema independiente, que requiere localizar la migración correcta y aplicarla de forma controlada.

## Cobertura de inventario
- 48 capacidades funcionales documentadas (45 previas + 3 nuevas).
- 3 derechos Time Tracking con vínculo comercial exacto.
- 20 rutas legacy con prerrequisitos **informativos**, no licencias comerciales.
- 25 capacidades restantes sin esta clasificación operativa (incluye funciones planificadas).
- Esta cobertura es **clasificación técnica**, no porcentaje de software completado o certificado.

## Seguridad y compatibilidad
1. Sin SQL nuevo, tablas nuevas, modificación de RLS, Stripe, precios, asientos ni activaciones.
2. Sin roles o actor IDs aportados por el cliente. Solo `companyContext` y `ctx.user.id` identifican a la persona.
3. El servicio para Enterprise se encapsula en `lib/enterprise-contract-preflight-server.ts`, sin exponer el cliente privilegiado en el componente ni en el endpoint público.
4. Una respuesta `legacy_prerequisites_verified` solo habilita un enlace: la ruta destino continúa como autoridad, incluyendo la visibilidad de equipos, consentimientos, contratos, estatus de certificado y revisión humana.
5. Las funciones no mapeadas permanecen operando bajo sus controles existentes; la nueva matriz no los bloquea.
6. La organización interna no recibe una excepción comercial automática ni bypass de la nueva capa.

## Pruebas incorporadas
```sh
node --experimental-strip-types --test \
 tests/evidence-people-preflight.test.mjs \
 tests/legacy-capability-preflight.test.mjs \
 tests/capability-decision.test.mjs \
 tests/feature-catalog-navigation.test.mjs \
 tests/plan-capability-matrix.test.mjs
npx tsc --noEmit
```
Aún falta comprobar los resultados reales de ejecución y probar sesiones autenticadas con owner, admin, supervisor, learner y partner en ambas empresas. Verificar QA con contrato Enterprise/no Enterprise, y mensaje en canal propio/ajeno; revisar escritorio y móvil (es, en, pt, fr).

## Siguiente frente
1. Reconciliar permisos de formación, campañas, revisión humana y reportes empresariales pendientes.
2. Resolver paridad de migraciones QA sin alterar producción a ciegas.
3. Certificar primero el lote de PR apilados antes de afirmar paridad comercial o desplegar.
