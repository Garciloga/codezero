/**
 * Garciloga 4.0: educational feedback and spaced reinforcement.
 * This is neither psychometric assessment nor automatic employment grading.
 * Learner records must first be read under real Auth/RLS and reviewed by
 * authorized humans; these pure functions cannot certify a qualification.
 */
export type ReviewedEvidence = {
 evidenceId:string; learnerId:string; competency:string;
 scenarioVersion:string; observedAt:string;
 source:"practice"|"exam"|"project"|"mentor_review";
 review:"human"|"self"|"automated";
 rubricScore:number; independent:boolean; criticalError:boolean;
};
export type EvidenceReflection = {
 competency:string;sampleSize:number;
 result:"insufficient_reviewed_evidence"|"improving"|"declining"|"stable"|"needs_human_review";
 firstScore:number|null;latestScore:number|null;delta:number|null;
 diagnosticOnly:true;
};
const isTimestamp=(x:string)=>Number.isFinite(Date.parse(x));
const validEvidence=(e:ReviewedEvidence)=>{
 if(!e.evidenceId||e.evidenceId.length>100||!e.learnerId||!e.competency
    ||!e.scenarioVersion||!isTimestamp(e.observedAt)
    ||!Number.isInteger(e.rubricScore)||e.rubricScore<0||e.rubricScore>100
    ||!["practice","exam","project","mentor_review"].includes(e.source)
    ||!["human","self","automated"].includes(e.review))throw Error("INVALID_REFLECTION_EVIDENCE");
};
function dedupForLearner(learnerId:string,competency:string,history:readonly ReviewedEvidence[],asOf:number){
 if(!Number.isFinite(asOf))throw Error("INVALID_REFLECTION_DATE");
 const ids=new Set<string>(),rows:ReviewedEvidence[]=[];
 for(const e of history){
  validEvidence(e);
  if(e.learnerId!==learnerId||e.competency!==competency)throw Error("REFLECTION_SCOPE_MISMATCH");
  if(ids.has(e.evidenceId))throw Error("DUPLICATE_REVIEWED_EVIDENCE");
  ids.add(e.evidenceId);
  if(Date.parse(e.observedAt)<=asOf)rows.push(e);
 }
 rows.sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt)||a.evidenceId.localeCompare(b.evidenceId));
 return rows;
}
/** Detect trends only from distinct, independently evaluated, human-reviewed evidence. */
export function reflectCompetency(
 learnerId:string,competency:string,history:readonly ReviewedEvidence[],asOf:number
):EvidenceReflection{
 const eligible=dedupForLearner(learnerId,competency,history,asOf)
  .filter(e=>e.review==="human"&&e.independent);
 const result:EvidenceReflection={competency,sampleSize:eligible.length,
  result:"insufficient_reviewed_evidence",firstScore:null,latestScore:null,delta:null,diagnosticOnly:true};
 if(eligible.length<2)return result;
 const first=eligible[0],last=eligible[eligible.length-1],delta=last.rubricScore-first.rubricScore;
 result.firstScore=first.rubricScore;result.latestScore=last.rubricScore;result.delta=delta;
 // A critical finding requires TWO later independent human-reviewed
 // corrections, not an irreversible label assigned to a learner.
 const lastCritical=eligible.findLastIndex(e=>e.criticalError);
 if(lastCritical>=0&&eligible.length-lastCritical-1<2)result.result="needs_human_review";
 else result.result=delta>=10?"improving":delta<=-10?"declining":"stable";
 return result;
}
/** A critical error always calls for human feedback; no automatic certification. */
export function adaptiveScenarioTier(
 learnerId:string,competency:string,history:readonly ReviewedEvidence[],asOf:number
):"guided"|"applied"|"complex"|"human_review_required" {
 const records=dedupForLearner(learnerId,competency,history,asOf);
 const verified=records.filter(e=>e.review==="human"&&e.independent);
 const critical=verified.findLastIndex(e=>e.criticalError);
 if(critical>=0&&verified.length-critical-1<2)return "human_review_required";
 if(verified.length<2)return "guided";
 const latest=verified.slice(-2);
 if(latest.every(e=>e.rubricScore>=85))return "complex";
 if(latest.every(e=>e.rubricScore>=70))return "applied";
 return "guided";
}
export type SpacedReview={
 competency:string;evidenceId:string;nextReviewAt:string;
 intervalDays:number;basis:"recent_error"|"demonstrated_correction";
};
/**
 * Schedule is anchored on latest trusted evidence, never billing dates.
 * Failing/critical performance restarts a short interval; independently
 * human-reviewed corrections earn longer intervals. An automated/self score
 * does not count as proof of mastery.
 */
export function nextSpacedReinforcement(
 learnerId:string,competency:string,history:readonly ReviewedEvidence[],asOf:number
):SpacedReview|null{
 const rows=dedupForLearner(learnerId,competency,history,asOf);
 if(!rows.length)return null;
 const eligible=rows.filter(x=>x.review==="human"&&x.independent);
 if(!eligible.length)return null;
 const latest=eligible[eligible.length-1];
 const corrected=latest.rubricScore>=80&&!latest.criticalError;
 let streak=0;
 for(let i=eligible.length-1;i>=0;i--){
  if(eligible[i].criticalError||eligible[i].rubricScore<80)break;
  streak++;
 }
 const days=corrected?[1,3,7,14,30,60][Math.min(streak-1,5)]:1;
 const reviewAt=new Date(Date.parse(latest.observedAt)+days*86400000).toISOString();
 return {competency,evidenceId:latest.evidenceId,nextReviewAt:reviewAt,
  intervalDays:days,basis:corrected?"demonstrated_correction":"recent_error"};
}
