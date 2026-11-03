# Garciloga Talent — catálogo comercial y arquitectura funcional (borrador)

**Estado**: propuesta para desarrollo, sin despliegue ni productos Stripe nuevos.
**Fecha**: 2026-11-02.
**Epic**: #441.
**Regla de lanzamiento**: Garciloga existente sigue sin cambios; funciones nuevas requieren QA, E2E y gates legales antes de activarse.

## Posicionamiento

No vender exclusivamente publicación de vacantes o lectura de CV. Ofrecer (1) búsqueda especializada, (2) evaluación práctica basada en competencias por puesto, (3) contratación asistida por humano y (4) seguimiento 30/60/90 integrado a la Academia y al árbol de decisiones.

El candidato nunca paga por servicios de colocación. No utilizar resultados educativos para reclutamiento sin consentimiento específico.

## Catálogo para empresas (MXN, precios **propuestos**, antes de impuestos)

### Honorarios por contratación (success fee)

| Servicio | Fee | Mínimo / colocación | Perfil | Garantía de reposición propuesta |
|---|---:|---:|---|---|
| Talent Essential | 12% del salario anual bruto fijo | $18,000 | Operativo especializado, analista, jr profesional | una reposición en 30 días |
| Talent Professional | 18% del salario anual bruto fijo | $30,000 | Especialista, customer success, account manager, supervisión | una reposición en 60 días |
| Talent Executive | 25% del salario anual bruto fijo | $60,000 | Dirección y liderazgo estratégico | una reposición en 90 días |

**Base de cálculo**: sueldo bruto mensual fijo acordado en oferta x 12, excluyendo prestaciones, bonos variables y acciones, salvo anexo firmado. Cobrar `max(porcentaje * base anual, mínimo)`. Si hay sueldo variable dominante, cotizar caso por caso.

**Facturación de éxito**: al inicio efectivo de labores de la persona, pago a 10 días naturales de la factura. Acuerdo comercial debe definir causa de cobro, vigencia de propiedad de candidatura, cambios salariales, desistimiento y garantía.

**Garantía**: reposición de una persona para la misma vacante si baja en periodo aplicable por causas admitidas y cliente pagó en tiempo; excluye despido por reestructura, cambios sustanciales de puesto, impagos o incumplimiento del cliente; plazo y condiciones validados por abogado. No prometemos devolución ni éxito garantizado.

**Modalidad retained/exclusive**: 25–30% del salario bruto anual fijo; mínimo propuesto $75,000 (sujeto a perfil); anticipos 30% al inicio, 40% tras entrega del shortlist y 30% al cierre según contrato. Los tres pagos suman el fee, no se agregan al fee por éxito.

### Suscripciones SaaS (sin trabajo humano de sourcing, entrevistas ni colocación)
| Plan | Add-on de Garciloga Enterprise existente | Standalone Talent | Roles activos | Usuarios internos | Perfiles procesados/mes | Scorecards simples/mes |
|---|---:|---:|---:|---:|---:|---:|
| Talent Desk | $990/mes | $2,490/mes | 2 | 2 | 100 | 10 |
| Talent Growth | $2,990/mes | $4,990/mes | 8 | 6 | 500 | 40 |
| Talent Scale | $7,990/mes | $12,990/mes | 30 | 20 | 2000 | 150 |

Definición: roles = vacantes activas simultáneas, no número de contrataciones. Perfiles = expedientes de candidatura que se abren/actualizan en ese periodo; evitar cobros repetidos por visitas. Scorecards = formularios estructurados/reglas, no roleplays generativos humanos/IA ilimitados. Facturación mensual anticipada; anual opcional con 15% de descuento sobre 12 meses, sin prorratear licencias de terceros. Excedentes y asientos adicionales pendientes de validación de costes. Separar entitlements de los actuales productos de educación.

### Servicios por proyecto, independientes de SaaS

| Servicio | Precio propuesto |
|---|---:|
| Evaluación documental y scorecard estructurado (por candidato) | $990 |
| Roleplay específico y reporte revisado por consultor (por candidato) | $2,490 |
| Assessment profundo: entrevista estructurada + caso + informe (por candidato) | $4,990 |
| Assessment ejecutivo/panel (por candidato) | desde $9,900 |
| Diseño de vacante, competencias y plan de entrevistas | $7,900 por vacante |
| Consultoría de estrategia de contratación y estructura de equipo | desde $19,900 por proyecto |
| Employer Brand Studio: landing de vacante y contenido inicial | desde $5,900 |
| Benchmark salarial/mercado documentado | desde $4,900 por puesto |
| Onboarding y plan 30/60/90 | $4,900 por nueva contratación |
| Seguimiento Talent Outcomes 30/60/90 con revisiones humanas | $5,900 por persona |

Los importes se revisarán con coste real por hora, créditos IA, fuentes de datos y obtención de consentimiento, antes de publicarse. Si evaluaciones forman parte de un paquete Professional, no se cobran nuevamente. Evitar doble cobro por servicios idénticos.

### RPO (reclutamiento operado por Garciloga)

- **RPO Boutique**: $19,900/mes, mínimo 3 meses, hasta 2 búsquedas activas, más fee reducido de éxito de 9% sobre salario anual bruto fijo (mínimo negociado).
- **RPO Growth**: $44,900/mes, mínimo 3 meses, hasta 5 búsquedas activas, más fee reducido de éxito de 7% (mínimo negociado).
- **RPO Enterprise**: cotización por horas/capacidad, prioridad y SLA. No oferta de vacantes ni colocaciones ilimitadas.

El retainer RPO cubre trabajo mensual del equipo; el fee reducido por resultado es distinto y se revela claramente para no sorprender al cliente.

