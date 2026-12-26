/**
 * DRAFT CATALOG — NOT BILLABLE, NOT WIRED TO ENTITLEMENTS OR STRIPE.
 * Source: docs/commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md.
 * organization_contracts.plan_name still only accepts starter|pro|enterprise (finding D10): wiring
 * these plans into the database and checkout requires the owner's express approval of the catalog.
 * Entitlement keys below are the ones that already exist in the schema; nothing new is granted here.
 */
import { quote360GroupCycle, REVIEW_360_MIN_EVALUATED } from "../commercial-360-cycle-proposal.mjs";

export const PLAN_CATALOG_STATUS = "draft_not_billable";

const P = (o) => Object.freeze({ ...o, entitlements: Object.freeze(o.entitlements ?? []), reviewModes: Object.freeze(o.reviewModes ?? []) });

export const PLANS = Object.freeze({
  personal_free: P({ audience: "personal", label: "Personal Free", inherits: null, entitlements: ["learning"] }),
  personal_aprende: P({ audience: "personal", label: "Personal Aprende", inherits: "personal_free", entitlements: ["academy"] }),
  personal_profesional: P({ audience: "personal", label: "Personal Profesional", inherits: "personal_aprende", entitlements: [] }),
  empresa_free: P({ audience: "company", label: "Empresa Free", inherits: null, entitlements: [] }),
  core: P({ audience: "company", label: "Core", inherits: "empresa_free", entitlements: ["time_off", "time_tracking", "performance_reviews", "screening"], reviewModes: ["90"] }),
  workforce: P({ audience: "company", label: "Workforce", inherits: "core", entitlements: [], reviewModes: ["90", "180"] }),
  growth: P({ audience: "company", label: "Growth", inherits: "workforce", entitlements: ["learning", "academy", "talent"], reviewModes: ["90", "180", "360"], included360CyclesPerYear: 1 }),
  complete: P({ audience: "company", label: "Complete 360°", inherits: "growth", entitlements: [], reviewModes: ["90", "180", "270", "360"], included360CyclesPerYear: 2 }),
});

/** Proposed prices (MXN per seat/month). Informational only until the owner approves them. */
export const PROPOSED_PRICES_MXN = Object.freeze({
  status: "requires_owner_approval",
  personal_free: { annualMonthly: 0, monthly: 0 }, personal_aprende: { annualMonthly: 29, monthly: 39 },
  personal_profesional: { annualMonthly: 59, monthly: 79 }, empresa_free: { annualMonthly: 0, monthly: 0 },
  core: { annualMonthly: 19, monthly: 25 }, workforce: { annualMonthly: 29, monthly: 39 },
  growth: { annualMonthly: 45, monthly: 59 }, complete: { annualMonthly: 59, monthly: 79 },
});

export const COMPANY_PAID_MIN_SEATS = 5;

function chain(key) {
  const out = []; let k = key;
  while (k) { const p = PLANS[k]; if (!p) throw new RangeError("PLAN_UNKNOWN"); out.unshift(p); k = p.inherits; }
  return out;
}

/** Effective plan definition with inherited entitlements/review modes merged. */
export function resolvePlan(key) {
  const c = chain(key), last = c[c.length - 1];
  return Object.freeze({
    key, audience: last.audience, label: last.label,
    entitlements: Object.freeze([...new Set(c.flatMap(p => p.entitlements))].sort()),
    reviewModes: Object.freeze(last.reviewModes.length ? [...last.reviewModes] : [...new Set(c.flatMap(p => p.reviewModes))]),
    included360CyclesPerYear: c.reduce((n, p) => Math.max(n, p.included360CyclesPerYear ?? 0), 0),
  });
}

