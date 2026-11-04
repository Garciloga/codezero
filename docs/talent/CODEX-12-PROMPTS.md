# GARCILOGA TALENT — 12 PROMPTS PARA CODEX

**Estado:** desarrollo autorizado, NO producción. **Repositorio:** Garciloga/codezero. **Epic:** #441. **Base comercial:** docs/talent/2026-commercial-pricing-and-rollout.md (PR #442).

## Secuencia
1. Ejecutar el Prompt 01 como constructor del contrato común. Validar su PR y esquema QA.
2. Abrir worktrees independientes para los Prompts 02–11 desde el contrato común aprobado, no cada uno desde main. Cada equipo restringe sus archivos, comunica cualquier cambio de contrato en el issue.
3. El Prompt 12 integra los PRs en la rama exclusiva de integración, certifica y prepara lanzamiento. **No autoriza promoción automática a producción.**

## Instrucción común (anteponer a cada prompt)

### Autonomía obligatoria y consulta del repositorio (aplica a los 12 prompts)

- **Resuelve las dudas técnicas de forma autónoma.** Antes de preguntar al propietario, consulta el código fuente, README, documentación, catálogos, tests, migraciones, GitHub y contratos tipados correspondientes a tu rama. Cita en tu PR la ruta/commit real que fundamenta tus decisiones. No pidas nombres de archivos, listas de módulos, rutas, claves de catálogo o configuraciones ya documentadas.
- **Fuente canónica de los programas públicos:** `lib/position-curricula/published.json`. A fecha de revisión contiene **exactamente nueve** entradas con sus claves: `customer_success` (Customer Success), `onboarding` (Onboarding Specialist), `account_manager` (Account Manager), `customer_support` (Customer Support), `tech_support_l3` (Tech Support), `key_account_manager` (Key Account Manager), `product_specialist` (Product Specialist), `project_manager` (Project Manager), `manager_team_lead` (Managers y Team Leads). **Lee el archivo en la rama efectiva antes de generar plantillas**, deriva competencias y rúbricas de las fuentes curriculares existentes y no inventes competencias como hechos. El catálogo experimental de 16 posiciones Prisma sigue separado en QA y no equivale a nueve programas públicos ni debe promocionarse.
- **No te bloquees por información accesible.** Si falta un dato opcional o una fuente no está confirmada, implementa el flujo de manera segura como `pending_verification`/desactivado y señala el bloqueo exacto con evidencia. No simules una integración externa ni uses datos inventados como si fueran reales.
- **Pregunta solo por decisiones genuinamente irrecuperables**: autorización para datos personales o acceso externo, cambios comerciales/legales, secretos no disponibles, riesgo de producción o conflicto de requisitos sin política existente. No inventes credenciales ni suplantes autorización. Ante decisiones sensibles, continúa lo que pueda hacerse de forma segura sin esa decisión.
- **Entrega autónoma:** realiza implementación, pruebas y documentación alcanzables sin intervención humana; registra claramente PASS/FAIL/BLOCKED, dependencias, SHA y PR. No marques completado sin evidencia ni mezcles ramas de otros agentes.

Eres principal engineer de Garciloga/codezero. Implementa código funcional, NO solo documentación o pantallas ficticias. Revisa primero README.md, package.json, docs/talent/2026-commercial-pricing-and-rollout.md en la rama proposal/garciloga-talent-2026-11-02, el código actual y las convenciones de Next.js/TypeScript/Supabase/Stripe. Trabaja en tu propia rama/worktree, crea PR DRAFT y anota tests, SHA, archivos, cambios de esquema, dependencias y bloqueos. No hagas push a main, no fusiones ni despliegues producción, no modifiques productos/precios live de Stripe, no expongas secretos. Todo nuevo módulo bajo feature flag off por defecto. Reutiliza lo existente; nada de duplicar Academia/Prisma/CRM. Si dependes de otro frente, usa interfaz tipada/adaptador y declara dependencia, sin alterar archivos bajo propiedad de otro prompt. No afirmes PASS sin ejecución y evidencia; los errores se reportan.

## PROMPT 01 — Arquitectura compartida, RBAC, RLS y datos

