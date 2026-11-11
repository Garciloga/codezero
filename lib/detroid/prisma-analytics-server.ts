import 'server-only';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {readWorkspacePages} from '../workspace-pages';
import {readTrainingPerson} from '../role-training-reader';
import {COMPETENCIES, type CompetencyEvidence, type JobProfile} from '../competency-matrix';
import {detroidEnabled, personalDetroidSession} from './server';
import {latestJobProfiles} from './competency-intelligence-reader';
import {individualAnalytics, organizationAnalytics, teamAnalytics, monthlyReportRows, toCsv,
  type CatalogItem, type MemberInput, type PlanRow, type SimulationAttempt, type NarrativeProgress, type SeasonProgress} from './prisma-analytics';
import {prismaSeasonSession} from '../prisma-evolution/narrative/server';
import {teamMemberProfile} from './team-member-profile';

/** Default OFF. No production change until explicitly enabled. */
export function prismaAnalyticsEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_ANALYTICS === '1';
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_COLUMNS = 'id,submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at,reevaluation_of,critical_errors,feedback,approval_submission_id';
type Session = NonNullable<Awaited<ReturnType<typeof workspaceUser>>>;
type ScopeMember = {userId: string; displayName: string; role: string; positionKey: string | null; teamIds: string[]};
type Scope = {role: string; level: 'team' | 'organization'; members: ScopeMember[]; teams: {id: string; name: string}[]};

