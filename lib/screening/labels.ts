/** Spanish source labels; translated through peopleText(). */
export const CHECK_LABEL: Record<string, string> = {
  identity: "Identidad", curp: "CURP", nss: "NSS", imss_weeks: "Semanas cotizadas IMSS",
  employment: "Historial laboral", references: "Referencias", education: "Estudios",
  professional_license: "Cédula profesional", certifications: "Certificaciones",
  work_authorization: "Permiso para trabajar", declared_address: "Domicilio declarado", clarifications: "Aclaraciones",
  national_id: "Identificación nacional", passport: "Pasaporte", foreign_resident_id: "Carné de extranjería / residencia",
  academic_degree: "Título académico", criminal_record: "Antecedentes penales", judicial_record: "Antecedentes judiciales",
  police_record: "Antecedentes policiales", administrative_record: "Registros administrativos",
};
export const STATE_LABEL: Record<string, string> = {
  not_started: "Sin iniciar", awaiting_candidate: "Esperando a la persona candidata", in_review: "En revisión",
  verified: "Verificado", inconclusive: "No concluyente", disputed: "En disputa", not_applicable: "No aplica",
  pending_external: "Pendiente de respuesta externa", declared_only: "Solo declarado", discrepant: "Discrepante",
};
export const SOURCE_LABEL: Record<string, string> = {
  candidate_document: "Documento de la persona candidata", official_portal: "Portal oficial",
  reference_contact: "Contacto de referencia", professional_record: "Registro profesional", interview: "Entrevista", other: "Otra",
  authorized_provider: "Proveedor autorizado", institution_confirmation: "Confirmación de la institución", official_document: "Documento oficial",
};
export const CASE_STATUS_LABEL: Record<string, string> = {
  awaiting_consent: "Esperando consentimiento", in_review: "En revisión", needs_clarification: "Requiere aclaración",
  reviewed: "Revisado", cancelled: "Cancelado",
};
export const CONSENT_LABEL: Record<string, string> = {
  pending: "Pendiente", granted: "Otorgado", declined: "Rechazado", withdrawn: "Retirado",
};
