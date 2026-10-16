export type SupportEscalationKind =
  | 'urgent_unassigned' | 'response_overdue' | 'resolution_overdue'
  | 'response_at_risk' | 'resolution_at_risk';
export type SupportPriority = 'low' | 'normal' | 'high' | 'urgent';
export interface SupportEscalationCandidate {
  ticketId: number;
  kind: SupportEscalationKind;
  // Existing SLA producer declares priority as string; runtime narrows it.
  priority: string;
  assigned: boolean;
  dueAt: string;
  dedupeKey: string;
}
export interface SupportAlertEvent {
  readonly eventType: string;
  readonly subjectType: 'support_ticket';
  readonly subjectId: number;
  readonly dueAt: string;
  readonly priority: SupportPriority;
  readonly recipientScope: 'platform_support_staff';
  readonly dedupeKey: string;
}
export function planSupportAlerts(
  candidates: SupportEscalationCandidate[],
  options?: {persistedKeys?: string[]; limit?: number}
): ReadonlyArray<Readonly<SupportAlertEvent>>;
export function supportAlertRetry(
  attempt: number, nowIso: string
): Readonly<{attempt: number; retryAt: string | null; terminal: boolean}>;
