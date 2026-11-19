/** Release gate: off until legal MX review, SQL/RLS verification and Nara guide are done. */
export function screeningBackgroundEnabled(): boolean {
  return process.env.GARCILOGA_SCREENING_BACKGROUND === "1";
}

export const SCREENING_CHECK_LABELS: Record<string, string> = {
  identity: "Identificación oficial", curp: "CURP aportada por la persona candidata",
  nss: "NSS aportado por la persona candidata", imss_weeks: "Semanas cotizadas IMSS (constancia aportada)",
  employment: "Historial laboral declarado", references: "Referencias profesionales",
  education: "Estudios y títulos", professional_license: "Cédula profesional",
  certifications: "Certificaciones", work_authorization: "Autorización para trabajar",
  declared_address: "Domicilio proporcionado voluntariamente", clarifications: "Incidencias y aclaraciones",
};
export const SCREENING_STATE_LABELS: Record<string, string> = {
  not_started: "Sin iniciar", awaiting_candidate: "Esperando a la persona candidata", in_review: "En revisión",
  verified: "Verificado", inconclusive: "No concluyente", disputed: "En aclaración", not_applicable: "No aplica",
};
export const SCREENING_SOURCE_LABELS: Record<string, string> = {
  candidate_document: "Documento aportado", official_portal: "Consulta oficial hecha por la persona candidata",
  reference_contact: "Contacto con referencia", professional_record: "Registro profesional público",
  interview: "Entrevista", other: "Otro",
};
export const SCREENING_CASE_STATUS: Record<string, string> = {
  awaiting_consent: "Esperando consentimiento", in_review: "En revisión", needs_clarification: "En aclaración",
  reviewed: "Revisión finalizada", cancelled: "Cancelado",
};
const MESSAGES: Record<string, string> = {
  SCREENING_FORBIDDEN: "Necesitas ser administrador con licencia de operador de Screening.",
  SCREENING_INVALID_CANDIDATE: "Revisa nombre, correo y puesto.",
  SCREENING_CONSENT_REQUIRED: "Sin consentimiento vigente de la persona candidata no se puede revisar este caso.",
  SCREENING_INVALID_CHECK: "Para marcar «Verificado» elige la fuente y escribe un resumen de al menos 10 caracteres.",
  SCREENING_CHECKS_UNRESOLVED: "Para finalizar, la identificación debe estar verificada y ningún control puede quedar pendiente o en aclaración.",
  SCREENING_LINK_EXPIRED: "El enlace venció. Pide a la empresa uno nuevo.",
  SCREENING_CONSENT_TRANSITION_DENIED: "Esta decisión ya no está disponible para el estado actual.",
};
export function screeningError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? "";
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  return code ? MESSAGES[code] : "No se pudo completar la operación.";
}
