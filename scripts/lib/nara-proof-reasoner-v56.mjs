/** Offline proof tracing for structured hypotheses, not live factual reasoning. */
export function createProofReasoner({model,simulate}){
 const fail=()=>{throw Error("V56_INVALID_PROOF")};
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||model.scope!=="offline_editorial_hypotheses"||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||typeof simulate!=="function")fail();
 const inputs=new Set(model.inputs),edges=new Map(model.edges.map(e=>[e.then,e]));
 if(inputs.size!==model.inputs.length||edges.size!==model.edges.length||model.edges.length>30)fail();
 const safe=r=>r?.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&r.permissionDecision===null&&r.probability===null&&Array.isArray(r.actions)&&r.actions.length===0&&Array.isArray(r.conclusions)&&Array.isArray(r.unknown);
 const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 return function explain({assumptions,effect}){
  if(!assumptions||Object.getPrototypeOf(assumptions)!==Object.prototype||Object.entries(assumptions).some(([k,v])=>!inputs.has(k)||typeof v!=="boolean")||!edges.has(effect))fail();
  const r=simulate(model,assumptions);if(!safe(r)||!exact(r.assumptions,assumptions))fail();
  const proven=new Map(),seen=new Set(),visiting=new Set(),missing=new Set(),incompatible=new Set();
  for(const c of r.conclusions){const e=edges.get(c.effect);if(!e||seen.has(c.effect)||c.rule!==e.id||!exact(c.conditions,e.when)||!exact(c.evidence,e.evidence)||c.classification!=="conditional_editorial_inference_not_live_fact")fail();seen.add(c.effect);proven.set(c.effect,c);}
  function trace(k){
   if(visiting.has(k))fail();
   visiting.add(k);
   const e=edges.get(k),steps=[],deps=[];
   if(!e)fail();
   for(const [premise,value] of Object.entries(e.when)){
    if(inputs.has(premise)){
     if(!Object.hasOwn(assumptions,premise)){missing.add(premise);deps.push({key:premise,required:value,status:"unknown"});}
     else if(assumptions[premise]!==value){incompatible.add(premise);deps.push({key:premise,required:value,status:"incompatible"});}
     else deps.push({key:premise,required:value,status:"assumed"});
    }else{
     if(value!==true)fail();
     const d=trace(premise);steps.push(...d.steps);deps.push({key:premise,required:true,status:d.supported?"derived":"unestablished"});
    }
   }
   const supported=deps.every(d=>["assumed","derived"].includes(d.status));
   if(supported!==proven.has(k))fail();
   visiting.delete(k);
   if(supported)steps.push({effect:k,rule:e.id,premises:deps,evidence:e.evidence});
   return {supported,steps};
  }
  const t=trace(effect);
  return {id:"nara-proof-reasoner-v56",schema:1,effect,status:t.supported?"conditional_support":incompatible.size?"incompatible_premises":"insufficient_premises",proof:t.supported?[...new Map(t.steps.map(s=>[s.effect,s])).values()]:[],missing:[...missing].sort(),incompatible:[...incompatible].sort(),hypothetical:true,liveFactEstablished:false,oppositeEstablished:false,answer:null,actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated"};
 };
}
