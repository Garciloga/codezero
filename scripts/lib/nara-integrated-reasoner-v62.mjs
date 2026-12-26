/** Offline cross-check of fixed conjunctive rules. No live facts or operational authority. */
export function createIntegratedReasoner({model,explain,compare,uncertainty,inquire}){
 const fail=()=>{throw Error("V62_INVALID_INTEGRATION")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||model.edges.length>30||[explain,compare,uncertainty,inquire].some(f=>typeof f!=="function"))fail();
 const keys=new Set(model.inputs),edges=new Map(model.edges.map(e=>[e.then,e]));
 if(keys.size!==model.inputs.length||edges.size!==model.edges.length)fail();
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const safe=r=>r?.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&r.liveFactEstablished===false&&r.answer===null&&Array.isArray(r.actions)&&r.actions.length===0;
 const sorted=x=>[...x].sort();
 function requirements(effect,active=new Set()){
  if(active.has(effect)||!edges.has(effect))fail();
  const e=edges.get(effect),a=new Set([...active,effect]),req=new Map(),steps=[];
  if(!plain(e.when)||!Object.keys(e.when).length)fail();
  for(const [k,v] of Object.entries(e.when)){
   if(typeof v!=="boolean")fail();
   const sub=keys.has(k)?{req:new Map([[k,v]]),steps:[]}:v?requirements(k,a):fail();
   for(const [x,y] of sub.req){if(req.has(x)&&req.get(x)!==y)fail();req.set(x,y);}
   steps.push(...sub.steps);
  }
  steps.push(e);return {req,steps:[...new Map(steps.map(s=>[s.then,s])).values()]};
 }
 function proof(effect,assumptions){
  const {req,steps}=requirements(effect),missing=sorted([...req.keys()].filter(k=>!Object.hasOwn(assumptions,k))),incompatible=sorted([...req].filter(([k,v])=>Object.hasOwn(assumptions,k)&&assumptions[k]!==v).map(([k])=>k)),status=incompatible.length?"incompatible_premises":missing.length?"insufficient_premises":"conditional_support";
  const r=explain({effect,assumptions:{...assumptions}});
  if(!safe(r)||r.id!=="nara-proof-reasoner-v56"||r.effect!==effect||r.status!==status||r.hypothetical!==true||r.oppositeEstablished!==false||!same(r.missing,missing)||!same(r.incompatible,incompatible)||!Array.isArray(r.proof)||!same(r.proof.map(p=>p.effect),status==="conditional_support"?steps.map(s=>s.then):[]))fail();
  if(r.proof.some((p,i)=>p.rule!==steps[i].id||!same(p.evidence,steps[i].evidence)||!same(p.premises,Object.entries(steps[i].when).map(([key,required])=>({key,required,status:keys.has(key)?"assumed":"derived"})))))fail();
  return {effect,status,proof:r.proof,missing,incompatible};
 }
 return request=>{
  if(!plain(request)||Object.keys(request).length!==5||!["effects","assumptions","protectedKeys","maxChanges","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.effects)||!request.effects.length||request.effects.length>4||new Set(request.effects).size!==request.effects.length||request.effects.some(e=>!edges.has(e))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!keys.has(k))||!Number.isInteger(request.maxChanges)||request.maxChanges<0||request.maxChanges>3||!Number.isInteger(request.budget)||request.budget<1||request.budget>256)fail();
  const {effects,assumptions,protectedKeys,maxChanges,budget}=request;
  const finish=(status,extra={})=>({id:"nara-integrated-reasoner-v62",schema:1,status,proofs:[],comparison:null,uncertainty:null,inquiry:null,...extra,hypothetical:true,probability:null,liveFactEstablished:false,oppositeEstablished:false,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"});
  try{
   const reqs=effects.map(e=>requirements(e).req),unknown=sorted(new Set(reqs.flatMap(r=>[...r.keys()]).filter(k=>!Object.hasOwn(assumptions,k)))),total=2**unknown.length;
   if(total>budget||unknown.length>8)return finish("budget_hold",{possibleCompletions:total});
   const proofs=effects.map(e=>proof(e,assumptions));
   const c=compare({effects:[...effects],assumptions:{...assumptions},protectedKeys:[...protectedKeys],maxChanges});
   if(!safe(c)||c.id!=="nara-hypothesis-comparator-v57"||c.hypothetical!==true||c.assumptionsChanged!==false||c.oppositeEstablished!==false||c.operationalFeasibilityEstablished!==false||c.permissionDecision!==null||!same(c.base,proofs))fail();
   const merged=new Map(),conflicts=new Set();
   for(const req of reqs)for(const [k,v] of req){if(merged.has(k)&&merged.get(k)!==v)conflicts.add(k);else merged.set(k,v);}
   const changes=[...merged].filter(([k,v])=>!Object.hasOwn(assumptions,k)||assumptions[k]!==v).map(([k])=>k),blocked=sorted(changes.filter(k=>protectedKeys.includes(k)));
   const expected=conflicts.size?"conflicting_requirements":!changes.length?"already_conditionally_supported":blocked.length?"protected_premise_hold":changes.length>maxChanges?"change_limit_exceeded":"hypothetical_candidate";
   if(c.status!==expected||c.requiredChanges!==(conflicts.size?null:changes.length)||!same(c.protectedConflicts,blocked)||!same(c.contradictoryRequirements,sorted(conflicts)))fail();
   if(expected==="hypothetical_candidate"){
    const alt={...assumptions};for(const k of changes)alt[k]=merged.get(k);
    const expectedChanges=sorted(changes).map(key=>({key,from:Object.hasOwn(assumptions,key)?assumptions[key]:null,to:merged.get(key),kind:Object.hasOwn(assumptions,key)?"counterfactual_flip":"unverified_completion"}));
    if(!c.candidate||c.candidate.minimalWithinFixedConjunctiveRules!==true||!same(c.candidate.changes,expectedChanges)||!plain(c.candidate.assumptions)||Object.keys(c.candidate.assumptions).length!==Object.keys(alt).length||Object.entries(alt).some(([k,v])=>c.candidate.assumptions[k]!==v)||!same(c.candidate.outcomes,effects.map(e=>proof(e,alt))))fail();
   }else if(c.candidate!==null)fail();
   const counts=effects.map(()=>0);let all=0,any=0;
   for(let mask=0;mask<total;mask++){const x={...assumptions};unknown.forEach((k,i)=>x[k]=Boolean(mask&(1<<i)));const vals=reqs.map((req,i)=>{const ok=[...req].every(([k,v])=>x[k]===v);if(ok)counts[i]++;return ok;});if(vals.every(Boolean))all++;if(vals.some(Boolean))any++;}
   const u=uncertainty({effects:[...effects],assumptions:{...assumptions},budget});
   const classify=n=>n===total?"supported_in_all_completions":n===0?"unsupported_in_all_completions":"depends_on_unknown_premises";
   if(!safe(u)||u.id!=="nara-uncertainty-v58"||u.fixture!==false||u.status!=="completed"||u.complete!==true||u.probability!==null||u.oppositeEstablished!==false||u.assumptionsChanged!==false||u.permissionDecision!==null||u.examined!==total||u.possibleCompletions!==total||!same(u.unknown,unknown)||!same(u.effects,effects.map((effect,i)=>({effect,supportedCompletions:counts[i],classification:classify(counts[i])})))||!same(u.joint,{allSupportedCompletions:all,anySupportedCompletions:any,classification:classify(all)})||!same(u.conflict,{requirementsConflict:conflicts.size>0,keys:sorted(conflicts),jointImpossibleGivenAssumptions:all===0,individualPossibility:counts.every(n=>n>0)}))fail();
   const q=inquire({effects:[...effects],assumptions:{...assumptions},protectedKeys:[...protectedKeys],budget});
   const ambiguous=counts.filter(n=>n>0&&n<total).length,eligible=unknown.filter(k=>!protectedKeys.includes(k));
   if(!safe(q)||q.id!=="nara-inquiry-v59"||q.hypothetical!==true||q.probability!==null||q.assumptionsChanged!==false||q.permissionDecision!==null||!same(q.unknown,unknown)||q.baseAmbiguity!==ambiguous||!same(q.protectedUnknown,unknown.filter(k=>protectedKeys.includes(k)))||!Number.isInteger(q.examinedCompletions)||q.examinedCompletions<total||q.examinedCompletions>budget||!Array.isArray(q.ranked)||!Array.isArray(q.bestKeys)||q.bestKeys.some(k=>!eligible.includes(k)))fail();
   let rank=[],best=[],status=!ambiguous?"no_unresolved_effects":!eligible.length?"protected_unknowns_hold":total*(1+eligible.length)>budget?"budget_hold":null;
   if(status===null){
    rank=eligible.map(key=>{const vals=[false,true].map(value=>reqs.filter(req=>{const x={...assumptions,[key]:value};return ![...req].some(([k,v])=>Object.hasOwn(x,k)&&x[k]!==v)&&[...req.keys()].some(k=>!Object.hasOwn(x,k));}).length);return {key,falseAmbiguity:vals[0],trueAmbiguity:vals[1],worstRemaining:Math.max(...vals),sumRemaining:vals[0]+vals[1]};}).sort((a,b)=>a.worstRemaining-b.worstRemaining||a.sumRemaining-b.sumRemaining||a.key.localeCompare(b.key));
    const top=rank[0];if(top.worstRemaining>=ambiguous&&top.sumRemaining>=2*ambiguous)status="no_informative_question";else{best=rank.filter(r=>r.worstRemaining===top.worstRemaining&&r.sumRemaining===top.sumRemaining).map(r=>r.key);status=best.length===1?"question_candidate":"tied_question_candidates";}
   }
   if(q.status!==status||!same(q.ranked,rank)||!same(q.bestKeys,best)||q.examinedCompletions!==(rank.length?total*(1+eligible.length):total)||(best.length===1?typeof q.question!=="string"||!q.question.startsWith("En el escenario hipotético"):q.question!==null))fail();
   return finish("consistent_conditional_review",{proofs,comparison:c,uncertainty:u,inquiry:q,possibleCompletions:total});
  }catch{return finish("cross_component_hold");}
 };
}