async function session() {
  if (!prismaAnalyticsEnabled()) return null;
  return workspaceUser();
}
function validGoals(v: unknown): PlanRow['goals'] {
  if (!Array.isArray(v)) return [];
  return v.filter(g => g && typeof g === 'object' && Object.hasOwn(COMPETENCIES, g.key) && Number.isInteger(Number(g.target)) && Number.isInteger(Number(g.baseline)))
    .map(g => ({key: g.key, target: Number(g.target), baseline: Number(g.baseline), activity: typeof g.activity === 'string' ? g.activity : undefined}));
}
async function readCatalog(s: Session): Promise<CatalogItem[]> {
  const r = await readWorkspacePages<{content_key: string; title: string; kind: CatalogItem['kind']; competencies: string[]}>((a, b) =>
    s.supabase.from('learning_activity_catalog').select('content_key,title,kind,competencies').eq('active', true).order('content_key').range(a, b));
  if (r.error) throw Error('ANALYTICS_UNAVAILABLE');
  return (r.data ?? []).map(i => ({contentKey: i.content_key, title: i.title, kind: i.kind, competencies: i.competencies}));
}
async function readPlans(s: Session, org: string, userIds: string[]): Promise<PlanRow[]> {
  if (!userIds.length) return [];
  // RLS development_plan_read re-checks organization_access for every row.
  const r = await readWorkspacePages<{id: string; user_id: string; goals: unknown; due_at: string; state: string}>((a, b) =>
    s.supabase.from('learning_development_plans').select('id,user_id,goals,due_at,state').eq('organization_id', org).in('user_id', userIds).order('created_at').range(a, b));
  if (r.error) throw Error('ANALYTICS_UNAVAILABLE');
  return (r.data ?? []).map(p => ({id: p.id, userId: p.user_id, goals: validGoals(p.goals), dueAt: p.due_at, state: p.state}));
}
async function readScope(s: Session, org: string, level: Scope['level']): Promise<Scope | null> {
  if (!UUID.test(org)) return null;
  const {data, error} = await createAdminSupabase().rpc('prisma_analytics_scope', {p_actor: s.user.id, p_org: org, p_level: level});
  if (error) { if (error.code === '42501') return null; throw Error('ANALYTICS_UNAVAILABLE'); }
  const scope = data as Scope;
  if (!scope || !Array.isArray(scope.members) || !Array.isArray(scope.teams) || scope.level !== level) throw Error('ANALYTICS_UNAVAILABLE');
  return scope;
}
/** Evidence through the user's own session: RLS training_history_read is a second, independent gate. */
async function readMembers(s: Session, org: string, scope: Scope): Promise<MemberInput[]> {
  const ids = scope.members.map(m => m.userId);
  if (!ids.length) return [];
  const [evidence, profiles, plans] = await Promise.all([
    (async () => {
      const rows: CompetencyEvidence[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const r = await readWorkspacePages<CompetencyEvidence>((a, b) => s.supabase.from('learning_evidence_history').select(EVIDENCE_COLUMNS)
          .eq('organization_id', org).in('user_id', chunk).order('observed_at').order('id').range(a, b));
        if (r.error) throw Error('ANALYTICS_UNAVAILABLE');
        rows.push(...(r.data ?? []));
      }
      return rows;
    })(),
    readWorkspacePages<JobProfile>((a, b) => s.supabase.from('learning_job_profiles').select('position_key,version,weights,expected').order('version', {ascending: false}).order('position_key').range(a, b)),
    readPlans(s, org, ids),
  ]);
  if (profiles.error) throw Error('ANALYTICS_UNAVAILABLE');
  const latest = latestJobProfiles(profiles.data ?? []);
  const allowed = new Set(ids);
  const evidenceByUser = new Map<string, CompetencyEvidence[]>();
  for (const row of evidence) {
    const userId = row.user_id;
    if (!allowed.has(userId) || row.organization_id !== org) continue;
    const bucket = evidenceByUser.get(userId);
    if (bucket) bucket.push(row); else evidenceByUser.set(userId, [row]);
  }
  const plansByUser = new Map<string, PlanRow[]>();
  for (const row of plans) {
    const bucket = plansByUser.get(row.userId);
    if (bucket) bucket.push(row); else plansByUser.set(row.userId, [row]);
  }
  return scope.members.map(m => ({userId: m.userId, displayName: m.displayName, teamIds: m.teamIds,
    evidence: evidenceByUser.get(m.userId) ?? [],
    profile: m.positionKey ? latest.get(m.positionKey) ?? null : null,
    plans: plansByUser.get(m.userId) ?? []}));
}
async function readSimulation(): Promise<{narrative: NarrativeProgress | null; attempts: SimulationAttempt[]}> {
  if (!detroidEnabled()) return {narrative: null, attempts: []};
  try {
    const d = await personalDetroidSession(); if (!d) return {narrative: null, attempts: []};
    const campaign = await d.campaign();
    const page = await d.service.attempts(d.actor, null);
    const attempts = await Promise.all(page.attempts.filter(a => a.available).slice(0, 10).map(async a => {
      const [h, j] = await Promise.all([d.service.history(d.actor, a.id), d.service.journey(d.actor, a.id)]);
      return {id: a.id, scenarioId: a.scenarioId, title: a.company, finished: !!j.finished,
        events: h.events.map(e => ({sequence: e.sequence, node: e.node, choice: e.choice, before: e.before, after: e.after}))};
    }));
    return {narrative: {chapters: campaign.chapters.map(c => ({chapter: c.chapter, title: c.title, completed: c.completed, unlocked: c.unlocked}))}, attempts};
  } catch { return {narrative: null, attempts: []}; }
}
/** F4 bridge: the viewer's OWN season attempts; flag-gated and owner-scoped by the season store. */
async function readSeasons(): Promise<{attempts: SimulationAttempt[]; seasons: SeasonProgress[]}> {
  try {
    const s = await prismaSeasonSession(); if (!s) return {attempts: [], seasons: []};
    const r = await s.service.analytics(s.actorId, 5);
    return {attempts: r.attempts, seasons: [...r.seasons]};
  } catch { return {attempts: [], seasons: []}; }
}

