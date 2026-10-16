export const CRM_STAGES = ["qualification","discovery","proposal","negotiation","won","lost"] as const;
export const CRM_LIFECYCLES = ["prospect","onboarding","customer","inactive"] as const;
export const CRM_ACTIVITY_KINDS = ["call","meeting","email","note"] as const;
export const CRM_TASK_STATES = ["open","done"] as const;
export const CRM_OPPORTUNITY_TYPES = ["new_business","renewal","expansion"] as const;
export const CRM_PLAN_STATES = ["planned","active","paused","completed"] as const;
export const CRM_LEAD_STATES = ["new","qualified","disqualified"] as const;
export const CRM_MILESTONE_CODES = ["kickoff","configuration","training","go_live"] as const;
export const CRM_MILESTONE_STATES = ["pending","in_progress","done"] as const;
export const CRM_ADOPTION_SOURCES = ["customer_reported","csm_observed"] as const;
export const CRM_FEEDBACK_SOURCES = ["customer_reported","csm_recorded"] as const;

export function crmCanRead(role: unknown): boolean {
  return role === "owner" || role === "admin" || role === "manager" || role === "supervisor";
}
export function crmCanWrite(role: unknown): boolean {
  return role === "owner" || role === "admin" || role === "manager";
}

export class CrmValidationError extends Error {
  constructor(message: string) { super(message); this.name = "CrmValidationError"; }
}

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function crmText(value: unknown, max: number, label: string, required = true): string | null {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return null;
    throw new CrmValidationError(label + ": tipo inválido");
  }
  const text = value.normalize("NFC").trim();
  if ((required && text.length < 2) || text.length > max || UNSAFE.test(text)) {
    throw new CrmValidationError(label + ": valor inválido");
  }
  return text || null;
}

export function crmUuid(value: unknown, label: string, required = true): string | null {
  if (!required && (value === null || value === undefined || value === "")) return null;
  if (typeof value !== "string" || !UUID.test(value)) throw new CrmValidationError(label + ": UUID inválido");
  return value.toLowerCase();
}

export function crmEnum<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) throw new CrmValidationError(label + ": opción inválida");
  return value as T;
}

export function crmEmail(value: unknown): string {
  const text = crmText(value, 200, "correo")!;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(text)) throw new CrmValidationError("correo: formato inválido");
  return text.toLowerCase();
}

export function crmAmountCents(value: unknown): number {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(value)) {
    throw new CrmValidationError("monto: inválido");
  }
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function crmPercent(value: unknown): number {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]?|100)$/.test(value)) {
    throw new CrmValidationError("progreso: porcentaje inválido");
  }
  return Number(value);
}

export function crmDate(value: unknown, label: string, required = false): string | null {
  if (!required && (value === "" || value === null || value === undefined)) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new CrmValidationError(label + ": fecha inválida");
  const timestamp = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new CrmValidationError(label + ": fecha inexistente");
  }
  return value;
}

export function crmEvidenceNote(value: unknown): string {
  const text = crmText(value,1000,"evidencia")!;
  if (text.length < 4) throw new CrmValidationError("evidencia: se necesitan al menos cuatro caracteres");
  return text;
}

export function crmRating(value: unknown): number {
  if (typeof value !== "string" || !/^(?:[0-9]|10)$/.test(value)) {
    throw new CrmValidationError("calificación: debe estar entre 0 y 10");
  }
  return Number(value);
}

export function crmObservedOn(value: unknown, today: string): string {
  const date = crmDate(value,"fecha de observación",true)!;
  if (date > crmDate(today,"hoy",true)!) {
    throw new CrmValidationError("fecha de observación: no puede ser futura");
  }
  return date;
}

export function crmContactEmail(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return crmEmail(value);
}

