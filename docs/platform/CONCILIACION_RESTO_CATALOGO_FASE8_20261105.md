# Garciloga 360° — Fase 8: Academy, Prisma, desempeño, Oportunidades y Talent
**Fecha:** 2026-11-05
**Dependencia:** PR #588 y cadena #573–#577, #587.

## Alcance comprobado en código
Se añaden 11 diagnósticos **de navegación** a las 29 rutas ya conciliadas. La mayoría son `legacy_prerequisites_verified`, es decir: una persona puede intentar abrir la ruta; allí permanecen los controles completos. La ruta pública `/talent` estaba cubierta por `app/talent/[[...path]]/page.tsx` (redirigía antes). La portada de descubrimiento, bilingüe ES/EN, se integró **en ese catch-all existente**, manteniendo redirecciones de enlaces heredados; el archivo separado `app/talent/page.tsx` se retiró después de que una compilación de Vercel revelara conflicto de especificidad de rutas.

| Capacidad | Ruta | Requisito de navegación | Seguridad y comercialización que quedan en destino |
| --- | --- | --- | --- |
| academy.positions.learn | /role-training | persona activa + roleTrainingEnabled | roleTrainingSession y filtros por puesto y membresía |
| academy.practice.start | /practicar | persona activa | cada simulador/laboratorio posee su propia bandera y permisos |
| academy.workshops.join | /workshops | persona activa + workshopsEnabled | plazas, registro, asistencia, ventanas de ejercicio y RLS |
| academy.campaigns.manage | /teams/:org/training-campaigns | rol de supervisión + courseAssignmentsEnabled; depende de asignaciones | courseAssignmentContext: solo alumnos y progresos visibles |
| prisma.evidence.review | /detroid/academia | identidad Prisma verificada + prismaAcademyEnabled; depende de capítulos | personalPrismaLearning, revalidación de identidad y plan, evidencias personales |
| people.performance.review | /desempeno?empresa=:org | performanceReviewsEnabled + `has_module_access(p_org,p_entitlement:'performance_reviews')=true` | permisos de ciclos/revisiones bajo Supabase RLS; clave comercial existente `performance_reviews`, no nuevo producto inventado |
| growth.opportunities.view | /oportunidades | opportunitiesEnabled | `hasOpportunitiesAccess` valida inclusión por plan o complemento personal activo; acceso de pago **no inferido**, pantalla de compra cuando aplica |
| talent.services.browse | /talent | portal informativo con enlace real | precios, checkout y límites propios de Talent, sin contratar ni conceder derechos por navegar |
| talent.on_demand.request | /talent/on-demand | TALENT_ON_DEMAND_ENABLED | autorización de pedidos/pagos independiente, cobro live separado por verificaciones legales, fiscales y de Stripe |
| talent.operations.track | /talent/operaciones | operationsEnabled + requireTalent(org,'vacancies.read','talent.pipeline') | el endpoint y vista vuelven a validar rol/flag/tenant, contrato propio |
| talent.intelligence.view | /talent/inteligencia | TALENT_INTELLIGENCE_ENABLED + requireTalent(org,'billing.read','talent.intelligence') + propietario Talent y bandera de tenant activa | API vuelve a validar empresa cliente, perfil propietario, flags y exportación autorizada; no son predicciones automáticas |

## Precauciones de seguridad
- `companyContext` primero valida la identidad y empresa actual. `performance_reviews` se consulta con el cliente autenticado, sin confiar en roles de navegador.
- Talent reutiliza el guard existente `requireTalent` (identidad, contrato, rol y bandera propia). Un error de permisos devuelve `talent_access_required`; un error no clasificable se presenta como `verification_unavailable`. No se registra un derecho Talent como asiento SaaS.
- On Demand y Oportunidades jamás se muestran como incluidos en el plan empresarial por esta navegación. No se habilita checkout nuevo ni se dispara cobro.
- Los endpoints originales continúan revalidando operaciones; el preflight es orientativo y no una puerta alternativa para consultar información.
- Los módulos **Time Off** y **Documentos** siguen marcados como `planned`: NO se convierten en vivos por registrar un nombre en el catálogo. Ningún SQL se ejecuta.

## Cobertura y validación
- 45 capacidades: **40 con preflight de rutas** + **3 Time Tracking con contrato/permiso verificado** + **2 planeadas**.
- Esta clasificación **no equivale a 43 funciones completamente probadas, comercializadas o desplegadas**. Tampoco significa que los planes de 40 funciones estén conciliados; se mantienen contratos anteriores.
- Ampliar y ejecutar `node --experimental-strip-types --test tests/legacy-capability-preflight.test.mjs tests/capability-decision.test.mjs`, `npm run typecheck`, `npm run build`, verificar preview y accesos autenticados por rol/organización. E2E no bloquea automáticamente.
- Entrega en PR de borrador dependiente; no fusionar ni desplegar sin comprobar la compilación y los enlaces de navegación básicos.

## Validación real en Vercel (2026-11-05)
- Primer preview: error Next.js `/talent` vs `/talent/[[...path]]`; corregido integrando la portada en el catch-all existente y eliminando el archivo duplicado.
- Segundo preview: nuevas pruebas `npm run test:capabilities` detectaron **seis registros con dependencias ubicadas en el parámetro `entitlementKey`** de `lib/feature-catalog.ts`: Academy assignments/campaigns, Prisma decisions/evidence, ProjectProof team y GrowthPlan team. Corregidos mediante `entitlementKey=null` y `dependencies=[...]`.
- Se añadió prueba de contrato del catálogo que valida para las 45 capacidades los tipos de `entitlementKey`, dependencias y referencias de IDs. `test:capabilities` ahora se ejecuta en `prebuild`.
- La compilación posterior al arreglo debe completarse antes de afirmar que la fase está lista; los checks E2E son informativos.
