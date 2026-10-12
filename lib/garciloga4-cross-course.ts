/**
 * Garciloga 4.0 — cross-course consequence projections (DRAFT, no public API).
 * A course does not reset the company: its decisions shape case packets in other
 * disciplines. Projections are generated from trusted, append-only event history.
 *
 * IMPORTANT: role information masks are educational only. Production permission
 * checking must happen separately with authenticated org membership + RLS.
 */
import {
  FARO_ENTERPRISE_STAGES, applyFaroEvent, initialFaroState, type BusinessMetrics,
  type SimulationState, type Department,
} from "./garciloga4-simulation.ts";

export type CourseId =
  | "onboarding" | "customer_support" | "workforce_management"
  | "incident_management" | "key_account_management" | "grc";

export type TrainingRole =
  | "onboarding" | "support" | "workforce" | "engineering"
  | "customer_success" | "compliance" | "legal" | "communications"
  | "incident_commander" | "executive";

export type CrossCourseImpact = {
  impactId: string;
  triggerId: string;
  sourceStage: string;
  sourceCourse: CourseId;
  targetCourses: readonly CourseId[];
  severity: 1 | 2 | 3;
  kind: "documentation_debt" | "operational_demand" | "contractual_risk"
      | "coordination_debt" | "audit_gap" | "recovery_evidence";
  factCode: string;
  allowedRoles: readonly TrainingRole[];
  originEventId: string;
};

