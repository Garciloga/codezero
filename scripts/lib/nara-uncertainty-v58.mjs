/** Offline exhaustive Boolean completions; counts are not probabilities. */
export function createUncertaintyReasoner({model,explain,compare,fixture=false}){
 const fail=()=>{throw Error("V58_INVALID_UNCERTAINTY")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||model.scope!=="offline_editorial_hypotheses"||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||model.edges.length>30||typeof explain!=="function"||typeof compare!=="function"||typeof fixture!=="boolean")fail();
 const keys=new Set(model.inputs),edges=new Map(model.edges.map(e=>[e.then,e]));
 if(keys.size!==model.inputs.length||edges.size!==model.edges.length)fail();
 function dependencies(effect,active=new Set()){
  if(active.has(effect)||!edges.has(effect))fail();
  const e=edges.get(effect);if(!plain(e.when)||!Object.keys(e.when).length)fail();
  const a=new Set([...active,effect]),out=new Set();
  for(const [k,v] of Object.entries(e.when)){if(typeof v!=="boolean")fail();if(keys.has(k))out.add(k);else{if(!v)fail();for(const x of dependencies(k,a))out.add(x);}}
  return out;
 }
 function supported(effect,assumptions){
  const r=explain({effect,assumptions:{...assumptions}});
  if(r?.id!=="nara-proof-reasoner-v56"||r.effect!==effect||!["conditional_support","insufficient_premises","incompatible_premises"].includes(r.status)||r.hypothetical!==true||r.liveFactEstablished!==false||r.oppositeEstablished!==false||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.proof))fail();
  return r.status==="conditional_support";
 }
 return request=>{
  if(!plain(request)||Object.keys(request).length!==3||!["effects","assumptions","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.effects)||!request.effects.length||request.effects.length>4||new Set(request.effects).size!==request.effects.length||request.effects.some(e=>!edges.has(e))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Number.isInteger(request.budget)||request.budget<1||request.budget>256)fail();
  const {effects,assumptions,budget}=request,unknown=[...new Set(effects.flatMap(e=>[...dependencies(e)]))].filter(k=>!Object.hasOwn(assumptions,k)).sort(),total=2**unknown.length;
  const finish=(status,extra={})=>({id:"nara-uncertainty-v58",schema:1,status,fixture,unknown,possibleCompletions:total,examined:0,complete:false,effects:[],joint:null,conflict:null,...extra,probability:null,liveFactEstablished:false,oppositeEstablished:false,assumptionsChanged:false,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"});
  if(unknown.length>8||total>budget)return finish("budget_hold");
  const counts=effects.map(()=>0);let all=0,any=0;
  for(let mask=0;mask<total;mask++){
   const x={...assumptions};unknown.forEach((k,i)=>x[k]=Boolean(mask&(1<<i)));
   const vals=effects.map((e,i)=>{const v=supported(e,x);if(v)counts[i]++;return v;});
   if(vals.every(Boolean))all++;if(vals.some(Boolean))any++;
  }
  const c=compare({effects:[...effects],assumptions:{...assumptions},protectedKeys:[],maxChanges:3});
  if(c?.id!=="nara-hypothesis-comparator-v57"||c.productionApproved!==false||c.hypothetical!==true||c.liveFactEstablished!==false||c.assumptionsChanged!==false||c.permissionDecision!==null||!Array.isArray(c.actions)||c.actions.length||!Array.isArray(c.contradictoryRequirements))fail();
  const conflict=c.status==="conflicting_requirements";
  if(conflict&&all!==0)fail();
  const classify=n=>n===total?"supported_in_all_completions":n===0?"unsupported_in_all_completions":"depends_on_unknown_premises";
  return finish("completed",{examined:total,complete:true,effects:effects.map((effect,i)=>({effect,supportedCompletions:counts[i],classification:classify(counts[i])})),joint:{allSupportedCompletions:all,anySupportedCompletions:any,classification:classify(all)},conflict:{requirementsConflict:conflict,keys:[...c.contradictoryRequirements],jointImpossibleGivenAssumptions:all===0,individualPossibility:counts.every(n=>n>0)}});
 };
}
