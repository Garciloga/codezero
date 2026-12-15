/**
 * Background Screening · identity engine (country adapters, pure functions).
 *
 * IMPORTANT: everything here is STRUCTURAL validation (format, dates, check digits published by the
 * issuing standard). It never confirms that a person or a document exists. Official confirmation only
 * happens through an authorized integration (see adapters.ts), which stays disabled until a contract,
 * credentials and legal authorization exist, or through manual review by an analyst.
 */

export type IdentityDocType =
  | "mx_curp" | "mx_nss" | "mx_rfc" | "mx_ine"
  | "pe_dni" | "pe_ce"
  | "passport_mrz" | "national_id_generic";

export type StructureResult = {
  docType: IdentityDocType;
  valid: boolean;
  /** Machine-readable issues (translated in the UI). */
  issues: string[];
  /** Data that the structure itself encodes (e.g. birth date inside a CURP). Never sent anywhere. */
  derived: Record<string, string>;
  /** Always "structure": the UI must never present this as official authentication. */
  level: "structure";
};

export const IDENTITY_DOC_TYPES: { id: IdentityDocType; country: string | null; label: string }[] = [
  { id: "mx_curp", country: "MX", label: "CURP" },
  { id: "mx_nss", country: "MX", label: "NSS (IMSS)" },
  { id: "mx_rfc", country: "MX", label: "RFC" },
  { id: "mx_ine", country: "MX", label: "Credencial INE (clave de elector)" },
  { id: "pe_dni", country: "PE", label: "DNI" },
  { id: "pe_ce", country: "PE", label: "Carné de extranjería" },
  { id: "passport_mrz", country: null, label: "Pasaporte (línea MRZ)" },
  { id: "national_id_generic", country: null, label: "Identificación nacional (otra)" },
];

const MX_STATES = new Set(["AS","BC","BS","CC","CL","CM","CS","CH","DF","DG","GT","GR","HG","JC","MC","MN","MS","NT","NL","OC","PL","QT","QR","SP","SL","SR","TC","TS","TL","VZ","YN","ZS","NE"]);

const clean = (v: string) => (v ?? "").normalize("NFC").toUpperCase().replace(/[\s-]/g, "");

function validDate(yy: string, mm: string, dd: string, century: number): string | null {
  const y = century + Number(yy), m = Number(mm), d = Number(dd);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** CURP: RENAPO structure + check digit (position 18). */
export function validateCurp(raw: string): StructureResult {
  const v = clean(raw), issues: string[] = [], derived: Record<string, string> = {};
  const re = /^([A-Z][AEIOUX][A-Z]{2})(\d{2})(\d{2})(\d{2})([HMX])([A-Z]{2})([B-DF-HJ-NP-TV-Z]{3})([A-Z\d])(\d)$/;
  const m = re.exec(v);
  if (!m) return { docType: "mx_curp", valid: false, issues: ["format"], derived, level: "structure" };
  const century = /\d/.test(m[8]) ? 1900 : 2000;
  const birth = validDate(m[2], m[3], m[4], century);
  if (!birth) issues.push("birth_date");
  else derived.birth_date = birth;
  if (!MX_STATES.has(m[6])) issues.push("state_code");
  derived.sex_marker = m[5];
  const dict = "0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += dict.indexOf(v[i]) * (18 - i);
  const digit = (10 - (sum % 10)) % 10;
  if (digit !== Number(m[9])) issues.push("check_digit");
  return { docType: "mx_curp", valid: issues.length === 0, issues, derived, level: "structure" };
}

/** Luhn mod-10 over a digit string, returns the check digit. */
export function luhnDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    let n = Number(body[body.length - 1 - i]);
    if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return (10 - (sum % 10)) % 10;
}

/** NSS (IMSS): 11 digits, last digit is a Luhn check digit. */
export function validateNss(raw: string): StructureResult {
  const v = clean(raw), issues: string[] = [];
  if (!/^\d{11}$/.test(v)) return { docType: "mx_nss", valid: false, issues: ["format"], derived: {}, level: "structure" };
  if (luhnDigit(v.slice(0, 10)) !== Number(v[10])) issues.push("check_digit");
  return { docType: "mx_nss", valid: issues.length === 0, issues, derived: { subdelegation: v.slice(0, 2), registration_year: v.slice(2, 4) }, level: "structure" };
}

/** RFC (persona física 13 / moral 12): structure and embedded date only (SAT check digit not asserted). */
export function validateRfc(raw: string): StructureResult {
  const v = clean(raw);
  const m = /^([A-ZÑ&]{3,4})(\d{2})(\d{2})(\d{2})([A-Z\d]{3})$/.exec(v);
  if (!m) return { docType: "mx_rfc", valid: false, issues: ["format"], derived: {}, level: "structure" };
  const now = new Date().getUTCFullYear() % 100;
  const date = validDate(m[2], m[3], m[4], Number(m[2]) > now ? 1900 : 2000);
  return { docType: "mx_rfc", valid: !!date, issues: date ? [] : ["birth_date"], derived: date ? { date } : {}, level: "structure" };
}

/** INE clave de elector: 18 chars (6 letters, 6 digits date, 2 digits state, H/M, 3 digits). */
export function validateIne(raw: string): StructureResult {
  const v = clean(raw);
  const m = /^([A-Z]{6})(\d{2})(\d{2})(\d{2})(\d{2})([HMX])(\d{3})$/.exec(v);
  if (!m) return { docType: "mx_ine", valid: false, issues: ["format"], derived: {}, level: "structure" };
  const now = new Date().getUTCFullYear() % 100;
  const date = validDate(m[2], m[3], m[4], Number(m[2]) > now ? 1900 : 2000);
  return { docType: "mx_ine", valid: !!date, issues: date ? [] : ["birth_date"], derived: date ? { birth_date: date } : {}, level: "structure" };
}