export async function readIndividualAnalytics(org: string | null) {
  const s = await session(); if (!s) return null;
  if (org !== null && !UUID.test(org)) return {forbidden: true as const};
  const person = await readTrainingPerson(s, s.user.id, org);
  if (!person) return {forbidden: true as const};
  const [plans, catalog, sim, seasons] = await Promise.all([org ? readPlans(s, org, [s.user.id]) : Promise.resolve([]), readCatalog(s), readSimulation(), readSeasons()]);
  return {data: individualAnalytics({userId: s.user.id, organizationId: org, evidence: person.evidence, profile: person.profile,
    plans, catalog, narrative: sim.narrative, attempts: [...sim.attempts, ...seasons.attempts], seasons: seasons.seasons})};
}
export async function readTeamAnalytics(org: string) {
  const s = await session(); if (!s) return null;
  const scope = await readScope(s, org, 'team'); if (!scope) return {forbidden: true as const};
  const [members, catalog] = await Promise.all([readMembers(s, org, scope), readCatalog(s)]);
  return {data: teamAnalytics({organizationId: org, viewerId: s.user.id, members, catalog})};
}
export async function readOrganizationAnalytics(org: string, cohorts: [string, string] | null) {
  const s = await session(); if (!s) return null;
  const scope = await readScope(s, org, 'organization'); if (!scope) return {forbidden: true as const};
  const [members, catalog] = await Promise.all([readMembers(s, org, scope), readCatalog(s)]);
  if (cohorts && !cohorts.every(id => scope.teams.some(t => t.id === id) || id === 'unassigned')) return {forbidden: true as const};
  return {data: organizationAnalytics({organizationId: org, members, teams: scope.teams, catalog, cohorts})};
}
/** Audited, aggregate-only monthly CSV. */
export async function exportMonthlyReport(org: string, month: string) {
  const s = await session(); if (!s) return null;
  const scope = await readScope(s, org, 'organization'); if (!scope) return {forbidden: true as const};
  const {error} = await createAdminSupabase().rpc('prisma_analytics_record_export', {p_actor: s.user.id, p_org: org, p_month: month, p_format: 'csv'});
  if (error) { if (error.code === '42501') return {forbidden: true as const}; throw Error('ANALYTICS_UNAVAILABLE'); }
  const [members, catalog] = await Promise.all([readMembers(s, org, scope), readCatalog(s)]);
  const data = organizationAnalytics({organizationId: org, members, teams: scope.teams, catalog});
  return {csv: toCsv(monthlyReportRows(data, month))};
}
/** Organizations where the user may open each level (UI hint; every read re-authorizes). */
export async function analyticsOrganizations() {
  const s = await session(); if (!s) return null;
  const m = await s.supabase.from('organization_memberships').select('organization_id,role').eq('user_id', s.user.id).eq('active', true).limit(200);
  if (m.error) throw Error('ANALYTICS_UNAVAILABLE');
  const ids = (m.data ?? []).map(r => r.organization_id as string);
  const o = ids.length ? await s.supabase.from('organizations').select('id,name').in('id', ids).eq('active', true) : {data: [], error: null};
  if (o.error) throw Error('ANALYTICS_UNAVAILABLE');
  const role = new Map((m.data ?? []).map(r => [r.organization_id as string, r.role as string]));
  return ((o.data ?? []) as {id: string; name: string}[]).map(x => ({...x, role: role.get(x.id) ?? 'learner',
    team: ['owner', 'admin', 'manager', 'supervisor'].includes(role.get(x.id) ?? ''), admin: ['owner', 'admin'].includes(role.get(x.id) ?? '')}));
}

/** Manager-facing individual evidence, revalidated against current hierarchy.
 * No access to the employee's owner-only attempt store, even for admins.
 * Real shared Prisma attempts are handled separately by consent-gated services.
 */
export async function readAuthorizedTeamMember(org:string,memberId:string){
 const s=await session();
 if(!s)return null;
 if(!UUID.test(org)||!UUID.test(memberId)||s.user.id===memberId)return {forbidden:true as const};
 const scope=await readScope(s,org,'team');
 if(!scope||!['owner','admin','manager','supervisor'].includes(scope.role))return {forbidden:true as const};
 const member=scope.members.find(m=>m.userId===memberId);
 if(!member)return {forbidden:true as const};
 const subset:Scope={...scope,members:[member]};
 const [rows,catalog]=await Promise.all([readMembers(s,org,subset),readCatalog(s)]);
 if(rows.length!==1||rows[0].userId!==memberId)throw Error('ANALYTICS_UNAVAILABLE');
 const data=teamMemberProfile({organizationId:org,viewerId:s.user.id,member:rows[0],catalog});
 // Prevent a management change during the read from releasing stale data.
 const fresh=await session();
 if(!fresh||fresh.user.id!==s.user.id)return {forbidden:true as const};
 const latest=await readScope(fresh,org,'team');
 if(!latest||!['owner','admin','manager','supervisor'].includes(latest.role)||
    !latest.members.some(m=>m.userId===memberId))return {forbidden:true as const};
 return {data,role:member.role,positionKey:member.positionKey,teamIds:member.teamIds};
}
