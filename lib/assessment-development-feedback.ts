import {
 ADVANCED_COMPETENCIES, ADVANCED_STAGES, advancedSummary, startAdvanced,
 type AdvancedCompetency, type AdvancedState
} from "./advanced-assessment.ts";

/**
 * Feedback based ONLY on replayed decisions and rubric scores from the existing
 * server-side assessment. Does not judge free text, workplace aptitude,
 * personality, employability or job suitability.
 */
export const DEVELOPMENT_FEEDBACK_VERSION = "decision-development-feedback-v1";
export type DevelopmentSkill = {
 key:AdvancedCompetency; observations:number; indicative:number|null;
 stageNumbers:number[]; band:"strength_signal"|"needs_practice"|"insufficient_data";
};
export type DevelopmentMoment = {
 stage:number; scene:string; skill:AdvancedCompetency;
 reason:"critical"|"risk_growth"|"trust_loss"|"tradeoff"|"sound_choice";
};
export type DevelopmentPathway = {key:"customer_success"|"onboarding"|"project_manager";basedOn:AdvancedCompetency[]};
export type DevelopmentSupport = {skill:AdvancedCompetency; action:"guided_practice"|"human_feedback"|"more_evidence"};
export type DevelopmentFeedback = {
 version:string; source:"simulated_decisions"; preliminary:true; reviewedByHuman:false;
 observations:number; evidenceConfidence:"limited"|"exploratory";
 strengths:DevelopmentSkill[]; growth:DevelopmentSkill[]; unknown:DevelopmentSkill[];
 moments:DevelopmentMoment[]; supports:DevelopmentSupport[];
 pathways:DevelopmentPathway[];
 followUp:"guided_review"|"additional_cases";
 // Never used to unlock content, certify a professional or determine employment.
};
const skills=[...ADVANCED_COMPETENCIES];
export function buildDevelopmentFeedback(state:AdvancedState):DevelopmentFeedback{
 if(state.step!==ADVANCED_STAGES.length||state.events.length!==ADVANCED_STAGES.length)
  throw Error("FEEDBACK_REQUIRES_COMPLETION");
 if(state.events.some((e,i)=>e.stage!==ADVANCED_STAGES[i] ||
    !skills.includes(e.tradeoffCategory as AdvancedCompetency) ||
    !Number.isInteger(e.rating)||e.rating<0||e.rating>4))
  throw Error("INVALID_FEEDBACK_EVIDENCE");
 const summary=advancedSummary(state);
 const dimensions:DevelopmentSkill[]=skills.map(key=>{
  const events=state.events.filter(e=>e.tradeoffCategory===key);
  const indicator=summary.signals[key];
  const critical=events.some(e=>e.critical);
  const band:DevelopmentSkill["band"]= critical && events.length
   ? "needs_practice"
   : indicator.count<2||indicator.indicative===null ? "insufficient_data"
   : indicator.indicative>=3 ? "strength_signal" : "needs_practice";
  return {key,observations:indicator.count,indicative:indicator.indicative,
   stageNumbers:events.map(e=>e.stage),band};
 });
 const strengths=dimensions.filter(x=>x.band==="strength_signal");
 const growth=dimensions.filter(x=>x.band==="needs_practice");
 const unknown=dimensions.filter(x=>x.band==="insufficient_data");
 const previous=startAdvanced();
 const moments:DevelopmentMoment[]=[];
 let metrics=previous.metrics;
 for(const event of state.events){
  const deltaRisk=event.metrics.risk-metrics.risk;
  const deltaTrust=event.metrics.trust-metrics.trust;
  const reason:DevelopmentMoment["reason"]=event.critical?"critical":
   deltaRisk>=10?"risk_growth":deltaTrust<=-10?"trust_loss":
   event.rating<=2?"tradeoff":"sound_choice";
  if(event.critical||event.rating<=2||deltaRisk>=10||deltaTrust<=-10)
   moments.push({stage:event.stage,scene:event.scene,skill:event.tradeoffCategory as AdvancedCompetency,reason});
  metrics=event.metrics;
 }
 // Never recommend a job, rank people, award badges or calculate hiring fit.
 // These are opt-in learning paths with a transparent minimum evidence gate.
 const strong=new Set(strengths.map(s=>s.key));
 const pathways:DevelopmentPathway[]=[];
 if(strong.has("diagnosis")&&strong.has("data"))
  pathways.push({key:"customer_success",basedOn:["diagnosis","data"]});
 if(strong.has("planning"))
  pathways.push({key:"onboarding",basedOn:["planning"]});
 if(strong.has("planning")&&strong.has("diagnosis"))
  pathways.push({key:"project_manager",basedOn:["planning","diagnosis"]});
 const supports:DevelopmentSupport[]=[
  ...growth.map(x=>({skill:x.key,action:
    state.events.some(e=>e.tradeoffCategory===x.key&&e.critical)?"human_feedback":"guided_practice"
   } as DevelopmentSupport)),
  ...unknown.map(x=>({skill:x.key,action:"more_evidence" as const}))
 ].slice(0,3);
 return {
  version:DEVELOPMENT_FEEDBACK_VERSION, source:"simulated_decisions", preliminary:true,
  reviewedByHuman:false, observations:state.events.length,
  evidenceConfidence:unknown.length>0?"limited":"exploratory",
  strengths,growth,unknown,moments:moments.slice(0,4),supports,
  pathways:pathways.slice(0,3),
  followUp: summary.critical>0?"guided_review":"additional_cases"
 };
}
