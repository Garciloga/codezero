import type { TalentActorRole } from "./types.ts";

// Permission matrix. RLS is the enforcement; this matrix is the UI/server contract and is
// verified against RLS behaviour in scripts/talent-foundation-db-check.mjs.
export const TALENT_PERMISSIONS = [
  "clients.read", "clients.write",
  "vacancies.read", "vacancies.write", "vacancies.assign",
  "candidates.read", "candidates.write", "candidates.link",
  "consent.read", "consent.record_own", "consent.record_on_behalf",
  "applications.read", "applications.create", "applications.move",
  "pipeline.read",
  "interviews.read", "interviews.write",
  "assessments.read", "assessments.write",
  "evidence.read_internal", "evidence.submit_own",
  "shortlists.read", "shortlists.write",
  "offers.read_own", "offers.read", "offers.write",
  "placements.read", "placements.write",
  "billing.read", "billing.write",
  "flags.read", "roles.manage",
] as const;
export type TalentPermission = (typeof TALENT_PERMISSIONS)[number];

/** "scoped" = only on vacancies assigned via talent_vacancy_members (hiring_manager) or own records (candidate). */
export type Grant = "all" | "scoped";

const staffRead: TalentPermission[] = ["clients.read", "flags.read"];
const scopedHm: TalentPermission[] = [
  "vacancies.read", "candidates.read", "applications.read", "pipeline.read", "interviews.read",
  "assessments.read", "assessments.write", "evidence.read_internal", "shortlists.read", "offers.read",
];
const recruiterAll: TalentPermission[] = [
  ...staffRead, "clients.write", "vacancies.read", "vacancies.write", "vacancies.assign",
  "candidates.read", "candidates.write", "consent.read", "consent.record_on_behalf",
  "applications.read", "applications.create", "applications.move", "pipeline.read",
  "interviews.read", "interviews.write", "assessments.read", "assessments.write", "evidence.read_internal",
  "shortlists.read", "shortlists.write", "offers.read", "placements.read",
];
// Server-only permissions (service_role code paths that first check the actor's role).
const ownerServer: TalentPermission[] = ["offers.write", "placements.write", "billing.write", "candidates.link", "roles.manage"];

export const TALENT_ROLE_MATRIX: Record<TalentActorRole, Partial<Record<TalentPermission, Grant>>> = {
  owner: Object.fromEntries([...recruiterAll, "billing.read", ...ownerServer].map((p) => [p, "all"])) as Partial<Record<TalentPermission, Grant>>,
  recruiter: Object.fromEntries([...recruiterAll, "offers.write"].map((p) => [p, "all"])) as Partial<Record<TalentPermission, Grant>>,
  hiring_manager: Object.fromEntries([...staffRead.map((p) => [p, "all"]), ...scopedHm.map((p) => [p, "scoped"])]) as Partial<Record<TalentPermission, Grant>>,
  candidate: {
    "candidates.read": "scoped", "consent.read": "scoped", "consent.record_own": "scoped", "applications.read": "scoped",
    "interviews.read": "scoped", "evidence.submit_own": "scoped", "offers.read_own": "scoped",
  },
};

export function grantFor(role: TalentActorRole | null, permission: TalentPermission): Grant | null {
  return role ? TALENT_ROLE_MATRIX[role][permission] ?? null : null;
}
export function can(role: TalentActorRole | null, permission: TalentPermission): boolean {
  return grantFor(role, permission) !== null;
}