## Ejemplos de fees (MXN, IVA no incluido)
- Essential con salario $20,000/mes => max(20,000*12*0.12,18,000) = $28,800.
- Professional con salario $35,000/mes => max(35,000*12*0.18,30,000) = $75,600.
- Professional con salario $45,000/mes => $97,200.
- Executive con salario $100,000/mes => $300,000.

## Módulos (6 verticales + 24 componentes)
1. Search: Talent Search, Passive Talent Radar, Talent Network, Referral Network, Talent Rediscovery.
2. Assessment: Assessment, Interview OS, Simulation Studio, Talent Evidence Room, Hiring Committee, Team Scenario Simulator.
3. Intelligence: Talent Intelligence, Demand Radar, Workforce Planner, Salary Intelligence, Talent Gap Bridge, Hiring Intelligence Benchmark, Digital Workforce Twin.
4. Development: Talent Development, Career Concierge, Internal Mobility Hub, Career Evolution Engine, Talent Bridge Academy.
5. Advisory: Talent Advisory, Vacancy Architect, Employer Brand Studio, Talent Partner Network.
6. Success: Talent Success, Hiring Room, Offer Desk, Recruitment Finance, Candidate Experience Hub, Talent Outcomes Lab, Alumni & Boomerang Network.

## Arquitectura (planeada, no implementada)

### Roles
- Platform owner y operadores Garciloga: permisos explícitos al proyecto de reclutamiento.
- Cliente reclutador y hiring manager: solo su tenant, con políticas de acceso distintas.
- Candidato: acceso solo a su perfil, consentimiento, entrevistas, resultados que se acuerden compartir y opciones de rectificación/baja.
- Recruiter aliado: alcance limitado por mandato y contrato, con auditoría.

### Entidades núcleo Supabase
`talent_clients`, `talent_vacancies`, `talent_competency_requirements`, `talent_candidates`, `talent_consents`, `talent_applications`, `talent_pipeline_events`, `talent_interviews`, `talent_assessments`, `talent_assessment_evidence`, `talent_shortlists`, `talent_client_feedback`, `talent_offers`, `talent_placements`, `talent_replacement_warranties`, `talent_fee_quotes`, `talent_invoices`, `talent_outcomes`, `talent_audit_events`.

Todas las tablas con RLS por tenant desde diseño, deny by default; consentimiento granular y retención; cero acceso cross-tenant; eventos inmutables. Los assessments no deben registrar ni inferir características protegidas ni rechazar definitivamente sin revisión humana.

### Stripe
- SaaS: nuevo producto para cada familia de add-on con precios MXN recurrentes, descuentos anuales, entitlements activados por webhooks idempotentes.
- Headhunting y servicios: cotización aceptada, factura al cliente y cobro de una sola vez en Stripe Invoicing o Payment Links; retainer por tramos mediante facturas.
- Registrar en BD `stripe_customer_id`, `stripe_invoice_id`, `stripe_subscription_id`, `fee_basis_salary`, `fee_percent`, `fee_minimum`, `tax_treatment`, `terms_accepted_at` sin mezclar cobros de educación y selección.
- NO crear productos live ni modificar precio actual hasta validar requisitos.

### Integraciones
- Reusar Academia y árbol de decisiones por puesto; distinguir escenarios de entrenamiento y de selección.
- CRM: lead de empresa -> diagnóstico -> propuesta -> vacante -> shortlist -> oferta -> colocación -> garantía -> oportunidad de capacitación.
- Nara: asistentes supervisados; ningún envío masivo o decisión final sobre candidato sin control humano.
- QA lab: cada módulo requiere PR, pruebas unitarias/integración/E2E, autorización de promoción a producción.

## Seguridad y regulación
- Revisar la versión vigente del trámite STPS-13-001 de Agencias de Colocación, simplificado por Acuerdo DOF junio de 2026.
- Verificar LFT y Reglamento de Agencias de Colocación: colocación sin cargos al candidato; contrato con empresa y avisos específicos.
- Separación entre reclutamiento/selección y suministro de personal: este diseño **no** contempla ser patrón ni outsourcing.
- Solicitar opinión legal para tratamiento de datos, consentimiento, límites de evaluaciones, contractuales y fiscales.
- IVA general 16% cuando corresponda, y CFDI/retenciones según contribuyente y tipo de operación.

## Plan por fases
- **P0**: catálogo + contrato, intake manual, cliente, vacante, candidatos, pipeline y reportes; cotización; informe shortlist; facturación servicio. Lanzamiento comercial tras revisión legal.
- **P1**: tenant/RLS, portal candidato y cliente, entrevistas, scorecards, roleplays, documentos, E2E.
- **P2**: suscripción Talent Desk/Growth/Scale, facturación, Academy bridge, movilidad, alertas, reportes.
- **P3**: workforce simulations, benchmarking, network partners y algoritmos avanzados sujetos a fairness/evidence.

## Métricas
Gross margin/hora del operador, ingresos por vacante, ciclo de shortlist, ofertas aceptadas, costo por fuente, tasa de conversión, elegibilidad y vencimiento de garantías, resultados a 30/60/90 y retención consentida.

## Requisitos de salida
1. Todos los módulos con estado claro (diseño, desarrollo, QA, certificado, producción).
2. QA multiempresa con ataques de aislamiento y rutas autorizadas.
3. Integración Stripe con conciliación y webhooks reintentables.
4. Experiencia móvil y dashboards accesibles.
5. Contratos, privacidad, regulación y facturación revisados.
6. Ninguna promesa de colocación garantizada o de precisión predictiva de IA.
