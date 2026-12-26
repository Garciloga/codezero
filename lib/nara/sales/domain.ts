/**
 * Nara Sales Autopilot - Phase 1, pure domain model.
 * No API calls, DB writes, contact sending, or billing. Harkat remains the CRM of record.
 */
export const NARA_SALES_PHASE = "architecture_only" as const;

export type SalesOrigin = "apollo" | "garciloga_inbound" | "manual";
export type SalesOffering =
  "enterprise_modular" | "time_tracking" | "time_off" | "talent_ondemand";
export type SalesStage =
  "discovered" | "qualified" | "outreach_ready" | "contacted" |
  "replied" | "demo_requested" | "proposal" | "won" | "lost" | "do_not_contact";
export type SalesEvent =
  "qualify" | "prepare_outreach" | "record_contact" | "record_reply" |
  "request_demo" | "prepare_proposal" | "close_won" | "close_lost" | "opt_out";

export type SalesLead = Readonly<{
  id: string;
  workspaceId: string;
  origin: SalesOrigin;
  externalRef: string | null;
  companyName: string;
  offering: SalesOffering;
  stage: SalesStage;
  lastChangedAt: string;
}>;

/** Contract only; neither adapter is instantiated in this phase. */
export interface ProspectSourcePort {
  readonly origin: SalesOrigin;
  discover(input: Readonly<{workspaceId: string; limit: number}>): Promise<readonly unknown[]>;
}
export interface HarkatSalesPort {
  findByExternalRef(input: Readonly<{workspaceId: string; origin: SalesOrigin; externalRef: string}>): Promise<string | null>;
  recordLead(lead: SalesLead, idempotencyKey: string): Promise<void>;
  recordEvent(input: Readonly<{workspaceId: string; leadId: string; event: SalesEvent; at: string; idempotencyKey: string}>): Promise<void>;
}

const transitions: Readonly<Record<Exclude<SalesEvent,"opt_out"|"close_lost">,
  Readonly<Partial<Record<SalesStage,SalesStage>>>>> = {
  qualify: {discovered:"qualified"},
  prepare_outreach: {qualified:"outreach_ready"},
  record_contact: {outreach_ready:"contacted"},
  record_reply: {contacted:"replied"},
  request_demo: {replied:"demo_requested"},
  prepare_proposal: {demo_requested:"proposal"},
  close_won: {proposal:"won"}
};
const terminal = new Set<SalesStage>(["won","lost","do_not_contact"]);

/** Invalid transitions fail closed. Opt-out is terminal, and never undone automatically. */
export function nextSalesStage(stage: SalesStage, event: SalesEvent): SalesStage {
  if (terminal.has(stage)) throw new Error("NARA_SALES_TERMINAL_STAGE");
  if (event === "opt_out") return "do_not_contact";
  if (event === "close_lost") return "lost";
  const next = transitions[event]?.[stage];
  if (!next) throw new Error("NARA_SALES_INVALID_TRANSITION");
  return next;
}

/** Stable per-workspace namespace; no contact identity appears in logs or keys. */
export function salesLeadDedupKey(input: Pick<SalesLead,"workspaceId"|"origin"|"externalRef">): string {
  if (!input.workspaceId.trim() || !input.externalRef?.trim())
    throw new Error("NARA_SALES_DEDUP_REFERENCE_REQUIRED");
  return JSON.stringify([input.workspaceId,input.origin,input.externalRef]);
}
