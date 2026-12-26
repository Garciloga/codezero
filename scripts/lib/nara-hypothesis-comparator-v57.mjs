/** V57 conditional alternatives, no real-world intervention or optimization. */
export function createHypothesisComparator({model,explain}){
 const fail=()=>{throw Error("V57_INVALID_HYPOTHESIS")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||model.scope!=="offline_editorial_hypotheses"||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||model.edges.length>30||typeof explain!=="function")fail();
 const keys=new Set(model.inputs),edges=new Map(model.edges.map(e=>[e.then,e]));
 if(keys.size!==model.inputs.length||edges.size!==model.edges.length)fail();
 function prerequisites(effects){
  const requirements=new Map(),visited=new Set(),active=new Set(),conflicts=new Set();
  function visit(effect){
   if(active.has(effect)||!edges.has(effect))fail();if(visited.has(effect))return;
   active.add(effect);
   const e=edges.get(effect);if(!plain(e.when)||!Object.keys(e.when).length)fail();
   for(const [k,v] of Object.entries(e.when)){
    if(typeof v!=="boolean")fail();
    if(keys.has(k)){if(requirements.has(k)&&requirements.get(k)!==v)conflicts.add(k);else requirements.set(k,v);}
    else{if(v!==true)fail();visit(k);}
   }
   active.delete(effect);visited.add(effect);
  }
  effects.forEach(visit);
  return {requirements,conflicts};
 }
 function verify(effect,assumptions){
  const r=explain({effect,assumptions:{...assumptions}});
  if(r?.id!=="nara-proof-reasoner-v56"||r.effect!==effect||!["conditional_support","insufficient_premises","incompatible_premises"].includes(r.status)||r.hypothetical!==true||r.liveFactEstablished!==false||r.oppositeEstablished!==false||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.proof)||!Array.isArray(r.missing)||!Array.isArray(r.incompatible))fail();
  const req=prerequisites([effect]),expected=[...req.requirements].every(([k,v])=>Object.hasOwn(assumptions,k)&&assumptions[k]===v)&&!req.conflicts.size;
  if((r.status==="conditional_support")!==expected||(expected?!r.proof.length:r.proof.length))fail();
  return {effect,status:r.status,proof:r.proof,missing:r.missing,incompatible:r.incompatible};
 }
 return request=>{
  if(!plain(request)||Object.keys(request).length!==4||!["effects","assumptions","protectedKeys","maxChanges"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.effects)||!request.effects.length||request.effects.length>4||new Set(request.effects).size!==request.effects.length||request.effects.some(e=>!edges.has(e))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!keys.has(k))||!Number.isInteger(request.maxChanges)||request.maxChanges<0||request.maxChanges>3)fail();
  const {effects,assumptions,protectedKeys,maxChanges}=request;
  const {requirements,conflicts}=prerequisites(effects),base=effects.map(e=>verify(e,assumptions));
  const changes=[...requirements].sort(([a],[b])=>a.localeCompare(b)).filter(([k,v])=>!Object.hasOwn(assumptions,k)||assumptions[k]!==v).map(([key,to])=>({key,from:Object.hasOwn(assumptions,key)?assumptions[key]:null,to,kind:Object.hasOwn(assumptions,key)?"counterfactual_flip":"unverified_completion"}));
  const blocked=changes.filter(c=>protectedKeys.includes(c.key)).map(c=>c.key);
  const finish=(status,candidate=null)=>({id:"nara-hypothesis-comparator-v57",schema:1,status,base,requiredChanges:conflicts.size?null:changes.length,protectedConflicts:blocked,contradictoryRequirements:[...conflicts].sort(),candidate,hypothetical:true,assumptionsChanged:false,liveFactEstablished:false,oppositeEstablished:false,operationalFeasibilityEstablished:false,permissionDecision:null,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"});
  if(conflicts.size)return finish("conflicting_requirements");
  if(!changes.length)return finish("already_conditionally_supported");
  if(blocked.length)return finish("protected_premise_hold");
  if(changes.length>maxChanges)return finish("change_limit_exceeded");
  const alternative={...assumptions};for(const c of changes)alternative[c.key]=c.to;
  const outcomes=effects.map(e=>verify(e,alternative));if(outcomes.some(r=>r.status!=="conditional_support"))fail();
  const minimal=changes.every(c=>{const x={...alternative};if(c.from===null)delete x[c.key];else x[c.key]=c.from;return effects.map(e=>verify(e,x)).some(r=>r.status!=="conditional_support");});
  if(!minimal)fail();
  return finish("hypothetical_candidate",{changes,assumptions:alternative,outcomes,minimalWithinFixedConjunctiveRules:true});
 };
}
