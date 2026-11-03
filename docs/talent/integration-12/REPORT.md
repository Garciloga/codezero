# Talent 12 — revisión maestra, 3 noviembre 2026

**Integración: BLOCKED. Producción: BLOCKED. Ningún módulo certificado.**
Esta rama contiene la fundación #455 y preparación de QA; no contiene una división Talent integrada.
No se reimplementan los frentes faltantes ni se interpreta su documentación como certificación.

## Inventario fijado a SHA

| Frente | Alcance | PR | Rama | SHA | Estado de certificación |
|---|---|---|---|---|---|
| 01 | Fundación, contratos, RBAC y RLS | [#455](https://github.com/Garciloga/codezero/pull/455) | ccr-18ea941f-7a6j0j | 7cded714d9df9e1c1fc1682ddff297ede9ee14ae | BLOCKED |
| 02 | CRM, clientes, vacantes y pipeline | No localizado | — | — | BLOCKED |
| 03 | Sourcing, Network y partners | [#456](https://github.com/Garciloga/codezero/pull/456) | ccr-65bb4814-qzxjvb | 788979fc4f93b2ddad5eee306dcb29b98e4984fa | BLOCKED |
| 04 | Portal candidato y Career Concierge | [#457](https://github.com/Garciloga/codezero/pull/457) | feature/talent-04-candidate-portal | 5cf654855c88ace1dd18ab3d06ce0b2d2c45a8af | BLOCKED |
| 05 | Interview OS y Evidence Room | [#459](https://github.com/Garciloga/codezero/pull/459) | feature/talent-05-assessment | e91f1b9f1e27d919a6ae13ed3fb292744f76ec3b | BLOCKED |
| 06 | Simulation Studio y árbol de decisiones | [#458](https://github.com/Garciloga/codezero/pull/458) | feature/talent-06-simulations | cec679f42def7e150c241aaba5b1140dc77f8759 | BLOCKED |
| 07 | Hiring Room, comité y ofertas | No localizado | — | — | BLOCKED |
| 08 | Contratación, garantías, finanzas y Stripe TEST | No localizado | — | — | BLOCKED |
| 09 | Dashboards, inteligencia y Workforce Twin | [#462](https://github.com/Garciloga/codezero/pull/462) | feature/talent-09-intelligence | b4c73a04002a77395bd5bec5f672847c74fcd77d | BLOCKED |
| 10 | Academia, onboarding, movilidad y 30/60/90 | [#460](https://github.com/Garciloga/codezero/pull/460) | feature/talent-10-posthire | dd776edbd980642568cc09c4db744eb45592dd8e | BLOCKED |
| 11 | Web comercial y formularios CRM | [#461](https://github.com/Garciloga/codezero/pull/461) | feature/talent-11-commercial-site | 3f3adba16125ce0f84ccde1ffabdf97128a1ef2f | BLOCKED |

Los ocho PR encontrados estaban abiertos y en draft. Los frentes 03–11 encontrados están apilados sobre #455.
La búsqueda incluyó Talent, números 02/07/08 y CRM/Hiring Room/Offer Desk/Recruitment Finance.
Las otras PR de CRM localizadas no se atribuyen a Talent sin evidencia. No localizado no significa inexistente.

## Evidencia ejecutada aquí

- PASS: `node --experimental-strip-types tests/talent-core-contract.test.mjs`: **9 pruebas**, 0 fallos, 0 omitidas, Node 24.19.0.
- Alcance: archivos recuperados del SHA de foundation indicado, en directorio parcial. No es build, SQL ejecutado ni E2E.
- BLOCKED: checkout completo: `git ls-remote` falló por conexión al proxy:8080. No hay checkout inicial ni credenciales de ejecución declaradas por el entorno.
- BLOCKED: npm ci, PGlite, typecheck/build integral, Auth/Storage/PostgREST, concurrencia real, navegador autenticado y Stripe TEST no ejecutados.
- Los PASS de descripciones de otros PR son **declaraciones de sus autores**; no se transfieren al resultado de esta rama.
- Los runs remotos de foundation y 04/05/06/09/11 consultados tienen conclusion=failure. Para 04/05/09/11 jobs devueltos con steps=null y logs_url=null: la causa no queda demostrada por esta respuesta. 03 y 10 devolvieron lista vacía en la consulta de runs PR (primera página); no implica ausencia universal de CI.
- #459 documenta un bloqueo de billing de Actions en un run anterior; no se generaliza sin anotaciones para los otros runs.

## Incompatibilidades y conexiones pendientes

1. **P0 funcional:** sin entregas identificadas 02/07/08; CRM → vacante → finalistas → oferta → contratación → Stripe TEST no puede certificarse.
2. **P0 datos:** extensiones en `docs/talent/schema-proposals/candidate-portal.sql`, `scripts/talent-05/schema.sql`, `scripts/talent-09/schema.sql`, `docs/talent/sql/posthire-proposal.sql` requieren adopción/versionado y pruebas conjuntas. No se movieron ciegamente a migraciones ejecutables.
3. **P0 flags:** catálogo foundation declara 10 flags: `talent.core`, `talent.pipeline`, `talent.interviews`, `talent.assessments`, `talent.shortlists`, `talent.offers`, `talent.placements`, `talent.billing`, `talent.candidate_portal`, `talent.outcomes`. `talent.intelligence` aparece como opt-in leído por #462 pero no está en TALENT_FLAGS; requiere reconciliación TS/SQL/kill switch. Auditoría exhaustiva de todos los gates pendiente; no se presume que cada capacidad tenga flag.
4. **P0 permisos:** foundation ofrece owner/recruiter/hiring_manager/candidate. Operador Talent, reclutador externo y empresa externa no tienen equivalencia certificada. No conceder owner por conveniencia. Hiring Manager carece de consent.read, lo que bloquea facilitación de simulaciones según #458.
5. **P1 integración:** #458 guarda `talent.simulation.evidence.v1` en assessment.notes; #459 aún requiere adaptador/UI en Evidence Room. Reconciliar provenance, consentimiento, versión y límites sin duplicar motores.
6. **P1 CRM:** #461 captura cuenta/contacto/actividad mediante crm_create_account; no crea vacante ni candidato. Falta enlace contractual al pipeline Talent.
7. **P1 desarrollo:** #460 requiere placement confirmado en mismo tenant y permisos de Academia; no crea membresía automáticamente ni copia evaluaciones. Sin frente 08 no existe cadena certificada.
8. **P1 web:** catálogo comercial con catch-all opcional `app/talent/[[...path]]` y rutas privadas específicas requieren prueba Next real de routing, sesión, cabecera, navegación y ES/EN/PT/FR. Traducciones completas del portal candidato pendientes declaradas por #457.
9. **P1 recuperación:** #458 declara sesión activa en pestaña de dos horas sin recuperación anterior a guardado. Probar expiración, reconexión y persistencia; no prometer recuperación integral.
10. **P1 build:** #461 reporta fallos de prebuild en qa-prisma-cs-am-showcase también en base. No reproducido aquí; conservar bloqueo hasta ejecución.

## Conflictos, dependencias y duplicación

Intersección de listas de archivos de los siete PR apilados: `package.json` en #456, #457, #458, #459.
Esto detecta colisión de edición, no conflictos de merge ejecutados ni duplicación semántica.
Conservar todos los scripts y gates al reconciliar package.json; validar lockfile contra npm ci.
Revisar además next.config.ts (#459), next-env.d.ts (#456), login y lockfile (#457), VivoShell (#461).
No hay análisis completo de dependencias, licencias, CVE ni duplicación de implementaciones sin checkout íntegro.
Reutilizar Academia/Prisma/Detroid y componentes existentes; no sustituirlos para aparentar integración.

## Matriz y automatización

`qa-matrix.json` registra **8 roles × 30 escenarios = 240 casos**, todos BLOCKED sin evidencia integrada.
`certification-registry.json` fija PR/SHA/estado y escenarios requeridos por frente para futura ingestión al laboratorio.
La prueba Playwright independiente añadida verifica solo kill switches de APIs ya integradas, sin Nara.
Su preflight exige rutas implementadas, servidor local y Supabase QA exacto; **no fue ejecutada** y no cubre los 30 journeys.
El workflow ejecuta validaciones documentales y el contrato; un job verde de estas validaciones **no certifica Talent**.
La certificación requiere cero fallos críticos y ejecución real de cada caso aplicable; toda excepción debe justificarse y revisarse.

## Seguridad y aprobaciones pendientes

RLS/tenant compuesto y permisos del contrato tienen pruebas estáticas PASS, no seguridad desplegada certificada.
Pendientes: baseline real y advisors, dos sesiones concurrentes, SQL/HTTP cross-tenant, autorización de descargas,
revocación inmediata, ARCO/retención, cuarentena de archivos, CSRF/rate limits y logs sin PII.
#456 necesita revisar integración staff/service_role con RBAC tenant y configurar pepper seguro en QA.
No se afirma una vulnerabilidad explotable nueva sin reproducción; los puntos anteriores son riesgos/gates pendientes.

Bloqueos comerciales/legales: STPS/DOF vigente, privacidad y consentimientos, contratos/garantías,
prohibición de cobro de colocación a trabajadores, márgenes, IVA/CFDI y aprobación de precios.
No se verificó legislación externa ni se aprobaron borradores legales. Mantener planes actuales intactos.
Stripe TEST: faltan frente 08, configuración sandbox, eventos firmados/idempotencia, reintentos, créditos y errores.
No se usó Stripe live ni se activaron cobros.

## Orden de cierre y reversión

1. Recuperar checkout y ejecución local/CI; identificar entregas 02/07/08 antes de implementar sustitutos.
2. Validar foundation en baseline QA aislado, advisors y concurrencia; acordar contrato aditivo.
3. Integrar PR por SHA en rama revisión; reconciliar scripts/lockfile/config y SQL en orden, manteniendo flags OFF.
4. Conectar los adaptadores pendientes; ejecutar suites por módulo, typecheck/build y matriz real 240 casos.
5. Revisar evidencia por SHA, seguridad, legal/comercial; producción permanece BLOCKED hasta autorización de release.

Reversión actual: abandonar esta rama o revertir exclusivamente su commit de preparación; ninguna DB fue modificada.
Durante futura QA: backup/restauración verificados antes de SQL; rollback de extensiones en orden inverso;
foundation.down elimina TODOS los datos Talent y solo se permite en QA desechable tras preservar evidencia.
Producción: kill switch y reversión de aplicación requieren plan aprobado; no ejecutar rollback destructivo automático.
No se fusionó main, no hubo despliegue, migración remota, envío de mensajes ni cambios comerciales.

## Verificación de los artefactos de preparación

Se verificaron los Git blob SHA de los nueve archivos recuperados antes de repetir las 9 pruebas de contrato.
El auditor del registro y cobertura 8×30 ejecutó PASS; readiness siguió BLOCKED con 240 casos pendientes.
El modo --certify rechazó la certificación con exit 1, como corresponde. Los dos archivos Playwright pasaron
node --check únicamente; no se ejecutó Playwright. Evidencia estructurada en evidence.json.
El registro incluye las seis verticales y 24 módulos adicionales, todos sin certificar; el mapeo de frentes es de planificación,
no una declaración de implementación completa. La auditoría exhaustiva de flags por capacidad continúa pendiente.