/** Peru DNI: 8 digits. (The printed verification character is not asserted here.) */
export function validateDni(raw: string): StructureResult {
  const v = clean(raw);
  const ok = /^\d{8}$/.test(v);
  return { docType: "pe_dni", valid: ok, issues: ok ? [] : ["format"], derived: {}, level: "structure" };
}

/** Peru carné de extranjería: 9 to 12 alphanumeric characters. */
export function validateCe(raw: string): StructureResult {
  const v = clean(raw);
  const ok = /^[A-Z0-9]{9,12}$/.test(v) && /\d/.test(v);
  return { docType: "pe_ce", valid: ok, issues: ok ? [] : ["format"], derived: {}, level: "structure" };
}

/** ICAO 9303 check digit (weights 7-3-1, '<' = 0, A = 10). */
export function mrzCheckDigit(field: string): number {
  const w = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    const c = field[i];
    const val = c === "<" ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55;
    sum += val * w[i % 3];
  }
  return sum % 10;
}

/** Passport TD3 second MRZ line (44 characters). */
export function validatePassportMrz(raw: string): StructureResult {
  const v = (raw ?? "").toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z0-9<]{44}$/.test(v)) return { docType: "passport_mrz", valid: false, issues: ["format"], derived: {}, level: "structure" };
  const issues: string[] = [];
  const num = v.slice(0, 9), numCd = v[9], nat = v.slice(10, 13), birth = v.slice(13, 19), birthCd = v[19];
  const sex = v[20], exp = v.slice(21, 27), expCd = v[27], personal = v.slice(28, 42), personalCd = v[42], finalCd = v[43];
  const cd = (s: string, c: string) => /\d/.test(c) && mrzCheckDigit(s) === Number(c);
  if (!cd(num, numCd)) issues.push("document_number_check");
  if (!cd(birth, birthCd)) issues.push("birth_date_check");
  if (!cd(exp, expCd)) issues.push("expiry_check");
  if (!(personalCd === "<" && /^<+$/.test(personal)) && !cd(personal, personalCd)) issues.push("personal_number_check");
  const composite = v.slice(0, 10) + v.slice(13, 20) + v.slice(21, 43);
  if (!cd(composite, finalCd)) issues.push("composite_check");
  const now = new Date().getUTCFullYear() % 100;
  const birthDate = validDate(birth.slice(0, 2), birth.slice(2, 4), birth.slice(4, 6), Number(birth.slice(0, 2)) > now ? 1900 : 2000);
  const expiry = validDate(exp.slice(0, 2), exp.slice(2, 4), exp.slice(4, 6), 2000);
  if (!birthDate) issues.push("birth_date");
  if (!expiry) issues.push("expiry");
  else if (expiry < new Date().toISOString().slice(0, 10)) issues.push("expired");
  const derived: Record<string, string> = { nationality: nat.replace(/</g, ""), sex };
  if (birthDate) derived.birth_date = birthDate;
  if (expiry) derived.expires_on = expiry;
  return { docType: "passport_mrz", valid: issues.length === 0, issues, derived, level: "structure" };
}

export function validateIdentity(docType: IdentityDocType, value: string): StructureResult {
  switch (docType) {
    case "mx_curp": return validateCurp(value);
    case "mx_nss": return validateNss(value);
    case "mx_rfc": return validateRfc(value);
    case "mx_ine": return validateIne(value);
    case "pe_dni": return validateDni(value);
    case "pe_ce": return validateCe(value);
    case "passport_mrz": return validatePassportMrz(value);
    default: {
      const v = clean(value);
      const ok = /^[A-Z0-9]{4,24}$/.test(v);
      return { docType: "national_id_generic", valid: ok, issues: ok ? [] : ["format"], derived: {}, level: "structure" };
    }
  }
}

/** Data minimization: store only the last 4 characters. */
export function maskDocumentNumber(value: string): string {
  const v = clean(value);
  if (v.length <= 4) return "•".repeat(v.length);
  return "•".repeat(Math.min(v.length - 4, 8)) + v.slice(-4);
}

export function normalizeName(v: string): string {
  return (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z\s]/g, " ").replace(/\s+/g, " ").trim();
}

export type Inconsistency = { field: string; declared: string; document: string };

/**
 * Compares data declared by the candidate with data read from a document (entered by an analyst or,
 * in the future, extracted by an authorized OCR provider). Returns discrepancies for HUMAN review.
 */
export function compareDeclaredToDocument(declared: Record<string, string | undefined>, document: Record<string, string | undefined>): Inconsistency[] {
  const out: Inconsistency[] = [];
  for (const field of Object.keys(document)) {
    const a = declared[field], b = document[field];
    if (!a || !b) continue;
    if (field.includes("name")) {
      const ta = new Set(normalizeName(a).split(" ")), tb = normalizeName(b).split(" ");
      const shared = tb.filter(t => ta.has(t)).length;
      if (shared < Math.min(2, tb.length) || shared / Math.max(ta.size, tb.length) < 0.5) out.push({ field, declared: a, document: b });
    } else if (field.includes("date") || field === "expires_on") {
      if (a.slice(0, 10) !== b.slice(0, 10)) out.push({ field, declared: a, document: b });
    } else if (normalizeName(a) !== normalizeName(b)) out.push({ field, declared: a, document: b });
  }
  return out;
}
