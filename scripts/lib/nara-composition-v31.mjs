/** V31 offline composition of existing conditional rules; no new knowledge or causal claims. */
export function createCompositionalReasoner(model,simulate){
 const fail=()=>{throw Error("V31_INVALID_QUERY")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.actions)||model.actions.length||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||typeof simulate!=="function")fail();
 const inputs=new Set(model.inputs),nodes=new Map(),ids=new Set(),seen=new Set(inputs);
 if(inputs.size!==model.inputs.length||!inputs.size||inputs.size>30||model.edges.length>30)fail();
 for(const e of model.edges){
  if(!e||typeof e.id!=="string"||ids.has(e.id)||typeof e.then!=="string"||seen.has(e.then)||!plain(e.when)||!Object.keys(e.when).length||!Object.entries(e.when).every(([k,v])=>seen.has(k)&&typeof v==="boolean"&&(inputs.has(k)||v===true))||e.evidence?.url!=="https://garciloga.com/guias/"+e.evidence?.slug||!/^[a-f0-9]{40}$/.test(e.evidence?.blobSha??"")||typeof e.evidence.quote!=="string")fail();
  ids.add(e.id);seen.add(e.then);
  const leaves=new Map(),trace=[];
  const add=(k,v)=>{if(leaves.has(k)&&leaves.get(k)!==v)fail();leaves.set(k,v);};
  for(const [k,v] of Object.entries(e.when)){if(inputs.has(k))add(k,v);else{const parent=nodes.get(k);for(const [j,w] of parent.leaves)add(j,w);for(const t of parent.trace)if(!trace.some(x=>x.rule===t.rule))trace.push(t);}}
  trace.push({rule:e.id,effect:e.then,source:e.evidence.url,blobSha:e.evidence.blobSha});
  nodes.set(e.then,{leaves,trace});
 }
 return function compose(request){
  if(!plain(request)||Object.keys(request).length!==3||!["operator","effects","assumptions"].every(k=>Object.hasOwn(request,k))||!["all","any"].includes(request.operator)||!Array.isArray(request.effects)||!request.effects.length||request.effects.length>12||new Set(request.effects).size!==request.effects.length||request.effects.some(k=>!nodes.has(k))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!inputs.has(k)||typeof v!=="boolean"))fail();
  const {effects,operator,assumptions}=request;
  const relevant=new Set(effects.flatMap(k=>[...nodes.get(k).leaves.keys()]));
  const selected=Object.fromEntries(Object.entries(assumptions).filter(([k])=>relevant.has(k)));
  const results=effects.map(effect=>{const n=nodes.get(effect),missing=[],contradicted=[];for(const [key,expected] of n.leaves){if(!Object.hasOwn(selected,key))missing.push({key,expected});else if(selected[key]!==expected)contradicted.push({key,expected,declared:selected[key]});}
   return {effect,status:contradicted.length?"rule_conditions_not_met":missing.length?"insufficient_hypotheses":"conditional_effect_supported",missing,contradicted,trace:n.trace.map(t=>({...t}))};
  });
  const replay=simulate(model,{...selected});
  if(replay?.productionApproved!==false||replay.permissionDecision!==null||replay.requiresLiveSourceCheck!==true||replay.requiresIndependentReview!==true||!Array.isArray(replay.actions)||replay.actions.length||!Array.isArray(replay.conclusions))fail();
  const derived=new Set(replay.conclusions.map(x=>x.effect));
  if(results.some(r=>derived.has(r.effect)!==(r.status==="conditional_effect_supported")))fail();
  const count=results.filter(r=>r.status==="conditional_effect_supported").length,blocked=results.filter(r=>r.status==="rule_conditions_not_met").length;
  const status=operator==="all"?(count===effects.length?"conditional_composition_supported":blocked?"composition_not_established":"insufficient_hypotheses"):(count?"conditional_composition_supported":blocked===effects.length?"composition_not_established":"insufficient_hypotheses");
  const checks=new Set();for(const r of results)if(r.status==="insufficient_hypotheses")for(const x of r.missing)checks.add(x.key);
  return {id:"nara-composition-v31",schema:1,operator,status,effects:results,supportedCount:count,missingChecks:[...checks].sort(),excludedAssumptions:Object.keys(assumptions).length-Object.keys(selected).length,assumptions:{...selected},classification:"composition_of_documented_conditional_rules",newRulesCreated:0,oppositeProven:false,causalInteractionProven:false,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false,requiresLiveSourceCheck:true,requiresIndependentReview:true};
 };
}
