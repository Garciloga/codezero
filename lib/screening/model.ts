/** Background Screening 360 · shared domain model (mirrors 20261215090000_screening_360_platform.sql). */

export const OPERATOR_ROLES = ["owner", "admin", "supervisor", "investigator", "document_analyst", "qa_reviewer"] as const;
export type OperatorRole = (typeof OPERATOR_ROLES)[number];
export const ASSIGNABLE_ROLES = ["admin", "supervisor", "investigator", "document_analyst", "qa_reviewer"] as const;

export const PERMISSIONS = [
  "case.read", "case.write", "check.update", "assign", "qa", "report.issue", "reference.manage",
  "document.review", "metrics.read", "config", "billing", "clients", "integrations",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Same matrix as codezero_private.screening_can (the database is the authority). */
export const ROLE_PERMISSIONS: Record<OperatorRole, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS,
  supervisor: ["case.read", "case.write", "check.update", "assign", "qa", "report.issue", "reference.manage", "document.review", "metrics.read"],
  investigator: ["case.read", "case.write", "check.update", "reference.manage", "document.review"],
  document_analyst: ["case.read", "check.update", "document.review"],
  qa_reviewer: ["case.read", "qa", "report.issue", "metrics.read"],
};

export function effectivePermissions(role: OperatorRole, extra: string[] = [], revoked: string[] = []): Permission[] {
  const base = new Set<string>(ROLE_PERMISSIONS[role]);
  if (role !== "owner") for (const p of revoked) base.delete(p);
  for (const p of extra) if ((PERMISSIONS as readonly string[]).includes(p)) base.add(p);
  return PERMISSIONS.filter(p => base.has(p));
}

export const ROLE_LABEL: Record<string, string> = {
  owner: "Propietario", admin: "Administrador", supervisor: "Supervisor de investigaciones", investigator: "Investigador",
  document_analyst: "Analista documental", qa_reviewer: "Revisor de calidad", client: "Cliente externo", candidate: "Candidato",
};
export const PERMISSION_LABEL: Record<string, string> = {
  "case.read": "Ver expedientes", "case.write": "Crear y editar expedientes", "check.update": "Registrar verificaciones",
  assign: "Asignar y reasignar", qa: "Revisión de calidad", "report.issue": "Emitir informes", "reference.manage": "Gestionar referencias",
  "document.review": "Revisar documentos", "metrics.read": "Ver indicadores", config: "Configuración", billing: "Facturación",
  clients: "Clientes", integrations: "Integraciones",
};

export const WORKFLOW_STATUSES = [
  "received", "pending_consent", "pending_documents", "started", "in_progress", "pending_external",
  "needs_clarification", "quality_review", "completed", "inconclusive", "cancelled", "archived",
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];
export const CLOSED_STATUSES: readonly string[] = ["completed", "inconclusive", "cancelled", "archived"];
/** Statuses an operator can set manually (completed only through QA/finalize). */
export const MANUAL_STATUSES = ["pending_documents", "started", "in_progress", "pending_external", "needs_clarification", "inconclusive", "cancelled", "archived"] as const;

export const WORKFLOW_LABEL: Record<string, string> = {
  received: "Solicitud recibida", pending_consent: "Pendiente de consentimiento", pending_documents: "Pendiente de documentación",
  started: "Investigación iniciada", in_progress: "En proceso", pending_external: "Pendiente de respuesta externa",
  needs_clarification: "Requiere aclaración", quality_review: "En revisión de calidad", completed: "Investigación finalizada",
  inconclusive: "No concluyente", cancelled: "Cancelada", archived: "Archivada",
};

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const PRIORITY_LABEL: Record<string, string> = { low: "Baja", normal: "Normal", high: "Alta", urgent: "Urgente" };

