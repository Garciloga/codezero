/** Nara Sales Phase 1: pure, fail-closed outbound authorization. No sender exists. */
import type {SalesLead} from "./domain.ts";

export type SalesContactPolicy = Readonly<{
  enabled: boolean;
  ownerDelegated: boolean;
  outboundEnabled: boolean;
  dailyContactLimit: number;
  contactsToday: number;
  paidBudgetMxn: 0;
}>;
export type ContactContext = Readonly<{
  lead: SalesLead;
  workspaceId: string;
  permissionVerified: boolean;
  contactSuppressed: boolean;
  duplicateDetected: boolean;
  validBusinessHours: boolean;
  senderConnected: boolean;
}>;
export type ContactGate = Readonly<{
  allowed: boolean;
  reason:
    "DISABLED" | "NOT_DELEGATED" | "OUTBOUND_DISABLED" |
    "INVALID_POLICY" | "TENANT_MISMATCH" | "NOT_READY" |
    "CONTACT_NOT_PERMITTED" | "SUPPRESSED" | "DUPLICATE" |
    "OUTSIDE_BUSINESS_HOURS" | "QUOTA_EXHAUSTED" | "SENDER_MISSING" | "ELIGIBLE";
  paidBudgetMxn: 0;
}>;

export const INITIAL_SALES_POLICY: SalesContactPolicy = Object.freeze({
  enabled:false,ownerDelegated:false,outboundEnabled:false,
  dailyContactLimit:0,contactsToday:0,paidBudgetMxn:0
});

/** This is only a decision function; it never calls email, Apollo, Harkat or Stripe. */
export function assessSalesContact(
  policy: SalesContactPolicy, context: ContactContext
): ContactGate {
  const deny=(reason: ContactGate["reason"]): ContactGate=>({
    allowed:false,reason,paidBudgetMxn:0
  });
  if (!policy.enabled) return deny("DISABLED");
  if (!policy.ownerDelegated) return deny("NOT_DELEGATED");
  if (!policy.outboundEnabled) return deny("OUTBOUND_DISABLED");
  if (policy.paidBudgetMxn!==0 ||
      !Number.isSafeInteger(policy.dailyContactLimit) || policy.dailyContactLimit<0 ||
      !Number.isSafeInteger(policy.contactsToday) || policy.contactsToday<0)
    return deny("INVALID_POLICY");
  if (!context.workspaceId || context.workspaceId!==context.lead.workspaceId)
    return deny("TENANT_MISMATCH");
  if (context.lead.stage!=="outreach_ready") return deny("NOT_READY");
  if (context.contactSuppressed) return deny("SUPPRESSED");
  if (!context.permissionVerified) return deny("CONTACT_NOT_PERMITTED");
  if (context.duplicateDetected) return deny("DUPLICATE");
  if (!context.validBusinessHours) return deny("OUTSIDE_BUSINESS_HOURS");
  if (policy.contactsToday>=policy.dailyContactLimit) return deny("QUOTA_EXHAUSTED");
  if (!context.senderConnected) return deny("SENDER_MISSING");
  return {allowed:true,reason:"ELIGIBLE",paidBudgetMxn:0};
}