**Rama sugerida:** `feature/talent-01-foundation`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Eres propietario exclusivo de contratos compartidos y migraciones talent. Examina cómo se modelan organizaciones, memberships, permisos y aislamiento en Supabase actual. Define contratos tipados en lib/talent/core, feature flags y servidor de autorización; entidades para clients, vacancies, candidates, consent, applications, pipeline_events, interviews, assessments, evidence, shortlists, offers, placements, warranties, subscriptions, billing y outcomes; índices y FKs. Genera migraciones usando CLI cuando disponible, sin aplicarlas a producción; el supabase/config.toml advierte que falta baseline y tiene migraciones locales deshabilitadas: documenta plan seguro y prueba contra DB de QA desechable con esquema validado, sin ejecutar SQL a ciegas. Habilita RLS deny-by-default en tablas expuestas y políticas de roles owner/recruiter/hiring_manager/candidate, con pruebas de aislamiento. Sin depender de user_metadata editable, sin SECURITY DEFINER innecesario, sin service_role en cliente. Define contratos consumibles para las otras ramas.
>
> **Definición de terminado:** Tipos y APIs contractuales estables, scripts y fixtures, migraciones reproducibles seguras, pruebas de cross-tenant y candidato, guía de integración; detecta y resuelve race conditions/ownership. Espera a validar contrato antes de fusionar los frentes 2–11.

## PROMPT 02 — CRM de selección, Vacancy Architect y RPO

**Rama sugerida:** `feature/talent-02-crm-vacancies`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa lib/talent/crm y la interfaz owner app/admin/talent para leads y cuentas, diagnóstico empresarial, creación de vacante desde problema operativo, requisitos de rol/skills, presupuestos, etapas de pipeline y SLAs. Vacancy Architect produce perfil editable y scorecard por competencias; gestión de servicios Essential/Professional/Executive, búsqueda exclusiva y RPO con límites de capacidad; reportes de tiempo/coste operacional. Integra por adaptadores con CRM existente sin cambiar sus entidades globales en esta rama. Estados de vacante y archivado seguros, timeline auditable.
>
> **Definición de terminado:** CRUD real con persistencia por contrato talent, validación de estados, filtros, permisos, pruebas unit/integración y 2 recorridos E2E; cero datos entre clientes.

## PROMPT 03 — Sourcing, Talent Network y alianzas

**Rama sugerida:** `feature/talent-03-sourcing-network`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Construye lib/talent/network + app/admin/talent/sourcing: candidatos, deduplicación por contacto consentido, registro de fuentes, listas autorizadas, Passive Talent Radar, referral, Talent Rediscovery, Talent Partner Network y Alumni. Prospección humana con seguimiento y recordatorios; no scraping indebido, no contactar terceros automáticamente ni reutilizar CV/assessment sin base legal y consentimiento. Crea caducidad de consentimientos, suppression lists, retirada de permiso, auditoría de accesos y derivación a candidato por invitación.
>
> **Definición de terminado:** Importación verificada y deduplicación, búsqueda segmentada por skills sin sesgos protegidos, partner scope acotado, test de revocación y auditoría, accesibilidad móvil.

## PROMPT 04 — Portal candidato, Career Concierge y representación

**Rama sugerida:** `feature/talent-04-candidate-portal`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Desarrolla app/talent/candidato con identidad de solicitante, postulaciones, actualizaciones de estado, entrevistas/citas, entrega opcional de documentos, consentimiento granular para compartir evidencias académicas, rectificación/baja, comunicación y preferencias. Añade Career Concierge para orientación de carrera, preparación de entrevistas, visibilidad del progreso y brechas; marca recomendaciones automatizadas como orientación, no garantía. Career Representation queda separado de servicios de colocación pagados por empleadores; cualquier servicio de coaching requiere revisión legal y transparencia. Estados y texto localizados.
>
> **Definición de terminado:** Flujos de registro/postulación, acceso estrictamente a expedientes propios, sin filtrar comentarios internos del reclutador ni datos de otro candidato; pruebas de sesiones y móvil.

## PROMPT 05 — Interview OS y Talent Evidence Room