/** Report result classes: the report must distinguish these explicitly. */
export const RESULT_CLASS: Record<string, "confirmed" | "declared" | "pending" | "discrepant" | "inconclusive" | "not_applicable"> = {
  verified: "confirmed", declared_only: "declared", discrepant: "discrepant", disputed: "discrepant",
  inconclusive: "inconclusive", not_applicable: "not_applicable",
  not_started: "pending", awaiting_candidate: "pending", in_review: "pending", pending_external: "pending",
};
export const RESULT_LABEL: Record<string, string> = {
  confirmed: "Confirmado", declared: "Declarado (no verificado de forma independiente)", pending: "Pendiente",
  discrepant: "Discrepante", inconclusive: "No concluyente", not_applicable: "No aplica",
};
export const FINAL_CHECK_STATES: readonly string[] = ["verified", "declared_only", "discrepant", "inconclusive", "not_applicable"];

export function caseProgress(states: string[]): number {
  if (!states.length) return 0;
  return Math.round((100 * states.filter(s => FINAL_CHECK_STATES.includes(s)).length) / states.length);
}

export type SlaState = "on_track" | "due_soon" | "overdue" | "closed" | "none";
export function slaState(dueAt: string | null | undefined, workflow: string, now = Date.now()): SlaState {
  if (CLOSED_STATUSES.includes(workflow)) return "closed";
  if (!dueAt) return "none";
  const ms = new Date(dueAt).getTime() - now;
  if (ms < 0) return "overdue";
  if (ms < 2 * 86400000) return "due_soon";
  return "on_track";
}
export const SLA_LABEL: Record<SlaState, string> = {
  on_track: "En tiempo", due_soon: "Próximo a vencer", overdue: "Atrasado", closed: "Cerrado", none: "Sin fecha límite",
};

export const COUNTRIES = [
  { code: "MX", name: "México", currency: "MXN", timezone: "America/Mexico_City" },
  { code: "PE", name: "Perú", currency: "PEN", timezone: "America/Lima" },
  { code: "CO", name: "Colombia", currency: "COP", timezone: "America/Bogota" },
  { code: "CL", name: "Chile", currency: "CLP", timezone: "America/Santiago" },
  { code: "AR", name: "Argentina", currency: "ARS", timezone: "America/Argentina/Buenos_Aires" },
  { code: "US", name: "Estados Unidos", currency: "USD", timezone: "America/New_York" },
  { code: "ES", name: "España", currency: "EUR", timezone: "Europe/Madrid" },
  { code: "BR", name: "Brasil", currency: "BRL", timezone: "America/Sao_Paulo" },
] as const;

/** Default check catalog per country (no prices; just which checks make sense to offer). */
export const COUNTRY_DEFAULT_CHECKS: Record<string, string[]> = {
  MX: ["identity", "curp", "nss", "employment", "references", "education", "professional_license", "certifications"],
  PE: ["identity", "national_id", "foreign_resident_id", "employment", "references", "education", "academic_degree", "certifications"],
  default: ["identity", "passport", "national_id", "employment", "references", "education", "certifications"],
};

export const BILLING_MODES = ["per_operator", "per_case", "per_check", "credits", "volume_subscription", "enterprise_contract", "managed_service", "white_label"] as const;
export const BILLING_MODE_LABEL: Record<string, string> = {
  per_operator: "Suscripción por operador", per_case: "Pago por investigación", per_check: "Pago por verificación individual",
  credits: "Paquetes de créditos", volume_subscription: "Suscripción mensual por volumen", enterprise_contract: "Contrato empresarial personalizado",
  managed_service: "Servicio administrado (sujeto a capacidad)", white_label: "Modalidad white-label",
};

