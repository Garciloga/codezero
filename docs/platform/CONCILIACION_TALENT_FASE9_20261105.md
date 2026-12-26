# Fase 9 — Conciliación separada de Garciloga Talent

Fecha: 2026-11-05. Rama `feat/conciliacion-talent-servicios-20261105`. Base apilada `feat/conciliacion-growth-pasaporte-20261104` (PR #580).

## Principio
**Talent no es una bolsa de trabajo y no se incluye automáticamente en Free, Starter, Pro ni Enterprise.** Garciloga gestiona los servicios y procesos con permisos empresariales específicos, consentimiento de las personas candidatas y contratación distinta del plan educativo. Una ruta Talent en la página de capacidades **no acredita** una suscripción, un asiento, autorización para acceder a una vacante, derecho a ver un candidato ni un cobro exitoso.

## Cuatro capacidades conciliadas

| Capacidad | Ruta real | Preverificación segura | Fuente de autorización final |
|---|---|---|---|
| `talent.services.browse` | `/talent/planes` | `talent_service_entry`: vista de condiciones comerciales, no una licencia | Planes Talent, `liveBillingEnabled`, autoridad owner/admin y checkout separado |
| `talent.on_demand.request` | `/talent/on-demand` | `TALENT_ON_DEMAND_ENABLED`; entrada pública, sin suponer registro o derecho | Portal On-Demand: cuenta/correo verificado, consentimiento, orden y perfil autorizado |
| `talent.operations.track` | `/talent/operaciones/:organizationId` | `operationsEnabled` y `requireTalent(org,'vacancies.read','talent.pipeline')` | Roles Talent, flags privados, filtros de empresa y cliente, RLS por cada registro |
| `talent.intelligence.view` | `/talent/inteligencia` | `TALENT_INTELLIGENCE_ENABLED`, `requireTalent(org,'billing.read','talent.intelligence')`, rol Talent owner y bandera de empresa | API `/api/talent/intelligence`, cliente activo propio, autorización por alcance, controles de exportación y RLS |

Se corrigió el vínculo `/talent` en el inventario al **destino verificado `/talent/planes`**, evitando un enlace a una ruta `page.tsx` no encontrada.

### Clases de resultado
- `talent_service_entry`: muestra `Consultar servicio Talent`, permite abrir un servicio/planes, sin licencia, suscripción ni candidato implicados.
- `legacy_prerequisites_verified`: el actor pasó la puerta de `requireTalent` en la empresa concreta. El endpoint real vuelve a validar el acceso y el ámbito de cliente.
- `talent_access_required`: no existe un permiso/rol habilitado por los controles actuales de Talent.
- `feature_disabled` o `verification_unavailable`: bandera cerrada o evidencia insuficiente. Nunca representa una concesión.

**Importante:** este catálogo se renderiza dentro de `/teams/:organizationId/capabilities` y requiere membresía de esa empresa. Eso NO modifica el acceso público de `/talent/planes` o `/talent/on-demand`, que se rigen por sus propias reglas. Una empresa sin suscripción Talent puede consultar los planes o abrir el alta On Demand; no entra por ese hecho a operaciones o inteligencia.

### Implementación
- `lib/talent-capability-preflight.ts`: registro puro, estados y rutas confiables, sin permiso comercial inferido.
- `lib/talent-capability-preflight-server.ts`: solo server; reusa `requireTalent` con `userId` y `organizationId` comparados al contexto de `companyContext`. No acepta IDs de actor ni roles desde el navegador. No devuelve la lista privada de candidatos/clientes ni el detalle del contrato.
- `lib/capability-decision-server.ts`: prioriza el registro Talent, sin mezclarlo con `LEGACY_CAPABILITY_RULES` o los derechos Time Tracking.
- `app/teams/[organizationId]/capabilities/page.tsx` y `GET /api/company-capabilities`: etiqueta y booleano `serviceEntry` separados de `routePreflight`, `purchasePath` y `verified`. **`verified` sigue siendo true solo para las 3 capacidades Time Tracking con vínculo comercial exacto**.
- Tests `tests/talent-capability-preflight.test.mjs` y actualización de pruebas heredadas (16 estados del motor).

## Inspección de base de datos (solo metadatos)
En QA (`lfbviwinvgcydgcpfezp`) y producción (`kwfzhpapvpdatdfwhouf`) existen con RLS habilitado `talent_clients`, `talent_feature_flags`, `talent_intelligence_scenarios`, `talent_od_accounts`, `talent_od_profiles`, `talent_od_quotes`, `talent_od_requests` y `talent_vacancies`.

### Hallazgo de metadatos sobre `talent02_permissions` — corregido
Una revisión inicial de `pg_class.relrowsecurity=false` y privilegios generales parecía indicar una tabla insegura, pero **`talent02_permissions` es una VISTA (`relkind='v'`) con `security_invoker=true`**, NO una tabla. Su definición:
- lee desde `talent02_private.account_grants`;
- filtra `user_id = auth.uid()`;
- calcula los indicadores `can_operate` y `can_authorize` mediante comprobaciones de rol y estado de Talent;
- se basa en `talent02_private.account_grants`, una tabla privada con **RLS habilitado**, política de lectura `own_grant` y sin INSERT/UPDATE del rol `authenticated`.

Por tanto, las banderas `relrowsecurity=false` y los privilegios declarados de la **vista** no prueban acceso abierto a las filas privadas ni justifican aplicar `ALTER TABLE` a la vista. **No se escribió ni modificó nada en ninguno de los dos proyectos.** Aun así, queda pendiente comprobar dinámicamente las políticas bajo sesiones reales anon/cliente, y el estado de permisos efectivos de Data API. No se afirma certificación de seguridad completa.

## Cobertura de inventario
- 48 capacidades totales.
- 3 con vínculo de derecho comercial exactamente conciliado (Time Tracking).
- 39 con preverificaciones legacy (incluye `purchase_path_available` de Oportunidades, que NO concede licencia).
- 4 de Talent con lógica separada, dos entradas de servicio y dos autorizaciones empresariales.
- Solo 2 entradas Workforce continúan **planificadas** en este inventario (`workforce.timeoff.manage` y `workforce.documents.manage`): **46 de 48 capacidades clasificadas (95.8%)**. Esta cifra NO representa porcentaje de desarrollo, disponibilidad operativa, compra activa, pruebas o certificación.

## Pruebas y liberación
```sh
node --experimental-strip-types --test \
 tests/talent-capability-preflight.test.mjs \
 tests/growth-passport-capability-preflight.test.mjs \
 tests/advanced-learning-intelligence-preflight.test.mjs \
 tests/evidence-people-preflight.test.mjs \
 tests/legacy-capability-preflight.test.mjs \
 tests/capability-decision.test.mjs \
 tests/feature-catalog-navigation.test.mjs \
 tests/plan-capability-matrix.test.mjs
npx tsc --noEmit
```

Pendientes: compilación y tests reales, QA con roles Talent owner/recruiter/hiring_manager/candidate, miembros de dos organizaciones, sin flag, sin contrato, sin permiso, confidencialidad, revocación de consentimiento, cuenta On Demand sin verificación, orden sin pagar y acceso a clientes ajenos, más móvil/PC. La ausencia de estos resultados no bloquea por sí sola la preparación del PR, pero **impide afirmar certificación o producción activada**.

### Sin efectos secundarios
No se aplican migraciones, no se crean candidatos, no se activa una bolsa de trabajo, no se compran productos ni se mutan Stripe, contratos, permisos, roles o esquemas. Los flujos autorizados siguen usando los endpoints y RPC originales.

### Siguiente etapa
- Resolver las dos capacidades Workforce planificadas solo cuando tengan rutas y permisos verificables.
- Revisar y compilar el stack #573–#581 en orden, asegurar que las migraciones reales estén en ambos entornos y ejecutar QA por roles.
- Confirmar que la UI del catálogo se comporta como navegación y no como acto de licenciamiento.