**Rama sugerida:** `feature/talent-05-assessment`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa app/talent/evaluaciones y lib/talent/assessment: guías de entrevista estructurada por puesto/nivel, rúbricas ponderadas trazables, calendario de sesiones mediante adaptadores, notas con permisos, actas, adjuntos protegidos, scorecards y Talent Evidence Room. Entrevistadores pueden calificar por criterios observables, corregir o justificar resultados; Hiring Committee ve matrices de finalistas sin rasgos sensibles. Crea plantillas para los nueve programas públicos publicados, leyendo como fuente oficial `lib/position-curricula/published.json` y usando sus claves estables (`customer_success`, `onboarding`, `account_manager`, `customer_support`, `tech_support_l3`, `key_account_manager`, `product_specialist`, `project_manager`, `manager_team_lead`); deriva la información de las fuentes curriculares del repositorio, no pidas de nuevo la lista al propietario y no inventes competencias. El catálogo interno Prisma de 16 posiciones sigue separado en QA y no está certificado comercialmente. No hay rechazo final automático ni scoring opaco.
>
> **Definición de terminado:** Captura y lectura persistente de resultados, versiones de rúbrica, autorización de evidencias, exportación cliente autorizada, tests de consistencia/privacidad y UI móvil.

## PROMPT 06 — Roleplays, árbol decisional y Team Challenge

**Rama sugerida:** `feature/talent-06-simulations`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Construye adaptadores en lib/talent/simulations y app/talent/simulaciones sin reescribir motores Prisma/Detroid o Academia existentes. Diseña casos por puesto (Customer Success, Support, Account Management, Tech Support, Product Specialist, etc.) con decisiones encadenadas, consecuencias retardadas, contrafactuales, progreso medible y evidencia de comportamiento. Incluye Team Scenario Simulator y Talent Gap Bridge con rutas correctivas. Distingue escenario ficticio vs rendimiento real; permite revisión humana, explicabilidad por criterio y ajustes; sin manipular estados educativos de usuarios reales.
>
> **Definición de terminado:** Al menos 3 simulaciones end-to-end versionadas con prueba de ramas temporales, rubric scoring reproducible, modo accesible móvil y artefacto de resultados para Evidence Room.

## PROMPT 07 — Hiring Room, Offer Desk y garantías

**Rama sugerida:** `feature/talent-07-hiring-placements`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa app/talent/cliente y lib/talent/hiring: portal privado por empresa para vacantes, ternas, feedback, comité, aprobaciones, entrevistas, comparación autorizada de finalistas, negociación y ofertas, registro de fecha efectiva de inicio, placements y periodos de garantía. Audit trail completo y funciones de comentarios solo por permisos. No revelar candidatos a empresas no autorizadas ni datos personales por links públicos. Trabaja sobre contratos del frente 1, sin tocar Stripe directamente.
>
> **Definición de terminado:** Recorridos shortlist->feedback->oferta->aceptación->contratación->garantía, edge cases de rechazo/cancelación, notificaciones sin filtración entre tenants, tests.

## PROMPT 08 — Pricing, Stripe y Recruitment Finance

**Rama sugerida:** `feature/talent-08-finance-stripe`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa lib/talent/billing y app/admin/talent/finanzas con catálogo de la propuesta 2026 (Essential 12% min 18000; Professional 18% min 30000; Executive 25% min 60000), esquema de retained search y RPO, servicios por proyecto y SaaS Talent Desk/Growth/Scale. Tarifa de éxito = max(salario bruto mensual fijo*12*tasa,mínimo), IVA según tratamiento fiscal y nunca duplicar fees por evaluaciones incluidas. Implementa cotizaciones, aprobación de contrato, cronograma de hitos, factura, comisiones/costos y dashboards de margen. Stripe solo sandbox/test inicialmente: Billing para suscripciones, Invoicing para colocación y servicios, webhooks idempotentes, reintentos, eventos fuera de orden, prorrateos, tenant mapping; adaptador para integrar en punto único existente sin modificar sus rutas compartidas. No realizar pagos reales ni modificar catálogo activo.
>
> **Definición de terminado:** Casos de cálculo mínimo/porcentaje/retainer y cancelación; replay/reentrancy tests, conciliación, permisos; nuevo catálogo separado de Starter/Pro/Enterprise.

## PROMPT 09 — Talent Intelligence, Workforce Twin y benchmarks