export type CoursePacket = {
  course: CourseId;
  companyId: string;
  nextStageId: string | null;
  briefingFactCodes: string[];
  impacts: CrossCourseImpact[];
  visibleMetrics: Partial<BusinessMetrics>;
  projectedContacts: number|null;
  replayFingerprint: string;
};
const allOps:readonly TrainingRole[]=["support","workforce","engineering","incident_commander"];
const management:readonly TrainingRole[]=["customer_success","legal","communications","executive","incident_commander"];
const compliance:readonly TrainingRole[]=["compliance","legal","executive","incident_commander"];
type ImpactRule=Omit<CrossCourseImpact,"originEventId"|"impactId">;
const rules:Record<string, readonly ImpactRule[]> = {
  "ONB-RUSH":[
    {triggerId:"ONB-RUSH",sourceStage:"ONB-01",sourceCourse:"onboarding",
      targetCourses:["customer_support","workforce_management","incident_management"],
      severity:3,kind:"documentation_debt",factCode:"MISSING_IMPLEMENTATION_OWNERS",allowedRoles:allOps},
    {triggerId:"ONB-RUSH",sourceStage:"ONB-01",sourceCourse:"onboarding",
      targetCourses:["key_account_management","grc"],severity:2,kind:"contractual_risk",
      factCode:"UNSIGNED_IMPLEMENTATION_ACCEPTANCE",allowedRoles:management},
  ],
  "ONB-APPROVE":[
    {triggerId:"ONB-APPROVE",sourceStage:"ONB-01",sourceCourse:"onboarding",
      targetCourses:["customer_support","grc","key_account_management"],
      severity:1,kind:"recovery_evidence",factCode:"SIGNED_ONBOARDING_EVIDENCE",
      allowedRoles:["support","compliance","customer_success","executive"]},
  ],
  "SUP-CLOSE":[
    {triggerId:"SUP-CLOSE",sourceStage:"SUP-01",sourceCourse:"customer_support",
      targetCourses:["workforce_management","incident_management","grc"],
      severity:3,kind:"operational_demand",factCode:"REOPENED_TICKET_CLUSTER",allowedRoles:allOps},
  ],
  "SUP-SHIFT":[
    {triggerId:"SUP-SHIFT",sourceStage:"SUP-01",sourceCourse:"customer_support",
      targetCourses:["incident_management","workforce_management"],
      severity:3,kind:"coordination_debt",factCode:"MISSING_HANDOVER_OWNER",allowedRoles:allOps},
  ],
  "SUP-TRACE":[
    {triggerId:"SUP-TRACE",sourceStage:"SUP-01",sourceCourse:"customer_support",
      targetCourses:["incident_management","grc","key_account_management"],
      severity:1,kind:"recovery_evidence",factCode:"REPRODUCIBLE_INCIDENT_EVIDENCE",
      allowedRoles:["engineering","incident_commander","compliance","customer_success"]},
  ],
  "WFM-OVERWORK":[
    {triggerId:"WFM-OVERWORK",sourceStage:"WFM-01",sourceCourse:"workforce_management",
      targetCourses:["incident_management","grc"],severity:2,kind:"coordination_debt",
      factCode:"UNSUSTAINABLE_SHIFT_CAPACITY",allowedRoles:["workforce","incident_commander","compliance","executive"]},
  ],
  "WAR-GUESS":[
    {triggerId:"WAR-GUESS",sourceStage:"WAR-01",sourceCourse:"incident_management",
      targetCourses:["key_account_management","grc"],severity:3,kind:"contractual_risk",
      factCode:"UNVERIFIED_PUBLIC_RECOVERY_ETA",allowedRoles:management},
  ],
  "WAR-SILENT":[
    {triggerId:"WAR-SILENT",sourceStage:"WAR-01",sourceCourse:"incident_management",
      targetCourses:["key_account_management","grc"],severity:3,kind:"contractual_risk",
      factCode:"MISSING_CUSTOMER_STATUS_UPDATE",allowedRoles:management},
  ],
  "WAR-COORD":[
    {triggerId:"WAR-COORD",sourceStage:"WAR-01",sourceCourse:"incident_management",
      targetCourses:["key_account_management","grc"],severity:1,kind:"recovery_evidence",
      factCode:"AUDITABLE_INCIDENT_BRIDGE",allowedRoles:[...management,...compliance]},
  ],
  "KAM-DISCOUNT":[
    {triggerId:"KAM-DISCOUNT",sourceStage:"KAM-01",sourceCourse:"key_account_management",
      targetCourses:["grc"],severity:3,kind:"audit_gap",
      factCode:"UNAPPROVED_COMMERCIAL_CONCESSION",allowedRoles:compliance},
  ],
};
const courseStage:Record<CourseId,Department>={
  onboarding:"onboarding",customer_support:"support",workforce_management:"workforce",
  incident_management:"engineering",key_account_management:"customer_success",grc:"compliance",
};
const courseViewers:Record<CourseId,readonly TrainingRole[]>={
  onboarding:["onboarding","customer_success","executive"],
  customer_support:["support","engineering","incident_commander"],
  workforce_management:["workforce","support","incident_commander","executive"],
  incident_management:["engineering","incident_commander","support","legal","communications"],
  key_account_management:["customer_success","legal","executive","incident_commander"],
  grc:["compliance","legal","executive","incident_commander"],
};
const visibleMetrics:Record<TrainingRole,readonly (keyof BusinessMetrics)[]>={
  onboarding:["documentationQuality","ticketBacklog","customerTrust"],
  support:["ticketBacklog","slaExposure","documentationQuality"],
  workforce:["ticketBacklog","slaExposure","operationalCost"],
  engineering:["ticketBacklog","slaExposure","unresolvedRisk"],
  customer_success:["customerTrust","renewalConfidence","slaExposure"],
  compliance:["unresolvedRisk","documentationQuality","slaExposure"],
  legal:["unresolvedRisk","slaExposure"],
  communications:["customerTrust","slaExposure"],
  incident_commander:["ticketBacklog","slaExposure","unresolvedRisk","customerTrust"],
  executive:["ticketBacklog","documentationQuality","customerTrust","slaExposure","renewalConfidence","unresolvedRisk","operationalCost"],
};
const immutableSort=(a:CrossCourseImpact,b:CrossCourseImpact)=>a.impactId.localeCompare(b.impactId);
function validateTrustedProjection(state:SimulationState){
  if(state.version!==1 || state.events.length>FARO_ENTERPRISE_STAGES.length)throw Error("INVALID_FARO_STATE");
  const ids=new Set<string>();
  for(let i=0;i<state.events.length;i++){
    const ev=state.events[i],expected=FARO_ENTERPRISE_STAGES[i];
    if(ids.has(ev.id)||ev.stageId!==expected.id||ev.actorRole!==expected.role
      ||!expected.options.some(x=>x.id===ev.optionId))
      throw Error("UNTRUSTED_FARO_HISTORY");
    ids.add(ev.id);
  }
  // Rebuild from events, not the claimed browser-visible cumulative score.
  // A malicious caller cannot fabricate a better business outcome by mutating metrics.
  let replay=initialFaroState(state.companyId);
  for(const ev of state.events)replay=applyFaroEvent(replay,ev);
  for(const key of Object.keys(replay.metrics) as Array<keyof BusinessMetrics>){
    if(replay.metrics[key]!==state.metrics[key])throw Error("TAMPERED_COMPANY_METRICS");
  }
}
/** Stable event-derived impacts; synthetic markers never contain customer data. */
export function crossCourseImpacts(state:SimulationState):CrossCourseImpact[]{
  validateTrustedProjection(state);
  return state.events.flatMap(event=>{
    const source=rules[event.optionId]??[];
    return source.map((item,i)=>({
      ...item, impactId:`${event.id}:${item.triggerId}:${i}`,
      originEventId:event.id,
    }));
  }).sort(immutableSort);
}
/** The same historic decision is visible to one role and hidden from another. */
export function permittedCourseImpacts(
  state:SimulationState, course:CourseId, viewerRole:TrainingRole
):CrossCourseImpact[]{
  if(!Object.hasOwn(courseViewers,course))throw Error("UNKNOWN_COURSE");
  if(!courseViewers[course].includes(viewerRole))return [];
  return crossCourseImpacts(state).filter(x=>x.targetCourses.includes(course)
    &&x.allowedRoles.includes(viewerRole));
}
/**
 * A deterministic scenario packet for the *next* course. Actual RLS / org
 * membership MUST be checked before invoking this projector with stored data.
 */
