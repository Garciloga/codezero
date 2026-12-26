export type SupportReviewObservation =
  | 'needs_followup' | 'linked_observed' | 'unlinked_observed'
  | 'storage_unverified' | 'dismissed';
export interface SupportReviewAction {
  readonly scanId: number;
  readonly requestId: string;
  readonly observation: SupportReviewObservation;
  readonly note: string;
}
export const SUPPORT_REVIEW_OBSERVATIONS: readonly SupportReviewObservation[];
export function prepareSupportReviewAction(raw: {
  scanId: string; requestId: string; observation: string; note: string;
}): Readonly<SupportReviewAction>;