export const DECLARATION_FIELDS: Record<string, { key: string; label: string; type?: "date" | "email" | "textarea" }[]> = {
  employment: [
    { key: "company", label: "Empresa" }, { key: "position", label: "Puesto" },
    { key: "start_date", label: "Fecha de inicio", type: "date" }, { key: "end_date", label: "Fecha de término", type: "date" },
    { key: "responsibilities", label: "Responsabilidades principales", type: "textarea" }, { key: "city", label: "Ciudad" },
  ],
  education: [
    { key: "institution", label: "Institución" }, { key: "degree", label: "Grado o título" }, { key: "field", label: "Área de estudio" },
    { key: "start_date", label: "Fecha de inicio", type: "date" }, { key: "end_date", label: "Fecha de término", type: "date" },
    { key: "credential_id", label: "Folio o número de registro (opcional)" },
  ],
  reference: [
    { key: "name", label: "Nombre de la referencia" }, { key: "company", label: "Empresa" }, { key: "relationship", label: "Relación laboral (jefe, colega…)" },
    { key: "email", label: "Correo", type: "email" }, { key: "phone", label: "Teléfono" },
  ],
  certification: [
    { key: "name", label: "Certificación" }, { key: "issuer", label: "Entidad emisora" },
    { key: "issued_on", label: "Fecha de expedición", type: "date" }, { key: "expires_on", label: "Fecha de vencimiento", type: "date" },
    { key: "credential_id", label: "Folio (opcional)" },
  ],
  professional_license: [
    { key: "name", label: "Licencia o cédula" }, { key: "issuer", label: "Autoridad emisora" }, { key: "number_masked", label: "Últimos 4 dígitos del número" },
    { key: "issued_on", label: "Fecha de expedición", type: "date" }, { key: "expires_on", label: "Fecha de vencimiento", type: "date" },
  ],
};
export const DECLARATION_LABEL: Record<string, string> = {
  identity: "Identificación", employment: "Historial laboral", education: "Historial académico", reference: "Referencia laboral",
  certification: "Certificación profesional", professional_license: "Licencia profesional", other: "Otro",
};

export const DOC_TYPES = ["id_front", "id_back", "passport", "proof_of_address", "degree", "transcript", "license", "certificate", "employment_letter", "official_record", "other"] as const;
export const DOC_TYPE_LABEL: Record<string, string> = {
  id_front: "Identificación (frente)", id_back: "Identificación (reverso)", passport: "Pasaporte", proof_of_address: "Comprobante de domicilio",
  degree: "Título", transcript: "Certificado de estudios", license: "Licencia / cédula", certificate: "Certificación",
  employment_letter: "Constancia laboral", official_record: "Constancia oficial", other: "Otro",
};
export const REVIEW_LABEL: Record<string, string> = { pending: "Pendiente de revisión", accepted: "Aceptado", rejected: "Rechazado", correction_requested: "Corrección solicitada" };

export const PRIVACY_KINDS = ["access", "rectification", "cancellation", "opposition", "portability", "other"] as const;
export const PRIVACY_LABEL: Record<string, string> = {
  access: "Acceso a mis datos", rectification: "Rectificación", cancellation: "Cancelación / supresión", opposition: "Oposición",
  portability: "Portabilidad", other: "Otra solicitud",
};

export function money(cents: number | null | undefined, currency: string, locale = "es-MX"): string {
  if (cents === null || cents === undefined) return "—";
  try { return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100); }
  catch { return (cents / 100).toFixed(2) + " " + currency; }
}

export type Person = { userId: string; name: string; memberRole: string; operatorRole: string | null; operatorActive: boolean; maxOpen: number | null; available: boolean | null; extra: string[] | null; revoked: string[] | null; openCases: number };

export type ScreeningMetrics = {
  requested: number; completed: number; pending: number; cancelled: number; overdue: number; avgResolutionHours: number | null;
  slaMet: number; slaMissed: number; clarifications: number; discrepantChecks: number; byStatus: Record<string, number>;
  byCountry: Record<string, number>; byService: Record<string, number>;
  byClient: { name: string; cases: number; revenueCents: number | null; providerCostCents: number | null; creditsUsed: number | null }[];
  byInvestigator: { name: string; open: number; closed: number }[];
  revenueCents: number | null; providerCostCents: number | null; pendingPricing: number; creditsConsumed: number;
};
