import type { FoundationWorkItem } from "./contracts";

/**
 * A work-breakdown catalog for the UNFINISHED follow-on increments.
 * A "scaffolded" entry means types/design are provided, never live functionality.
 * The PRs implementing the first increments of B1–B5 are separate.
 */
export const ROADMAP_FOUNDATION_ITEMS: readonly FoundationWorkItem[] = [
  {id:"UX-05", block:1, name:"Centro unificado de tareas y avisos",state:"scaffolded",implementationRequired:true,securityGate:"Aggregation by permission and tenant; no cross-tenant notifications",dependencies:["PR #188","PR #192"]},
  {id:"UX-06", block:1, name:"Modo concentración",state:"scaffolded",implementationRequired:true,securityGate:"Do not suppress urgent accessibility or exam controls",dependencies:["PR #187"]},
  {id:"UX-09", block:1, name:"Sistema de diseño y estados UI",state:"scaffolded",implementationRequired:true,securityGate:"Accessible themes, keyboard navigation and Android safe areas",dependencies:["PR #192","PR #193"]},
  {id:"UX-10-M", block:1, name:"Recorrido inicial por rol empresarial",state:"scaffolded",implementationRequired:true,securityGate:"Account- and organization-scoped preferences",dependencies:["PR #198"]},
  {id:"UX-M01", block:1, name:"Paridad visual web y Android",state:"scaffolded",implementationRequired:true,securityGate:"Device testing and consent for native APIs",dependencies:["PR #192","Android QA"]},
  {id:"UX-M02", block:1, name:"Misiones móviles y captura de evidencia",state:"scaffolded",implementationRequired:true,securityGate:"Explicit consent, tenant-scoped uploads and no sensitive offline caches",dependencies:["Android QA","Supabase RLS"]},
  {id:"AC-02", block:2, name:"Historial de repaso versionado e idempotente",state:"scaffolded",implementationRequired:true,securityGate:"Per-user events, revision trace and no credit duplication",dependencies:["PR #194"]},
  {id:"AC-03", block:2, name:"Secuencias adaptativas explicables",state:"scaffolded",implementationRequired:true,securityGate:"No automatic official certification from practice",dependencies:["AC-02"]},
  {id:"AC-04", block:2, name:"Simulaciones y escenarios por puesto",state:"scaffolded",implementationRequired:true,securityGate:"Sandboxed simulations without workplace production actions",dependencies:["Existing simulator"]},
  {id:"AC-05", block:2, name:"Evaluaciones con rúbricas y revisión humana",state:"scaffolded",implementationRequired:true,securityGate:"Server-side grades and authorized evaluators",dependencies:["Existing assessment engine"]},
  {id:"AC-06", block:2, name:"Laboratorios y plantillas profesionales",state:"scaffolded",implementationRequired:true,securityGate:"Safe isolated execution and published content only",dependencies:["Existing practice engine"]},
  {id:"AC-07", block:2, name:"Editor y aprobaciones de cursos",state:"scaffolded",implementationRequired:true,securityGate:"Editorial workflow, author roles and versioning",dependencies:["Existing curriculum"]},
  {id:"AC-08", block:2, name:"Talleres y programa de formación",state:"scaffolded",implementationRequired:true,securityGate:"Enrollment, scheduling and attendance by entitlement",dependencies:["AC-07"]},
  {id:"B3.2", block:3, name:"Planes y asignaciones de formación",state:"scaffolded",implementationRequired:true,securityGate:"Membership and organization-bound writes",dependencies:["PR #195","Existing assignments"]},
  {id:"B3.3", block:3, name:"Academias empresariales privadas",state:"scaffolded",implementationRequired:true,securityGate:"Brand/content isolation per organization",dependencies:["Existing organization roles"]},
  {id:"B3.4", block:3, name:"Evidencia revisada en matriz de competencias",state:"scaffolded",implementationRequired:true,securityGate:"Verified evidence only; no practice-to-certificate escalation",dependencies:["Existing competency matrix"]},
  {id:"B3.5", block:3, name:"Renovaciones de credenciales internas",state:"scaffolded",implementationRequired:true,securityGate:"Trusted issuers, expiration and revocation history",dependencies:["Existing certificate flows"]},
  {id:"B3.6", block:3, name:"Mentorías y feedback 180/360",state:"scaffolded",implementationRequired:true,securityGate:"Consent, confidentiality and access controls",dependencies:["Existing mentoring"]},
  {id:"B3.7", block:3, name:"Sucesión y academia de partners",state:"scaffolded",implementationRequired:true,securityGate:"Human review; no automated personnel decisions",dependencies:["B3.4"]},
  {id:"B3.8", block:3, name:"Impacto y ROI con línea base",state:"scaffolded",implementationRequired:true,securityGate:"Explicit methodology and suppressed small groups",dependencies:["Existing BI"]},
  {id:"B4.2", block:4, name:"SkillProof — procedencia de evidencias",state:"scaffolded",implementationRequired:true,securityGate:"Validated reviewer and evidence chain",dependencies:["PR #196"]},
  {id:"B4.3", block:4, name:"Career GPS — brechas y rutas explicables",state:"scaffolded",implementationRequired:true,securityGate:"Non-deterministic career suggestions, no hiring promise",dependencies:["PR #196"]},
  {id:"B4.4", block:4, name:"Team Radar — señales agregadas",state:"scaffolded",implementationRequired:true,securityGate:"Minimum cohort and tenant isolation",dependencies:["PR #196","Existing BI"]},
  {id:"B4.5", block:4, name:"Scenario Studio — talleres de decisión",state:"scaffolded",implementationRequired:true,securityGate:"Human-reviewed simulation outcomes",dependencies:["PR #196","Existing simulator"]},
  {id:"B4.6", block:4, name:"Mission Control — acciones por rol",state:"scaffolded",implementationRequired:true,securityGate:"Authoritative role and organization validation",dependencies:["PR #196"]},
  {id:"B4.7", block:4, name:"Pilotos de diferenciadores",state:"scaffolded",implementationRequired:true,securityGate:"Opt-in beta, E2E and no commercial availability claims",dependencies:["B4.2","B4.3","B4.4","B4.5","B4.6"]},
  {id:"B5.2", block:5, name:"Comunidad y conocimiento moderado",state:"scaffolded",implementationRequired:true,securityGate:"Moderation, reporting and permissions",dependencies:["PR #197","Existing community"]},
  {id:"B5.3", block:5, name:"Marketplace de formación",state:"scaffolded",implementationRequired:true,securityGate:"No checkout until separately approved",dependencies:["Existing modular offers"]},
  {id:"B5.4", block:5, name:"Integraciones empresariales opt-in",state:"scaffolded",implementationRequired:true,securityGate:"Scoped credentials, replay protection and audit log",dependencies:["Existing integration policies"]},
  {id:"B5.5", block:5, name:"Movilidad interna y oportunidades formativas",state:"scaffolded",implementationRequired:true,securityGate:"Separate from external job search and employer access",dependencies:["Existing skills matrix"]},
  {id:"B5.6", block:5, name:"Importación y exportación seguras",state:"scaffolded",implementationRequired:true,securityGate:"Staging, preview, validation and scoped batch writes",dependencies:["Existing company importer"]},
  {id:"B5.7", block:5, name:"IA modular futura",state:"scaffolded",implementationRequired:true,securityGate:"Disabled until budget, privacy and explicit approval",dependencies:["Existing tutor preview"]},
  {id:"B5.8", block:5, name:"Telemetría, rendimiento y seguridad",state:"scaffolded",implementationRequired:true,securityGate:"No personal content in analytics and no new public APIs",dependencies:["Existing observability"]},
  {id:"B6.1", block:6, name:"Evaluar artefacto de Claude y fuentes",state:"planned",implementationRequired:true,securityGate:"Licenses, privacy and commercial viability review",dependencies:["Claude prototype"]},
  {id:"B6.2", block:6, name:"Catálogo verificable de vacantes externas",state:"scaffolded",implementationRequired:true,securityGate:"Trusted sources only, external add-on OFF by default",dependencies:["B6.1"]},
  {id:"B6.3", block:6, name:"Guardados, alertas y preferencias opt-in",state:"scaffolded",implementationRequired:true,securityGate:"No alerts or discoverability without entitlement",dependencies:["B6.2"]},
  {id:"B6.4", block:6, name:"Afinidad formativa explicable",state:"scaffolded",implementationRequired:true,securityGate:"Consent, no promises of hiring",dependencies:["B6.2","Existing competency matrix"]},
  {id:"B6.5", block:6, name:"Postulación en la fuente oficial",state:"scaffolded",implementationRequired:true,securityGate:"No employer data sharing without express consent",dependencies:["B6.2"]},
  {id:"B6.6", block:6, name:"Suscripciones y descuento Pro individual",state:"scaffolded",implementationRequired:true,securityGate:"Stripe Test only after pricing approval; B2B hidden by default",dependencies:["B6.1","Existing entitlements"]}
];

export function itemsForBlock(block: FoundationWorkItem["block"]): readonly FoundationWorkItem[] {
  return ROADMAP_FOUNDATION_ITEMS.filter(item => item.block === block);
}