/** A preliminary, explainable commercial-signal score, not an inferred NPS or product-adoption metric. */
export function crmCommercialSignals(input: {
  lastInteractionAt?: string | null;
  overdueOpenTasks: number;
  renewalOn?: string | null;
  hasActiveRenewalOpportunity: boolean;
}, today: string): { score: number | null; risk: "unknown" | "low" | "medium" | "high"; reasons: string[] } {
  const asOf = crmDate(today, "hoy", true)!;
  const current = Date.parse(asOf + "T00:00:00Z");
  const interaction = input.lastInteractionAt ? Date.parse(input.lastInteractionAt) : NaN;
  // End of the requested UTC calendar day, to include interactions recorded
  // later on that same day without silently accepting future-dated activity.
  const validInteraction = Number.isFinite(interaction) && interaction < current + 86400000;
  const validOverdue = Number.isSafeInteger(input.overdueOpenTasks) && input.overdueOpenTasks >= 0;
  // A distant renewal date alone does not establish actual engagement or
  // justify a perfect score. Invalid dates are unavailable evidence, not 500s.
  let renewalDays: number | null = null;
  if (input.renewalOn) {
    try {
      const renewal = crmDate(input.renewalOn,"renovación",true)!;
      renewalDays = Math.ceil((Date.parse(renewal+"T00:00:00Z")-current)/86400000);
    } catch { renewalDays = null; }
  }
  if (!validOverdue) {
    return { score: null, risk: "unknown", reasons: ["Datos de tareas no verificables"] };
  }
  if (!validInteraction && input.overdueOpenTasks === 0
    && (renewalDays === null || renewalDays > 45)) {
    return { score: null, risk: "unknown", reasons: ["No hay señales comerciales suficientes"] };
  }
  let score = 100;
  const reasons: string[] = [];
  if (validInteraction) {
    const inactiveDays = Math.max(0,Math.floor((current - interaction) / 86400000));
    if (inactiveDays >= 60) { score -= 45; reasons.push("Más de 60 días sin interacción"); }
    else if (inactiveDays >= 30) { score -= 25; reasons.push("Más de 30 días sin interacción"); }
  }
  const overdue = Math.min(3, input.overdueOpenTasks);
  if (overdue) { score -= overdue * 10; reasons.push(overdue + " tareas vencidas abiertas"); }
  if (renewalDays !== null) {
    if (renewalDays <= 45 && !input.hasActiveRenewalOpportunity) {
      score -= 20;
      reasons.push("Renovación próxima o vencida sin oportunidad activa");
    }
  }
  score = Math.max(0, score);
  return { score, risk: score < 50 ? "high" : score < 75 ? "medium" : "low", reasons };
}

/** Progress is unknown rather than a fabricated percentage when no milestones exist. */
export function crmOnboardingProgress(statuses: readonly string[]): number | null {
  if (!statuses.length) return null;
  const done = statuses.filter(status => status === "done").length;
  return Math.round((100 * done) / statuses.length);
}

/** A deterministic, non-scheduled alert classifier; UI evaluates current CRM data on read. */
export function crmAccountAlerts(input: {
  renewalOn?: string | null;
  hasActiveRenewalOpportunity: boolean;
  overdueOpenTasks: number;
  lastInteractionAt?: string | null;
}, today: string): readonly string[] {
  const current = Date.parse(crmDate(today,"hoy",true)! + "T00:00:00Z");
  const alerts: string[] = [];
  if (Number.isSafeInteger(input.overdueOpenTasks) && input.overdueOpenTasks > 0) {
    alerts.push("tasks_overdue");
  }
  if (input.renewalOn) {
    // Invalid external dates cannot suppress other valid alerts or crash SSR.
    try {
      const due = Date.parse(crmDate(input.renewalOn,"renovación",true)! + "T00:00:00Z");
      if (Math.ceil((due - current) / 86400000) <= 45 && !input.hasActiveRenewalOpportunity) {
        alerts.push("renewal_attention");
      }
    } catch { /* Invalid renewal evidence is not an actionable alert. */ }
  }
  if (input.lastInteractionAt) {
    const at = Date.parse(input.lastInteractionAt);
    if (Number.isFinite(at) && at <= current && (current - at) / 86400000 >= 30) {
      alerts.push("stale_relationship");
    }
  }
  return alerts;
}
