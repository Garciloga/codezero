import {COMPETENCIES} from '../competency-matrix.ts';
import {utcAfter,utcBefore} from './utc-precision.ts';
import type {
  AuthorizedLearningCatalog, LearningRecommendation, LearningRecommendationScope,
} from './learning-recommendations.ts';

/** Pure adapter for academic history already read under live user/tenant access.
 * No enrollment, academic writes, score, new competency matrix or new plan. */
export type AdaptiveActivityEvent = {
  subjectUserId: string;
  organizationId: string | null;
  activityId: string;
  publishedVersion: number;
  revision: number;
  changedAt: string;
  state: 'started' | 'submitted' | 'under_review' | 'needs_revision' |
    'completed' | 'reviewed' | 'withdrawn';
  /** Revalidated by the authorized academic writer; never inferred from status. */
  canRevise: boolean;
};
export type AuthorizedAcademicHistory = {
  subjectUserId: string;
  organizationId: string | null;
  revision: string;
  checkedAt: string;
  complete: true;
  events: readonly AdaptiveActivityEvent[];
};
export type AdaptiveAcademyInput = {
  scope: LearningRecommendationScope;
  catalog: AuthorizedLearningCatalog;
  recommendations: readonly LearningRecommendation[];
  history: AuthorizedAcademicHistory;
  now?: Date;
  maxNext?: number;
};
export type AdaptiveNextStep = {
  activityId: string;
  publishedVersion: number;
  kind: LearningRecommendation['activityKind'];
  source: LearningRecommendation['activitySource'];
  title: string;
  /** Canonical keys only; no inferred mastery. */
  competencies: LearningRecommendation['competencies'];
  action: 'start' | 'resume' | 'revise';
  reasonCodes: LearningRecommendation['reasonCodes'];
  explanation: LearningRecommendation['explanation'];
  evidenceRefs: string[];
  /** Original source references; do not include private written answers. */
  provenance: LearningRecommendation['provenance'] & {
    historyRevision: string;
    historyCheckedAt: string;
    lastActivityRevision: number | null;
  };
  requiresUserAction: true;
  assignsActivity: false;
  enrollsUser: false;
  awardsCompetency: false;
  approvesReview: false;
};
export type AdaptiveAcademyPlan = {
  contractVersion: 1;
  scope: {subjectUserId: string; organizationId: string | null};
  generatedAt: string;
  nextSteps: AdaptiveNextStep[];
  withheldForHumanReview: number;
  withheldForCompletion: number;
  noAuthorizedActivities: boolean;
  noActionableActivities: boolean;
  /** Counts are about candidate activities, never measures of personal skill. */
  evaluationType: 'learning_navigation_only';
  changesLearningRecords: false;
};
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const iso = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value) &&
  !value.startsWith('0000') && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0,19) === value.slice(0,19);
const current = (value: unknown, now: Date) => iso(value) &&
  !utcAfter(value,now.toISOString()) &&
  !utcBefore(value,new Date(now.getTime()-120000).toISOString());
const sameSubject = (scope: LearningRecommendationScope, user: string, org: string | null) =>
  user === scope.subjectUserId && org === scope.organizationId;
const STATES = new Set<AdaptiveActivityEvent['state']>([
  'started','submitted','under_review','needs_revision','completed','reviewed','withdrawn',
]);

/** Requires a trusted, fresh D-recommendation list AND a complete academic
 * history for that exact subject/context. Always re-authorize in the caller.
 * A revoked item disappears, a pending human review never becomes a score. */