const ROLE_TOOLS = Object.freeze({
  admin: ["inicio", "personas", "ausencias", "asistencia", "desempeno", "desempeno_admin", "screening", "formacion", "prisma", "talent", "ajustes"],
  manager: ["inicio", "mi_equipo", "ausencias_equipo", "asistencia_equipo", "desempeno", "formacion", "prisma"],
  employee: ["inicio", "mis_ausencias", "mi_asistencia", "mi_desempeno", "mi_formacion", "prisma"],
});
const TOOL_ENTITLEMENT = Object.freeze({
  ausencias: "time_off", ausencias_equipo: "time_off", mis_ausencias: "time_off",
  asistencia: "time_tracking", asistencia_equipo: "time_tracking", mi_asistencia: "time_tracking",
  desempeno: "performance_reviews", desempeno_admin: "performance_reviews", mi_desempeno: "performance_reviews",
  screening: "screening", formacion: "academy", mi_formacion: "academy", prisma: "learning", talent: "talent",
});
const ADMIN_ONLY = new Set(["desempeno_admin", "screening", "talent", "ajustes", "personas"]);

/**
 * Fail-closed access decision for one person in one organization. Any uncertainty — unknown or
 * non-active contract, connection error, missing/expired seat, guest or unknown role — falls back
 * to the free set, never to premium. Order of `tools` is the suggested menu order for that role.
 */
export function accessDecision({ planKey, contractStatus, seatStatus, role, connectionError = false }) {
  const freeKey = PLANS[planKey]?.audience === "personal" ? "personal_free" : "empresa_free";
  let reason = "ok";
  if (connectionError) reason = "connection_error";
  else if (!PLANS[planKey]) reason = "unknown_plan";
  else if (contractStatus !== "active") reason = "contract_" + (["suspended", "cancelled"].includes(contractStatus) ? contractStatus : "unknown");
  else if (PLANS[planKey].audience === "company" && planKey !== "empresa_free" && !["active", "extended"].includes(seatStatus)) reason = "seat_" + (seatStatus === "expired" ? "expired" : "unassigned");
  const effective = resolvePlan(reason === "ok" ? planKey : freeKey);
  const roleKey = ["admin", "manager", "employee"].includes(role) ? role : null;
  if (!roleKey) return Object.freeze({ planKey: effective.key, reason: reason === "ok" ? "guest_or_unknown_role" : reason, entitlements: Object.freeze([]), tools: Object.freeze([]), premium: false });
  const ents = new Set(effective.entitlements);
  const tools = ROLE_TOOLS[roleKey].filter(t => (!TOOL_ENTITLEMENT[t] || ents.has(TOOL_ENTITLEMENT[t])) && (roleKey === "admin" || !ADMIN_ONLY.has(t)));
  return Object.freeze({ planKey: effective.key, reason, entitlements: effective.entitlements, tools: Object.freeze(tools), premium: reason === "ok" && !planKey.endsWith("free"), reviewModes: effective.reviewModes });
}

/**
 * 360 cycle purchase decision. A cycle included in Growth/Complete is consumed without charge (never
 * billed twice); beyond the yearly allowance it is quoted as a whole group package. Individual 360s
 * and groups under 12 are rejected in every case.
 */
export function decide360Cycle({ planKey, evaluatedPeople, licensedSeats, includedCyclesUsedThisYear = 0, variant = "self_service" }) {
  if (!Number.isSafeInteger(evaluatedPeople) || evaluatedPeople < REVIEW_360_MIN_EVALUATED) throw new RangeError("360_GROUP_MIN_12");
  const plan = PLANS[planKey] ? resolvePlan(planKey) : null;
  const allowance = plan?.included360CyclesPerYear ?? 0;
  const coveredBySeats = Number.isSafeInteger(licensedSeats) && evaluatedPeople <= licensedSeats;
  if (allowance > 0 && includedCyclesUsedThisYear < allowance && coveredBySeats && evaluatedPeople <= 100 && variant === "self_service")
    return Object.freeze({ charge: false, source: "included_in_plan", planKey, remainingIncludedAfter: allowance - includedCyclesUsedThisYear - 1, status: PLAN_CATALOG_STATUS });
  const quote = quote360GroupCycle(evaluatedPeople, variant); // throws for >100 (multiple cycles / group quote)
  return Object.freeze({ charge: true, source: "group_package", planKey, quote, status: PLAN_CATALOG_STATUS });
}
