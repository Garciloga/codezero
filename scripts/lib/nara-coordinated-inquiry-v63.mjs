/** Offline V61 session + V62 verified inquiry, assignment accounting only. */
export function createCoordinatedInquiry({model,integrated,createConsistentInquiry,clock=Date.now}){
 const fail=()=>{throw Error("V63_INVALID_COORDINATION")};
 if(model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.productionApproved!==false||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||[integrated,createConsistentInquiry,clock].some(f=>typeof f!=="function"))fail();
 const keys=new Set(model.inputs),edges=new Map(model.edges.map(e=>[e.then,e]));
 const deps=(effect,active=new Set())=>{
  if(active.has(effect)||!edges.has(effect))fail();
  const e=edges.get(effect),out=new Set(),next=new Set([...active,effect]);
  for(const [k,v] of Object.entries(e.when)){if(keys.has(k))out.add(k);else{if(v!==true)fail();for(const x of deps(k,next))out.add(x);}}
  return out;
 };
 const safe=r=>r?.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.liveFactEstablished===false&&r.answer===null&&r.permissionDecision===null&&r.probability===null&&Array.isArray(r.actions)&&r.actions.length===0;
 function adapter({effects,assumptions,protectedKeys,budget}){
  const unknown=[...new Set(effects.flatMap(e=>[...deps(e)]))].filter(k=>!Object.hasOwn(assumptions,k)).sort(),total=2**unknown.length;
  const protectedUnknown=unknown.filter(k=>protectedKeys.includes(k));
  const hold=()=>({id:"nara-inquiry-v59",schema:1,status:"budget_hold",unknown,protectedUnknown,baseAmbiguity:null,examinedCompletions:0,ranked:[],bestKeys:[],question:null,hypothetical:true,probability:null,liveFactEstablished:false,assumptionsChanged:false,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null});
  // Reserve both the V62 independent enumeration and its standalone V58 enumeration.
  // Remaining capacity goes to the V59 inquiry (including its own base enumeration).
  if(unknown.length>8||budget<3*total)return hold();
  const localBudget=Math.min(256,budget-2*total);
  const r=integrated({effects:[...effects],assumptions:{...assumptions},protectedKeys:[...protectedKeys],maxChanges:0,budget:localBudget});
  if(!safe(r)||r.id!=="nara-integrated-reasoner-v62"||r.status!=="consistent_conditional_review"||r.hypothetical!==true||r.oppositeEstablished!==false||r.possibleCompletions!==total||r.uncertainty?.examined!==total||r.uncertainty?.complete!==true||!Array.isArray(r.proofs)||r.proofs.length!==effects.length||r.comparison?.candidate!==null)fail();
  const q=r.inquiry;
  if(!safe(q)||q.id!=="nara-inquiry-v59"||q.hypothetical!==true||q.assumptionsChanged!==false||JSON.stringify(q.unknown)!==JSON.stringify(unknown)||JSON.stringify(q.protectedUnknown)!==JSON.stringify(protectedUnknown)||!Number.isInteger(q.examinedCompletions)||q.examinedCompletions<total||q.examinedCompletions>localBudget)fail();
  const cost=2*total+q.examinedCompletions;
  if(cost>budget)fail();
  return {...q,examinedCompletions:cost};
 }
 const start=createConsistentInquiry({model,inquire:adapter,clock});
 return config=>{
  const s=start(config);
  const convert=r=>{
   if(!safe(r)||r.id!=="nara-consistent-inquiry-v61"||r.hypothetical!==true||!Number.isInteger(r.examinedCompletions)||r.examinedCompletions<0||!Number.isInteger(r.remainingBudget)||r.remainingBudget<0||r.examinedCompletions+r.remainingBudget>config.budget)fail();
   return {...r,id:"nara-coordinated-inquiry-v63",countingUnit:"enumerated_boolean_assignments_in_v62_v58_v59",totalComputeCostKnown:false,comparisonMaxChanges:0};
  };
  return {initial:convert(s.initial),dispatch:request=>convert(s.dispatch(request))};
 };
}
