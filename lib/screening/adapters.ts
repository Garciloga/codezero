import "server-only";
/**
 * Background Screening · integrations registry.
 *
 * Each adapter describes WHAT would be connected and what it needs (contract, credential, legal
 * authorization). None of them performs a real query today: there is no signed contract, no credential
 * and no published API agreement for these institutions in this repository. `implemented: false`
 * makes the server refuse activation and the UI shows "pending configuration". We never invent
 * endpoints, credentials or institutional responses, and a public consultation page is NOT treated as
 * permission to automate it.
 */

export type VerificationType = "identity" | "document" | "education" | "references" | "records" | "ocr";
export type AdapterDefinition = {
  key: string;
  name: string;
  country: string | null;
  verificationType: VerificationType;
  requirement: string;
  /** True only when a real, contract-backed client exists in code. */
  implemented: boolean;
  manualFallback: string;
};

export const ADAPTERS: AdapterDefinition[] = [
  { key: "mx_renapo_curp", name: "CURP · RENAPO (servicio autorizado)", country: "MX", verificationType: "identity", implemented: false,
    requirement: "Convenio o proveedor autorizado para consulta de CURP; credenciales emitidas al cliente investigador.",
    manualFallback: "Validación estructural del CURP + constancia CURP aportada por la persona candidata y revisada por un analista." },
  { key: "mx_ine_authorized", name: "INE · verificación de credencial (proveedor autorizado)", country: "MX", verificationType: "identity", implemented: false,
    requirement: "Contrato con proveedor autorizado para el servicio de verificación de datos de la credencial.",
    manualFallback: "Revisión manual de la credencial aportada (frente y reverso) y comparación con lo declarado." },
  { key: "mx_imss_nss", name: "NSS / semanas cotizadas · IMSS", country: "MX", verificationType: "identity", implemented: false,
    requirement: "Solo mediante constancia emitida por IMSS a la persona candidata o servicio autorizado.",
    manualFallback: "La persona candidata descarga su constancia y la carga en su portal; un analista la revisa." },
  { key: "mx_sep_cedula", name: "Cédula profesional · SEP (servicio autorizado)", country: "MX", verificationType: "education", implemented: false,
    requirement: "Servicio autorizado o convenio con la DGP/SEP. La página pública de consulta no autoriza automatizarla.",
    manualFallback: "Consulta manual por el investigador con registro de fuente y fecha, o confirmación por la institución." },
  { key: "pe_reniec_authorized", name: "DNI · RENIEC (servicio autorizado)", country: "PE", verificationType: "identity", implemented: false,
    requirement: "Acceso a servicios de RENIEC únicamente mediante convenio o proveedor autorizado.",
    manualFallback: "Validación estructural del DNI + documento aportado y revisión manual." },
  { key: "pe_migraciones_ce", name: "Carné de extranjería · Migraciones", country: "PE", verificationType: "identity", implemented: false,
    requirement: "Servicio autorizado por la Superintendencia Nacional de Migraciones.",
    manualFallback: "Revisión manual del carné aportado por la persona candidata." },
  { key: "pe_sunedu_grados", name: "Grados y títulos · SUNEDU", country: "PE", verificationType: "education", implemented: false,
    requirement: "Convenio o servicio autorizado. La consulta pública no implica autorización para automatizar.",
    manualFallback: "Constancia aportada por la persona candidata o confirmación de la universidad, revisada por un analista." },
  { key: "pe_records_authorized", name: "Certificados de antecedentes · Perú", country: "PE", verificationType: "records", implemented: false,
    requirement: "Solo con fundamento legal para el puesto, revisión jurídica registrada y certificado oficial aportado por la persona.",
    manualFallback: "La persona candidata tramita y aporta su certificado oficial; el analista registra fuente, fecha y vigencia." },
  { key: "mx_records_authorized", name: "Constancias de antecedentes · México", country: "MX", verificationType: "records", implemented: false,
    requirement: "Solo con fundamento legal para el puesto, revisión jurídica registrada y constancia oficial aportada por la persona.",
    manualFallback: "La persona candidata tramita y aporta su constancia oficial; el analista registra fuente, fecha y vigencia." },
  { key: "intl_kyc_provider", name: "Proveedor internacional de verificación de identidad", country: null, verificationType: "identity", implemented: false,
    requirement: "Contrato con un proveedor KYC/IDV, DPA firmado y evaluación de transferencias internacionales.",
    manualFallback: "Validación estructural de la MRZ del pasaporte + revisión manual asistida." },
  { key: "ocr_provider", name: "Extracción documental (OCR)", country: null, verificationType: "ocr", implemented: false,
    requirement: "Proveedor OCR contratado con tratamiento de datos acordado. El OCR nunca es autenticación oficial.",
    manualFallback: "El analista captura los campos del documento en la revisión documental." },
  { key: "malware_scan_provider", name: "Análisis antimalware de archivos", country: null, verificationType: "document", implemented: false,
    requirement: "Servicio de escaneo contratado.",
    manualFallback: "Validación de firma de archivo y bloqueo de contenido activo en PDF (ya activo en el servidor)." },
  { key: "reference_email", name: "Envío de solicitudes de referencia por correo", country: null, verificationType: "references", implemented: true,
    requirement: "Proveedor de correo de Garciloga habilitado (CODEZERO_NOTIFICATION_SEND_MODE=resend y envío aprobado).",
    manualFallback: "Copiar el enlace seguro y enviarlo desde el correo del investigador." },
];

export function adapterByKey(key: string): AdapterDefinition | undefined {
  return ADAPTERS.find(a => a.key === key);
}

export type ConnectionTest = { ok: boolean; code: string };

/**
 * Connection test. Adapters without a real implementation always fail with a clear code; we never
 * report a simulated success. The credential is read from the server environment by NAME only.
 */
export function testAdapterConnection(adapterKey: string, credentialRef: string | null, env: NodeJS.ProcessEnv = process.env): ConnectionTest {
  const def = adapterByKey(adapterKey);
  if (!def) return { ok: false, code: "UNKNOWN_ADAPTER" };
  if (!def.implemented) return { ok: false, code: "ADAPTER_PENDING_CONTRACT" };
  if (def.key === "reference_email") {
    const ready = env.CODEZERO_NOTIFICATION_SEND_MODE === "resend" && env.CODEZERO_NOTIFICATION_SENDING_APPROVED === "1" && !!env.RESEND_API_KEY;
    return ready ? { ok: true, code: "EMAIL_PROVIDER_READY" } : { ok: false, code: "EMAIL_PROVIDER_DISABLED" };
  }
  if (!credentialRef || !env[credentialRef]) return { ok: false, code: "CREDENTIAL_MISSING" };
  return { ok: false, code: "ADAPTER_PENDING_CONTRACT" };
}