export function coursePacket(state:SimulationState,course:CourseId,viewerRole:TrainingRole):CoursePacket {
  if(!Object.hasOwn(courseStage,course))throw Error("UNKNOWN_COURSE");
  // Even synthetic metrics are sensitive in asymmetric war-room roleplay.
  if(!courseViewers[course].includes(viewerRole))throw Error("COURSE_ROLE_DENIED");
  const impacts=permittedCourseImpacts(state,course,viewerRole);
  const stage=FARO_ENTERPRISE_STAGES.find(s=>s.department===courseStage[course]);
  const completed=state.events.some(x=>x.stageId===stage?.id);
  // Operational demand depends on historic source decisions, even if that
  // history is not visible to the learner; no private reason is leaked.
  const events=state.events;
  const onboardingDebt=events.some(e=>e.optionId==="ONB-RUSH")?120:0;
  const reopens=events.some(e=>e.optionId==="SUP-CLOSE")?85:0;
  const lostHandover=events.some(e=>e.optionId==="SUP-SHIFT")?45:0;
  const verifiedResponse=events.some(e=>e.optionId==="SUP-TRACE")?-35:0;
  const projectedContacts=Math.max(0,240+onboardingDebt+reopens+lostHandover+verifiedResponse);
  return {
    course,companyId:state.companyId,nextStageId:completed?null:stage?.id??null,
    briefingFactCodes:[...new Set(impacts.map(i=>i.factCode))].sort(),
    impacts,
    visibleMetrics:Object.fromEntries(visibleMetrics[viewerRole].map(key=>[key,state.metrics[key]])),
    projectedContacts:["customer_support","workforce_management","incident_management"].includes(course)?projectedContacts:null,
    // Fingerprint includes only facts visible to this role, never raw choices of
    // hidden departments or the full event log.
    replayFingerprint:state.companyId+":v1:"+impacts.map(x=>x.impactId).join("|"),
  };
}
/** Converts trusted cross-course history into additional contextual workload. */
export function workloadFromHistory(state:SimulationState){
  validateTrustedProjection(state);
  const contacts=coursePacket(state,"workforce_management","workforce").projectedContacts;
  if(contacts===null)throw Error("WFM_VISIBILITY_UNAVAILABLE");
  return contacts;
}
/** Use for QA to prove no accidental duplicate trigger or invalid course key. */
export function validateCrossCourseRules(){
  const stages=new Map(FARO_ENTERPRISE_STAGES.map(x=>[x.id,x]));
  for(const [option, entries] of Object.entries(rules)){
    if(!FARO_ENTERPRISE_STAGES.some(stage=>stage.options.some(o=>o.id===option)))throw Error("MISSING_OPTION:"+option);
    for(const r of entries){
      if(r.triggerId!==option || !stages.has(r.sourceStage)
        || !r.targetCourses.length || !r.allowedRoles.length)throw Error("INVALID_IMPACT_RULE");
      for(const target of r.targetCourses)if(!Object.hasOwn(courseStage,target))throw Error("UNKNOWN_TARGET_COURSE");
    }
  }
  return true;
}
