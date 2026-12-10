export type ReviewKind = "self" | "manager" | "peer" | "direct_report";
export type Weight = "low" | "medium" | "high";

export interface ReviewScore {
  competency_key: string;
  weight: Weight;
  required_level: number;
  score: number | null;
  comment: string | null;
}

export interface Review {
  id: string;
  organization_id: string;
  cycle_id: string;
  subject_id: string;
  reviewer_id: string;
  kind: ReviewKind;
  position_key: string;
  state: "draft" | "submitted";
  overall_comment: string | null;
  submitted_at: string | null;
  perf_review_scores: ReviewScore[];
}

export interface GapRow {
  competency_key: string;
  weight: Weight;
  required_level: number;
  self_score: number | null;
  manager_score: number | null;
  peer_score: number | null;
  peer_count: number;
  current_level: number | null;
  gap: number | null;
}

export interface KeyResultInput {
  id?: string;
  competency_key?: string | null;
  description: string;
  start_value?: number;
  target_value: number;
  current_value?: number;
  unit?: string;
  due_on?: string | null;
  owner_id?: string | null;
}

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };
