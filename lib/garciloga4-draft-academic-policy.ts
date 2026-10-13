/**
 * Q09–Q14 — Draft academic release rules only.
 * These structures are neither a published syllabus nor an automatic grader.
 * Any caller providing results/evidence MUST already have verified Auth, scope
 * and signature in trusted server code. Human review records are authoritative.
 */
export const FOCUS_SPECIALIZATIONS=["customer_success","onboarding","customer_support"] as const;
export type Specialization=typeof FOCUS_SPECIALIZATIONS[number];
export type AcademicPosition=Specialization|"account_manager"|"tech_support_l3"
 |"key_account_manager"|"product_specialist"|"project_manager"|"manager_team_lead";
export type RubricDimension="evidence"|"reasoning"|"risk"|"communication"|"execution";
export const RUBRIC_WEIGHTS:Readonly<Record<RubricDimension,number>>={
 evidence:25,reasoning:25,risk:20,communication:15,execution:15
};
export const POSITION_ADDITIONS:Readonly<Record<AcademicPosition,string>>={
 customer_success:"customer_outcome_forecast",
 onboarding:"implementation_acceptance_and_handoff",
 customer_support:"knowledge_base_and_contact_reduction",
 account_manager:"commercial_concessions_and_margin",
 tech_support_l3:"technical_diagnosis_and_escalation",
 key_account_manager:"executive_expansion_case",
 product_specialist:"requirements_and_acceptance_criteria",
 project_manager:"project_recovery_and_budget",
 manager_team_lead:"team_capacity_and_sustainable_staffing"
};
export type VerifiedObjectiveResult={
 activityId:string;learnerId:string;correct:boolean;
 serverVerified:true;attemptId:string;
};
export type HumanReview={
 reviewerId:string;learnerId:string;submissionId:string;rubricVersion:string;
 dimensionScores:Record<RubricDimension,number>;positionAddition:string;
 criticalFailure:boolean;approved:boolean;independent:true;
};
export type AcademicOutcome={
 state:"not_completed"|"awaiting_human_review"|"needs_revision"|"activity_completed";
 privateProgressLabel:string;certificateIssued:false;
 publishableCredential:false;objectivePassed:number;objectiveTotal:number;
};
export function finalizeDraftAcademicActivity(params:{
 position:AcademicPosition;learnerId:string;submissionId:string;
 expectedObjectives:readonly string[];objectives:readonly VerifiedObjectiveResult[];
 hasWrittenReasoning:boolean;hasCriticalDecision:boolean;
 review:HumanReview|null;
}):AcademicOutcome {
 const p=params;
 if(!Object.hasOwn(POSITION_ADDITIONS,p.position)||!p.learnerId||!p.submissionId
    ||new Set(p.expectedObjectives).size!==p.expectedObjectives.length
    ||p.expectedObjectives.some(x=>typeof x!=="string"||!x))
  throw Error("INVALID_ACADEMIC_SCOPE");
 const expected=new Set(p.expectedObjectives),seen=new Set<string>();
 let passed=0;
 for(const row of p.objectives){
  if(!row.serverVerified||!row.learnerId||row.learnerId!==p.learnerId
    ||!row.attemptId||!expected.has(row.activityId)||seen.has(row.activityId))
    throw Error("UNVERIFIED_OR_FOREIGN_OBJECTIVE");
  seen.add(row.activityId);
  if(row.correct)passed++;
 }
 const base={certificateIssued:false as const,publishableCredential:false as const,
    objectivePassed:passed,objectiveTotal:expected.size};
 const result=(state:AcademicOutcome["state"],label:string):AcademicOutcome=>
    ({...base,state,privateProgressLabel:label});
 if(seen.size!==expected.size||passed!==expected.size)
  return result("not_completed","En progreso");
 if(p.hasWrittenReasoning||p.hasCriticalDecision){
  if(!p.review)return result("awaiting_human_review","Revisión académica pendiente");
  if(p.review.learnerId!==p.learnerId||p.review.submissionId!==p.submissionId
    ||!p.review.independent||!p.review.reviewerId||!p.review.rubricVersion
    ||p.review.positionAddition!==POSITION_ADDITIONS[p.position])
    throw Error("UNTRUSTED_HUMAN_REVIEW");
  const scores=p.review.dimensionScores;
  if(Object.keys(RUBRIC_WEIGHTS).some(key=>!Number.isInteger(scores[key as RubricDimension])
    ||scores[key as RubricDimension]<0||scores[key as RubricDimension]>4))
    throw Error("INVALID_HUMAN_RUBRIC");
  const points=(Object.keys(RUBRIC_WEIGHTS) as RubricDimension[]).reduce(
    (sum,key)=>sum+scores[key]/4*RUBRIC_WEIGHTS[key],0);
  if(p.review.criticalFailure||!p.review.approved||points<80)
    return result("needs_revision","Requiere revisión y práctica adicional");
 }
 return result("activity_completed","Actividad completada · sin certificado");
}
export type Locale="es"|"en"|"pt"|"fr";
export function draftAcademicLocaleGate(locale:Locale,reviewed:readonly Locale[]){
 if(!["es","en","pt","fr"].includes(locale))throw Error("INVALID_LOCALE");
 const priority:readonly Locale[]=["es","en"];
 return {locale,priority:priority.includes(locale),
  publishableForThisCourse:reviewed.includes(locale),
  betaOrHidden:!reviewed.includes(locale)};
}
export type DiagnosticMode="quick"|"comprehensive";
export function draftDiagnosticPlan(mode:DiagnosticMode){
 if(!["quick","comprehensive"].includes(mode))throw Error("INVALID_DIAGNOSTIC_MODE");
 return mode==="quick"
  ?{mode,estimatedMinutes:10,caseCount:4,feedback:"learning_routes_only" as const,
    employmentInference:false as const,publicBadge:false as const}
  :{mode,estimatedMinutes:25,caseCount:10,feedback:"learning_routes_only" as const,
    employmentInference:false as const,publicBadge:false as const};
}
