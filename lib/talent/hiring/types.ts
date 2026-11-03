export interface Offer {
  id: string;
  status: string;
  salary_cents: number;
  currency: string;
  start_date: string;
  expires_at: string;
}
export interface Candidate {
  applicationId: string;
  stage: string;
  lists: string[];
  profile: {
    name: string;
    summary: string;
    competencies: { name: string; score: number }[];
    evidence: { kind: string; title: string; summary: string }[];
  };
  offers: Offer[];
  interviews: { id: string; scheduled_at: string; status: string }[];
  placements: { id: string; status: string; start_date: string }[];
  warranties: {
    id: string;
    placement_id: string;
    status: string;
    ends_on: string;
  }[];
}
export interface Room {
  vacancyId: string;
  clientId: string;
  title: string;
  status: string;
  version: number;
  cancelled: boolean;
  exportAllowed: boolean;
  canPlace: boolean;
  role: string;
  approvers: string[];
  candidates: Candidate[];
  events: {
    id: string;
    kind: string;
    actor: string;
    applicationId: string;
    payload: Record<string, unknown>;
    at: string;
    version: number;
  }[];
}
