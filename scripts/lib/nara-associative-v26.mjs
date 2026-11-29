/** V26 offline goal-linked retrieval of declared hypotheses. Not a general semantic memory or authorization boundary. */
export function createAssociativeMemory(model,goals,memory){
 const fail=()=>{throw Error("V26_INVALID_CONTEXT")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.actions)||model.actions.length||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||!Array.isArray(goals)||!goals.length||typeof memory?.snapshot!=="function")fail();
 const inputs=new Set(model.inputs),deps=new Map(),catalog=new Map(),seen=new Set(inputs);
 if(inputs.size!==model.inputs.length||model.inputs.some(k=>typeof k!=="string"||!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(k)||["constructor","prototype"].includes(k)))fail();
 for(const e of model.edges){
  if(!e||typeof e.then!=="string"||seen.has(e.then)||!plain(e.when)||!Object.keys(e.when).length||!Object.entries(e.when).every(([k,v])=>seen.has(k)&&typeof v==="boolean"&&(inputs.has(k)||v===true))||e.evidence?.url!=="https://garciloga.com/guias/"+e.evidence?.slug||!/^[a-f0-9]{40}$/.test(e.evidence?.blobSha??""))fail();
  const leaves=new Set();for(const k of Object.keys(e.when)){if(inputs.has(k))leaves.add(k);else for(const j of deps.get(k).leaves)leaves.add(j);}
  deps.set(e.then,{leaves,rule:e.id,source:e.evidence.url});seen.add(e.then);
 }
 for(const g of goals){if(!g||typeof g.id!=="string"||catalog.has(g.id)||!deps.has(g.effect))fail();catalog.set(g.id,{effect:g.effect,keys:[...deps.get(g.effect).leaves].sort()});}
 return function retrieve(snapshot,now,request,kernel){
  if(!plain(request)||Object.keys(request).length!==3||!["goals","assumptions","protectedKeys"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.goals)||!request.goals.length||new Set(request.goals).size!==request.goals.length||request.goals.some(g=>!catalog.has(g))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!inputs.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||typeof kernel!=="function")fail();
  const goalRequirements=request.goals.map(goal=>({goal,keys:[...catalog.get(goal).keys]})), relevant=new Set(goalRequirements.flatMap(g=>g.keys));
  if(request.protectedKeys.some(k=>!relevant.has(k)))fail();
  const s=memory.snapshot(snapshot,now);
  if(s?.id!=="nara-context-v25"||!Array.isArray(s.entries)||s.entries.some(e=>!inputs.has(e.key)||typeof e.value!=="boolean"||e.origin!=="user_declared_hypothesis"||e.expiresAt<=now)||new Set(s.entries.map(e=>e.key)).size!==s.entries.length)fail();
  const saved=s.entries.filter(e=>relevant.has(e.key)), current=Object.entries(request.assumptions).filter(([k])=>relevant.has(k)), remembered=Object.fromEntries(saved.map(e=>[e.key,e.value])), fresh=Object.fromEntries(current);
  const conflicts=current.filter(([k,v])=>Object.hasOwn(remembered,k)&&remembered[k]!==v).map(([k])=>k).sort();
  const assumptions={...remembered,...fresh};
  if(request.protectedKeys.some(k=>!Object.hasOwn(assumptions,k)))fail();
  const missing=[...relevant].filter(k=>!Object.hasOwn(assumptions,k)).sort();
  const base={id:"nara-associative-memory-v26",schema:1,scope:"offline_hypotheses_only",revision:s.revision,goalRequirements,missing,conflicts,excluded:{memory:s.entries.length-saved.length,current:Object.keys(request.assumptions).length-current.length},productionApproved:false,actions:[],requiresLiveSourceCheck:true,requiresIndependentReview:true,memoryUpdated:false};
  if(conflicts.length)return {...base,status:"relevant_conflict_requires_explicit_update",origins:[],result:null};
  const result=kernel({kind:"decision",goals:[...request.goals],assumptions,protectedKeys:[...request.protectedKeys]});
  if(result?.id!=="nara-cognitive-kernel-v24"||result.kind!=="decision"||result.productionApproved!==false||result.requiresLiveSourceCheck!==true||result.requiresIndependentReview!==true||result.automaticLearning!==false||!Array.isArray(result.actions)||result.actions.length)fail();
  return {...base,status:"selective_context_preview",origins:Object.keys(assumptions).sort().map(key=>({key,origin:Object.hasOwn(fresh,key)?"current_user_hypothesis":"remembered_user_hypothesis",relatedGoals:goalRequirements.filter(g=>g.keys.includes(key)).map(g=>g.goal)})),result};
 };
}
