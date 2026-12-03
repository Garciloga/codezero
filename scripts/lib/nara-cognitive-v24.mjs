/** V24 offline cognitive kernel. No runtime, private data or actions. */
import {selfModel,inspect} from './nara-self-model-v17.mjs';
import {createMetaReview} from './nara-metacognition-v18.mjs';
import {buildReflection} from './nara-reflection-v19.mjs';
import {planLearning} from './nara-supervised-learning-v20.mjs';
import {RELATIONS,buildCausalModel,simulateCausal} from './nara-causal-v21.mjs';
import {GOALS,createPlanner} from './nara-planning-v22.mjs';
import {createDecisionEngine} from './nara-decision-v23.mjs';
import {mergeAliases} from './nara-specialist-v16.mjs';
import {createEditorialPreview} from './nara-editorial-v13.mjs';
function createKernel(d,h){
 const fail=()=>{throw Error("V24_INVALID_INPUT")};
 const inputs={a:d.composer,graph:d.graph,manifest:d.index,candidateSha:d.provenance.composer.sha,neural:d.neural,learning:d.learning};
 const p={audit:d.provenance.audit,special:d.provenance.special};
 const self=h.selfModel(d.audit,d.special,p),memory=h.buildReflection(d.audit,d.special,p),meta=h.createMetaReview(inputs);
 const aliases=h.mergeAliases(d.aliases,d.specialAliases,inputs.candidateSha),preview=h.createEditorialPreview(inputs,aliases,d.bank);
 const causal=h.buildCausalModel(h.RELATIONS,d.v9,d.composer,d.index,inputs.candidateSha),plan=h.createPlanner(causal,h.GOALS),decide=h.createDecisionEngine(plan,h.GOALS.map(g=>g.id));
 const envelope=(kind,status,result)=>({id:"nara-cognitive-kernel-v24",schema:1,kind,status,result,scope:"offline_experimental_only",requiresLiveSourceCheck:true,requiresIndependentReview:true,productionApproved:false,actions:[],automaticLearning:false,subjectiveConsciousness:"not_demonstrated"});
 const shape=(r,keys)=>r&&Object.getPrototypeOf(r)===Object.prototype&&Object.keys(r).every(k=>keys.includes(k));
 const safe=x=>x?.productionApproved===false&&Array.isArray(x.actions)&&x.actions.length===0;
 return request=>{
  if(!request||typeof request.kind!=="string")fail();
  if(request.kind==="status"){
   if(!shape(request,["kind","capability"])||typeof request.capability!=="string")fail();
   return envelope("status","historical_status",h.inspect(self,request.capability));
  }
  if(request.kind==="question"){
   if(!shape(request,["kind","question"])||typeof request.question!=="string"||!request.question.trim()||request.question.length>280)fail();
   const candidate=preview(request.question),review=meta(candidate);
   if(!safe(review)||review.requiresLiveSourceCheck!==true||review.requiresHumanReview!==true)fail();
   const accepted=review.status==="snapshot_consistent"&&candidate.status==="index_matched_preview_only";
   return envelope("question",accepted?"candidate_requires_review":review.status==="abstention_preserved"?"insufficient_evidence":"candidate_rejected",{answer:accepted?candidate.answer:null,sources:accepted?candidate.sources:[],review:{status:review.status,issues:review.issues,advice:review.advice}});
  }
  if(request.kind==="decision"){
   if(!shape(request,["kind","goals","assumptions","protectedKeys"]))fail();
   const result=decide({goals:request.goals,assumptions:request.assumptions,protectedKeys:request.protectedKeys}),scenario=h.simulateCausal(causal,request.assumptions);
   if(!safe(result)||!safe(scenario)||result.permissionDecision!==null||scenario.permissionDecision!==null||result.goalCompletionGuaranteed!==false)fail();
   return envelope("decision",result.status,{decision:result,conditionalScenario:scenario});
  }
  if(request.kind==="learning"){
   if(!shape(request,["kind","limit"]))fail();
   const result=h.planLearning(memory,request.limit);
   if(!safe(result)||result.automaticPromotion!==false||result.bankTrainingAllowed!==false)fail();
   return envelope("learning","review_queue_only",result);
  }
  fail();
 };
}
export const createCognitiveKernel=d=>createKernel(d,{selfModel,inspect,createMetaReview,buildReflection,planLearning,RELATIONS,buildCausalModel,simulateCausal,GOALS,createPlanner,createDecisionEngine,mergeAliases,createEditorialPreview});
