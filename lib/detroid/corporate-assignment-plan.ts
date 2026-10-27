/** Read-only candidate for Detroid corporate assignment. Not an authorization,
 * persistence, billing, or publication boundary. Inputs MUST be hydrated from
 * trusted live organization/team membership and scenario-publishing records.
 */
export type AssignmentActor = {
  id: string; organizationId: string; active: boolean; canAssign: boolean;
};
export type PublishedScenario = {
  id: string; version: number; organizationId: string;
  state: 'draft' | 'in_review' | 'published' | 'archived';
  digest: string; publishedAt: string | null;
};
export type TeamMember = {
  userId: string; organizationId: string; active: boolean;
  teamIds: readonly string[]; eligible: boolean;
};
export type ExistingAssignment = {
  organizationId: string; campaignId: string; userId: string;
  scenarioId: string; scenarioVersion: number;
  status: 'active' | 'completed' | 'revoked';
};
export type CampaignAssignmentInput = {
  campaignId: string; organizationId: string; teamId: string; requestId: string;
  actor: AssignmentActor; scenario: PublishedScenario;
  members: readonly TeamMember[]; recipientIds: readonly string[];
  existing: readonly ExistingAssignment[];
  availableFrom: string; dueAt: string | null;
};
export type PlannedAssignment = {
  organizationId: string; campaignId: string; teamId: string;
  userId: string; scenarioId: string; scenarioVersion: number;
  scenarioDigest: string; requestId: string; idempotencyKey: string;
  availableFrom: string; dueAt: string | null;
};
export type CampaignAssignmentPlan = {
  kind: 'detroid_corporate_assignment_plan_v1';
  campaignId: string; organizationId: string; teamId: string;
  scenario: { id: string; version: number; digest: string };
  operations: PlannedAssignment[];
  alreadyAssigned: number; requiresManualReview: number;
  requested: number; requiresAtomicWrite: true; grantsAccess: false;
};
const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const validId = (s: unknown): s is string => typeof s === 'string' && ID.test(s);
function reject(code: string): never { throw Error(code); }
function instant(text: unknown): number {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(text)) reject('ASSIGNMENT_INVALID_WINDOW');
  const time = Date.parse(text);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== text) reject('ASSIGNMENT_INVALID_WINDOW');
  return time;
}
/** Plan a bounded, all-or-nothing set of inserts. The caller must verify that
 * roster+existing are complete scoped snapshots and commit uniqueness/CAS in DB.
 * Never call using membership/permissions asserted by the browser.
 */
export function planCorporateAssignments(input: CampaignAssignmentInput): CampaignAssignmentPlan {
  if (!input || !validId(input.organizationId) || !validId(input.campaignId) ||
      !validId(input.teamId) || !validId(input.requestId)) reject('ASSIGNMENT_INVALID_CONTEXT');
  const {actor, scenario} = input;
  if (!actor || !validId(actor.id) || actor.organizationId !== input.organizationId ||
      actor.active !== true || actor.canAssign !== true) reject('ASSIGNMENT_ACCESS_DENIED');
  if (!scenario || !validId(scenario.id) || scenario.organizationId !== input.organizationId ||
      !Number.isSafeInteger(scenario.version) || scenario.version < 1 ||
      scenario.state !== 'published' || !DIGEST.test(scenario.digest) || !scenario.publishedAt)
    reject('ASSIGNMENT_SCENARIO_UNAVAILABLE');
  const start = instant(input.availableFrom);
  const published = instant(scenario.publishedAt);
  if (start < published) reject('ASSIGNMENT_INVALID_WINDOW');
  if (input.dueAt !== null && instant(input.dueAt) <= start) reject('ASSIGNMENT_INVALID_WINDOW');
  if (!Array.isArray(input.members) || !Array.isArray(input.recipientIds) ||
      !Array.isArray(input.existing) || input.recipientIds.length > 200 ||
      input.members.length > 5000 || input.existing.length > 5000) reject('ASSIGNMENT_INVALID_BATCH');
  const roster = new Map<string, TeamMember>();
  for (const member of input.members) {
    if (!member || !validId(member.userId) || member.organizationId !== input.organizationId ||
        typeof member.active !== 'boolean' || typeof member.eligible !== 'boolean' ||
        !Array.isArray(member.teamIds) || member.teamIds.some((t: string) => !validId(t)) ||
        new Set(member.teamIds).size !== member.teamIds.length || roster.has(member.userId))
      reject('ASSIGNMENT_INVALID_ROSTER');
    roster.set(member.userId, member);
  }
  const existing = new Map<string, ExistingAssignment>();
  for (const assignment of input.existing) {
    if (!assignment || assignment.organizationId !== input.organizationId ||
        assignment.campaignId !== input.campaignId || !validId(assignment.userId) ||
        !validId(assignment.scenarioId) || !Number.isSafeInteger(assignment.scenarioVersion) ||
        assignment.scenarioVersion < 1 || !['active','completed','revoked'].includes(assignment.status) ||
        existing.has(assignment.userId)) reject('ASSIGNMENT_INVALID_LEDGER');
    existing.set(assignment.userId, assignment);
  }
  const recipients = new Set<string>();
  for (const userId of input.recipientIds) {
    if (!validId(userId) || recipients.has(userId)) reject('ASSIGNMENT_INVALID_RECIPIENT');
    recipients.add(userId);
    const member = roster.get(userId);
    // Do not identify which user or whether they exist across tenant boundaries.
    if (!member || !member.active || !member.eligible || !member.teamIds.includes(input.teamId))
      reject('ASSIGNMENT_RECIPIENT_NOT_ELIGIBLE');
  }
  let alreadyAssigned = 0, requiresManualReview = 0;
  const operations: PlannedAssignment[] = [];
  for (const userId of [...recipients].sort()) {
    const prior = existing.get(userId);
    if (prior) {
      if (prior.scenarioId !== scenario.id || prior.scenarioVersion !== scenario.version)
        reject('ASSIGNMENT_CAMPAIGN_VERSION_CONFLICT');
      if (prior.status === 'revoked') requiresManualReview++;
      else alreadyAssigned++;
      continue;
    }
    operations.push({organizationId:input.organizationId,campaignId:input.campaignId,
      teamId:input.teamId,userId,scenarioId:scenario.id,scenarioVersion:scenario.version,
      scenarioDigest:scenario.digest,requestId:input.requestId,
      idempotencyKey:input.organizationId+':'+input.campaignId+':'+userId,
      availableFrom:input.availableFrom,dueAt:input.dueAt});
  }
  return {kind:'detroid_corporate_assignment_plan_v1',campaignId:input.campaignId,
    organizationId:input.organizationId,teamId:input.teamId,
    scenario:{id:scenario.id,version:scenario.version,digest:scenario.digest},
    operations,alreadyAssigned,requiresManualReview,requested:recipients.size,
    requiresAtomicWrite:true,grantsAccess:false};
}