export function selectAdaptiveAcademyNext(input: AdaptiveAcademyInput): AdaptiveAcademyPlan {
  const {scope,catalog,recommendations,history} = input;
  const now = input.now ?? new Date();
  const maxNext = input.maxNext ?? 3;
  if (scope?.canRecommend !== true || !scope.subjectUserId?.trim() ||
    (scope.organizationId !== null && !scope.organizationId?.trim())) throw Error('FORBIDDEN');
  if (!Number.isFinite(now.getTime()) || !Number.isInteger(maxNext) || maxNext < 1 || maxNext > 5)
    throw Error('INVALID_ADAPTIVE_REQUEST');
  if (!catalog || catalog.complete !== true ||
    !sameSubject(scope,catalog.subjectUserId,catalog.organizationId) ||
    !ID.test(catalog.revision || '') || !current(catalog.checkedAt,now) ||
    !Array.isArray(catalog.items) || !Array.isArray(catalog.completedItemIds))
    throw Error('CATALOG_UNAVAILABLE');
  if (!history || history.complete !== true ||
    !sameSubject(scope,history.subjectUserId,history.organizationId) ||
    !ID.test(history.revision || '') || !current(history.checkedAt,now) ||
    !Array.isArray(history.events)) throw Error('HISTORY_UNAVAILABLE');
  if (catalog.checkedAt !== history.checkedAt) throw Error('INCONSISTENT_ACADEMIC_READ');
  if (!Array.isArray(recommendations) || recommendations.length > 50 ||
    history.events.length > 50000 || catalog.items.length > 5000 ||
    catalog.completedItemIds.length > 50000) throw Error('INVALID_ADAPTIVE_SNAPSHOT');

  if (catalog.items.some(item=>!item||typeof item.id!=='string'||!ID.test(item.id)||
      !Number.isSafeInteger(item.version)||item.version<1||
      !Array.isArray(item.competencies)||item.competencies.length===0||
      new Set(item.competencies).size!==item.competencies.length||
      item.competencies.some((key: string)=>!Object.hasOwn(COMPETENCIES,key))||
      !Array.isArray(item.prerequisiteIds)||
      new Set(item.prerequisiteIds).size!==item.prerequisiteIds.length||
      item.prerequisiteIds.some((id: string)=>typeof id!=='string'||!ID.test(id)||id===item.id)||
      !['published_course','role_training','detroid_scenario'].includes(item.source)||
      !['course','practice','scenario'].includes(item.kind)||
      (item.source==='published_course'&&item.kind!=='course')||
      (item.source==='role_training'&&item.kind!=='practice')||
      (item.source==='detroid_scenario'&&item.kind!=='scenario')||
      !['published','draft','archived'].includes(item.publication)||
      typeof item.featureEnabled!=='boolean'||
      typeof item.title!=='string'||!item.title.trim()||item.title.length>200||
      (item.availableFrom!==null&&!iso(item.availableFrom))||
      (item.availableUntil!==null&&!iso(item.availableUntil))||
      !item.access||typeof item.access!=='object'||
      typeof item.access.canView!=='boolean'||
      typeof item.access.canStart!=='boolean'||
      typeof item.access.entitlementActive!=='boolean'||
      !['eligible','not_required','denied'].includes(item.access.enrollment)||
      item.access.subjectUserId!==scope.subjectUserId||
      item.access.organizationId!==scope.organizationId))
    throw Error('INVALID_CATALOG_SNAPSHOT');
  const catalogById = new Map(catalog.items.map(item=>[item.id,item]));
  if (catalogById.size !== catalog.items.length) throw Error('INVALID_CATALOG_SNAPSHOT');
  if (catalog.completedItemIds.some((id: string)=>typeof id!=='string'||!ID.test(id))||
      new Set(catalog.completedItemIds).size!==catalog.completedItemIds.length)
    throw Error('INVALID_COMPLETION_SNAPSHOT');
  const completed = new Set(catalog.completedItemIds);
  // Validate *all* academic revisions, including superseded revisions.
  // Checking conflicts only against the latest could silently discard a
  // forged earlier correction if a newer event happened to be read first.
  const revisions = new Map<string,Map<number,AdaptiveActivityEvent>>();
  for (const event of history.events) {
    if (!event || !sameSubject(scope,event.subjectUserId,event.organizationId)) throw Error('FORBIDDEN');
    if (!ID.test(event.activityId) || !Number.isSafeInteger(event.publishedVersion) ||
      event.publishedVersion < 1 || !Number.isSafeInteger(event.revision) ||
      event.revision < 1 || !iso(event.changedAt) ||
      (utcAfter(event.changedAt,now.toISOString()) ||
       utcAfter(event.changedAt,history.checkedAt)) ||
      !STATES.has(event.state) || typeof event.canRevise !== 'boolean') throw Error('INVALID_ACADEMIC_HISTORY');
    const perActivity = revisions.get(event.activityId) ?? new Map<number,AdaptiveActivityEvent>();
    const prior = perActivity.get(event.revision);
    if (prior && JSON.stringify(prior) !== JSON.stringify(event))
      throw Error('CONFLICTING_ACADEMIC_REVISION');
    perActivity.set(event.revision,event);
    revisions.set(event.activityId,perActivity);
  }
  const latest = new Map<string,AdaptiveActivityEvent>();
  for (const [activityId,perActivity] of revisions) {
    const ordered = [...perActivity.values()].sort((a,b)=>a.revision-b.revision);
    for (let i=1;i<ordered.length;i++) {
      if (utcBefore(ordered[i].changedAt,ordered[i-1].changedAt))
        throw Error('INCONSISTENT_ACADEMIC_CHRONOLOGY');
    }
    latest.set(activityId,ordered[ordered.length-1]);
  }

  const seen = new Set<string>();
  const candidates: {step:AdaptiveNextStep;ordinal:number;priority:number}[] = [];
  let withheldForHumanReview = 0, withheldForCompletion = 0, authorizedRecommendations = 0;
  for (const [ordinal,rec] of recommendations.entries()) {
    if (!rec || !ID.test(rec.activityId) || seen.has(rec.activityId)) throw Error('INVALID_RECOMMENDATIONS');
    seen.add(rec.activityId);
    if (!rec.provenance || !Array.isArray(rec.competencies) ||
      rec.competencies.length===0 || new Set(rec.competencies).size!==rec.competencies.length||
      rec.competencies.some((key: string)=>!Object.hasOwn(COMPETENCIES,key)))
      throw Error('STALE_RECOMMENDATIONS');
    if (typeof rec.activityId!=='string'||typeof rec.title!=='string'||
      !Array.isArray(rec.reasonCodes)||rec.reasonCodes.length===0||
      new Set(rec.reasonCodes).size!==rec.reasonCodes.length||
      rec.reasonCodes.some((reason: string)=>![
        'selected_goal','reviewed_gap','more_evidence_needed',
        'awaiting_human_review','explore_without_evidence','goal_reinforcement',
      ].includes(reason))||
      !Array.isArray(rec.evidenceRefs)||
      new Set(rec.evidenceRefs).size!==rec.evidenceRefs.length||
      rec.evidenceRefs.some((ref: unknown)=>typeof ref!=='string'||!ref.trim())||
      !rec.explanation||typeof rec.explanation!=='object'||
      !['sufficient','incomplete','pending_review','no_evidence'].includes(rec.explanation.evidenceStatus)||
      (rec.explanation.objectiveTarget!==null&&
        (!Number.isInteger(rec.explanation.objectiveTarget)||
         rec.explanation.objectiveTarget<1||rec.explanation.objectiveTarget>4))||
      (rec.explanation.documentedGap!==null&&typeof rec.explanation.documentedGap!=='boolean')||
      (rec.explanation.evidenceStatus!=='sufficient'&&rec.explanation.documentedGap!==null)||
      (rec.explanation.documentedGap===true&&
        rec.explanation.evidenceStatus!=='sufficient'))
      throw Error('STALE_RECOMMENDATIONS');
    if (rec.provenance.catalogRevision !== catalog.revision ||
      rec.provenance.catalogCheckedAt !== catalog.checkedAt ||
      rec.provenance.coverageReadAt !== catalog.checkedAt ||
      !current(rec.provenance.coverageReadAt,now) ||
      rec.requiresUserAction !== true || rec.assignsActivity !== false ||
      rec.enrollsUser !== false || rec.awardsCompetency !== false ||
      !Array.isArray(rec.reasonCodes) || !Array.isArray(rec.evidenceRefs) ||
      !Array.isArray(rec.competencies)) throw Error('STALE_RECOMMENDATIONS');
    const item = catalogById.get(rec.activityId);
    // A removed catalog item must never be a stale deeplink or startable step.
    if (!item || item.version !== rec.publishedVersion || item.title !== rec.title ||
      item.kind !== rec.activityKind || item.source !== rec.activitySource ||
      rec.competencies.some((key: string)=>!item.competencies.includes(key)))
      throw Error('STALE_RECOMMENDATIONS');
    const eligible = item.publication === 'published' && item.featureEnabled &&
      item.access.subjectUserId === scope.subjectUserId &&
      item.access.organizationId === scope.organizationId &&
      item.access.canView && item.access.canStart && item.access.entitlementActive &&
      (item.kind === 'course' ? item.access.enrollment === 'eligible' :
        item.access.enrollment === 'not_required') &&
      (item.availableFrom === null || iso(item.availableFrom) && !utcAfter(item.availableFrom,now.toISOString())) &&
      (item.availableUntil === null || iso(item.availableUntil) && utcAfter(item.availableUntil,now.toISOString())) &&
      item.prerequisiteIds.every((id: string)=>catalogById.has(id) && completed.has(id));
    if (!eligible) continue; // Fail shut on newly withdrawn permission or publication.
    authorizedRecommendations++;
    if (completed.has(item.id)) {withheldForCompletion++; continue;}
    const event = latest.get(item.id);
    // Do not silently recycle an archived/version-replaced academic record.
    if (event && event.publishedVersion !== item.version) throw Error('INCOMPATIBLE_ACTIVITY_VERSION');
    if (event?.state === 'submitted' || event?.state === 'under_review') {
      withheldForHumanReview++; continue;
    }
    if (event?.state === 'completed' || event?.state === 'reviewed') {
      withheldForCompletion++; continue;
    }
    if (event?.state === 'needs_revision' && !event.canRevise) {
      withheldForHumanReview++; continue;
    }
    const action:AdaptiveNextStep['action'] = event?.state === 'needs_revision' ? 'revise'
      : event?.state === 'started' ? 'resume' : 'start';
    candidates.push({
      priority:action==='revise'?0:action==='resume'?1:2,
      ordinal,
      step:{
        activityId:item.id,publishedVersion:item.version,kind:item.kind,source:item.source,
        title:item.title,competencies:[...rec.competencies],action,reasonCodes:[...rec.reasonCodes],explanation:rec.explanation,
        evidenceRefs:[...rec.evidenceRefs],
        provenance:{...rec.provenance,historyRevision:history.revision,
          historyCheckedAt:history.checkedAt,lastActivityRevision:event?.revision ?? null},
        requiresUserAction:true,assignsActivity:false,enrollsUser:false,
        awardsCompetency:false,approvesReview:false,
      },
    });
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.ordinal-b.ordinal);
  return {
    contractVersion:1,scope:{subjectUserId:scope.subjectUserId,organizationId:scope.organizationId},
    generatedAt:now.toISOString(),nextSteps:candidates.slice(0,maxNext).map(c=>c.step),
    withheldForHumanReview,withheldForCompletion,
    noAuthorizedActivities:authorizedRecommendations===0,
    noActionableActivities:candidates.length===0,
    evaluationType:'learning_navigation_only',changesLearningRecords:false,
  };
}