**Rama sugerida:** `feature/talent-09-intelligence`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa lib/talent/intelligence y app/admin/talent/inteligencia: Talent Demand Radar, Workforce Planner, Salary & Market Intelligence, matching de competencias explicable, Digital Workforce Twin, Hiring Intelligence Benchmark y dashboards funnel/tiempo-cierre/costes/fuentes. Usar solo datos verificables aportados por empresas o proveedores autorizados, reportando fuente/fecha/confianza. Forecasts escenarios hipotéticos, no hechos; no inventar salarios, no depender de scraping no autorizado. Analytics agregados con umbral de privacidad y permisos, nunca comparar datos identificables de otros clientes.
>
> **Definición de terminado:** Reportes con datos reales y ejemplos marcados DEMO, al menos 3 escenarios de fuerza laboral, pruebas de aislamiento, explicaciones de score y tests de datasets sin exposición de PII.

## PROMPT 10 — Onboarding, movilidad interna y Talent Outcomes

**Rama sugerida:** `feature/talent-10-posthire`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa lib/talent/development y app/talent/desarrollo: Talent Bridge Academy, rutas de brecha profesional, Career Evolution Engine, Internal Mobility Hub, plan onboarding 30/60/90, seguimientos de desempeño y retención Talent Outcomes Lab. Reutiliza la Academia, mapa de competencias, pasaporte y árbol por puesto a través de adaptadores seguros: nunca convertir evaluación de selección a expediente educativo sin consentimiento ni publicar resultados privados al jefe por defecto. Incluye historial temporal, indicadores observados vs autodeclarados y exportación con permisos.
>
> **Definición de terminado:** Casos 30/60/90 reproducibles, transición de candidato a colaborador con consentimiento explícito y relación a tenant, tests de cambios de puesto y privacidad.

## PROMPT 11 — Web comercial, marca, contratos y localización

**Rama sugerida:** `feature/talent-11-commercial-site`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Implementa página pública /talent, páginas por servicio, formularios de solicitud de vacante, botones de cotización con seguimiento a CRM, precios propuestos configurables en modo preview, employer brand studio y fichas de puesto con permisos. Diseño Garciloga actual: responsive móvil/PC, premium glass/transparencias, accesibilidad, buen contraste, sin alterar global CSS/theme o home hasta integración. Localización ES/EN/PT/FR con fallback, sin nombres internos Detroid en marketing ni promesas de resultados garantizados. Agrega documentos modelo: propuesta comercial, términos de servicio, garantías, privacidad, consentimientos, pendientes de revisión legal/STPS/CFDI (no presentarlos como documentos legalmente aprobados).
>
> **Definición de terminado:** Lighthouse/accesibilidad y controles de captura anti-spam, test de contraste móvil, lead creado en ambiente QA, precios no públicos hasta legal/aprobación.

## PROMPT 12 — Fábrica de integración, QA/E2E y certificación

**Rama sugerida:** `integration/garciloga-talent`.

> **Regla operativa común:** aplica íntegramente la sección «Autonomía obligatoria y consulta del repositorio»; resuelve archivos, fuentes y criterios existentes sin preguntas redundantes; consulta al propietario solo para autorización o decisiones no documentadas.

> Actúa como release integrator, no reimplementes los otros frentes. Fusiona cambios 1 a 11 en una rama INTEGRACIÓN y resuelve conflictos con owners. Implementa test matrix roles owner/recruiter/leader/candidate/outsider y multiempresa con tenants aislados, contrato, importación de candidato, vacante, entrevistas, simulaciones, shortlist, oferta, colocación, factura, seguimiento y portal. Agrega workflow independiente de pruebas reales con GitHub Actions + Playwright, pruebas RLS en PostgreSQL de QA desechable, pruebas Stripe test y revisión de webhooks; no dependas de Nara QA aún en desarrollo, pero registra cada nuevo módulo y su caso para futura certificación con botón único. Verifica flujos positivos y negativos y produce matriz PASS/FAIL/BLOCKED con SHA. Asegura autorización humana antes de producir / habilitar precios / activar ventas. Prohíbe merge y deploy si pruebas críticas fallan; registra bloqueos y plan de reversión.
>
> **Definición de terminado:** CI reproducible, QA con evidencia, merge-readiness documentado, feature flags desactivadas en producción y handoff claro para certificación; no declarar comercialmente operativo lo que está solo en preview.
