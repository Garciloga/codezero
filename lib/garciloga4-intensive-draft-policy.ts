/**
 * Intensive Faro laboratory review gate — P01/P03/R01/Q10/Q11.
 * Pure draft policy, NO API, persistence, automatic enrollment or certification.
 * A trusted server must fetch learner, course assignment, reviewer grant,
 * rubric version and stage definition; never trust those from a client body.
 */
export type IntensiveDraftSubmission={
 submissionId:string;learnerId:string;stageId:string;rubricVersion:string;
 explanation:string;selectedChoiceId:string;
 evidence:readonly {key:string;reference:string;verifiedByServer:true}[];
 factVsHypothesis:string;alternatives:string;ownerNextStep:string;
};
export type IntensiveDraftReview={
 submissionId:string;stageId:string;rubricVersion:string;
 learnerId:string;reviewerId:string;independent:true;
 approved:boolean;criticalFailure:boolean;
 scores:{evidence:number;reasoning:number;risk:number;communication:number;execution:number};
};
export type IntensiveDraftStage={
 id:string;choices:readonly {id:string;label:string}[];
 evidenceRequirements:readonly string[];
 learnerSubmission:{minCharacters:number;maxCharacters:number};
};
export type IntensiveDraftAssessment={
 status:"missing_evidence"|"pending_human_review"|"needs_revision"|"privately_completed";
 points:number|null;certificateIssued:false;autoNextStage:false;
};
const weights={evidence:25,reasoning:25,risk:20,communication:15,execution:15} as const;
const idValid=(s:string)=>typeof s==="string"&&/^[A-Za-z0-9_-]{3,140}$/.test(s);
export function evaluateIntensiveFaroDraft(
 stage:IntensiveDraftStage,entry:IntensiveDraftSubmission,review:IntensiveDraftReview|null
):IntensiveDraftAssessment{
 const out=(status:IntensiveDraftAssessment["status"],points:number|null=null):
 IntensiveDraftAssessment=>({status,points,certificateIssued:false,autoNextStage:false});
 if(!idValid(stage.id)||!idValid(entry.stageId)||stage.id!==entry.stageId
    ||!idValid(entry.submissionId)||!idValid(entry.learnerId)
    ||!idValid(entry.rubricVersion)||!Array.isArray(stage.choices)
    ||new Set(stage.choices.map(x=>x.id)).size!==stage.choices.length
    ||!stage.choices.some(x=>x.id===entry.selectedChoiceId))
   throw Error("INVALID_STAGE_OR_OWNERSHIP");
 if(!Array.isArray(stage.evidenceRequirements)||stage.evidenceRequirements.length<2
    ||new Set(stage.evidenceRequirements).size!==stage.evidenceRequirements.length
    ||!Number.isSafeInteger(stage.learnerSubmission.minCharacters)
    ||!Number.isSafeInteger(stage.learnerSubmission.maxCharacters)
    ||stage.learnerSubmission.minCharacters<100
    ||stage.learnerSubmission.maxCharacters>10000)
   throw Error("INVALID_STAGE_RUBRIC");
 if(typeof entry.explanation!=="string"||typeof entry.factVsHypothesis!=="string"
    ||typeof entry.alternatives!=="string"||typeof entry.ownerNextStep!=="string")
   throw Error("INVALID_DRAFT_ANSWER");
 const x=entry.explanation.trim();
 if(x.length<stage.learnerSubmission.minCharacters
    ||x.length>stage.learnerSubmission.maxCharacters
    ||entry.factVsHypothesis.trim().length<35
    ||entry.alternatives.trim().length<35
    ||entry.ownerNextStep.trim().length<30
    ||!Array.isArray(entry.evidence)||entry.evidence.length<2)
   return out("missing_evidence");
 const requirements=new Set(stage.evidenceRequirements),keys=new Set<string>(),
 refs=new Set<string>();
 for(const evidence of entry.evidence){
  if(!requirements.has(evidence.key)||keys.has(evidence.key)
    ||evidence.verifiedByServer!==true
    ||typeof evidence.reference!=="string"
    ||evidence.reference.length<6||evidence.reference.length>180
    ||refs.has(evidence.reference))throw Error("UNVERIFIED_OR_DUPLICATE_EVIDENCE");
  keys.add(evidence.key);refs.add(evidence.reference);
 }
 if(keys.size!==requirements.size)return out("missing_evidence");
 if(!review)return out("pending_human_review");
 if(review.submissionId!==entry.submissionId||review.stageId!==stage.id
    ||review.learnerId!==entry.learnerId
    ||review.rubricVersion!==entry.rubricVersion
    ||!idValid(review.reviewerId)||review.reviewerId===entry.learnerId
    ||review.independent!==true)
    throw Error("INVALID_INDEPENDENT_REVIEW");
 const scores=review.scores;
 if(!scores||Object.keys(weights).some(k=>{
  const v=scores[k as keyof typeof weights];
  return !Number.isInteger(v)||v<0||v>4;
 }))throw Error("INVALID_INTENSIVE_SCORES");
 const points=(Object.keys(weights) as (keyof typeof weights)[]).reduce(
  (sum,k)=>sum+scores[k]/4*weights[k],0);
 if(review.criticalFailure||!review.approved||points<80)return out("needs_revision",points);
 return out("privately_completed",points);
}
