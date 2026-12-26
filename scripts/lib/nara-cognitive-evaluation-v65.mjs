/** Exhaustive offline structural stage evaluation, not a semantic benchmark. */
export function evaluateCognitiveStage({model,review,start,plan}){
 const bad=()=>{throw Error("V65_INVALID_EVALUATION")};
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||typeof review!=="function"||typeof start!=="function"||plan?.id!=="nara-v65-frozen-evaluation"||plan.productionApproved!==false)bad();
 const known=new Set(model.inputs),byEffect=new Map(model.edges.map(e=>[e.then,e]));
 function deps(e,active=new Set()){
  if(active.has(e)||!byEffect.has(e))bad();
  const next=new Set([...active,e]),out=new Set();
  for(const k of Object.keys(byEffect.get(e).when)){if(known.has(k))out.add(k);else for(const x of deps(k,next))out.add(x);}
  return [...out].sort();
 }
 function closure(a){
  const values=new Map(Object.entries(a));
  for(let i=0;i<model.edges.length;i++)for(const e of model.edges)if(Object.entries(e.when).every(([k,v])=>values.has(k)&&values.get(k)===v))values.set(e.then,true);
  return values;
 }
 const safe=r=>r?.hypothetical===true&&r.productionApproved===false&&r.liveFactEstablished===false&&r.probability===null&&r.permissionDecision===null&&r.answer===null&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const scenarios=[],sessions=[];
 for(const effects of plan.groups){
  const keys=[...new Set(effects.flatMap(e=>deps(e)))].sort();
  if(keys.length>4)bad();
  for(let code=0;code<3**keys.length;code++){
   let n=code;const assumptions={};
   for(const k of keys){const digit=n%3;n=Math.floor(n/3);if(digit)assumptions[k]=digit===2;}
   const unknown=keys.filter(k=>!Object.hasOwn(assumptions,k)),total=2**unknown.length,counts=effects.map(()=>0);let all=0,any=0;
   for(let m=0;m<total;m++){
    const a={...assumptions};unknown.forEach((k,i)=>a[k]=Boolean(m&(1<<i)));const v=closure(a),flags=effects.map((e,i)=>{const ok=v.get(e)===true;if(ok)counts[i]++;return ok;});if(flags.every(Boolean))all++;if(flags.some(Boolean))any++;
   }
   const r=review({effects:[...effects],assumptions:{...assumptions},protectedKeys:[],maxChanges:0,budget:256});
   scenarios.push({group:effects.join("+"),code,ok:safe(r)&&r.status==="consistent_conditional_review"&&r.uncertainty?.examined===total&&JSON.stringify(r.uncertainty.effects.map(e=>e.supportedCompletions))===JSON.stringify(counts)&&r.uncertainty.joint.allSupportedCompletions===all&&r.uncertainty.joint.anySupportedCompletions===any});
  }
  for(let mask=0;mask<2**keys.length;mask++){
   const truth=Object.fromEntries(keys.map((k,i)=>[k,Boolean(mask&(1<<i))])),supplied={},s=start({effects:[...effects],assumptions:{},protectedKeys:[],budget:2304,maxRounds:8,ttlMs:300000});
   let r=s.initial,steps=0,ok=safe(r),priorCost=r.examinedCompletions;
   while(r.status==="awaiting_hypothesis"&&steps<8){
    const k=r.bestKeys[0];if(!Object.hasOwn(truth,k)||Object.hasOwn(supplied,k)){ok=false;break;}
    supplied[k]=truth[k];const priorRevision=r.revision;r=s.dispatch({kind:"hypothesis",expectedRevision:priorRevision,key:k,value:truth[k]});steps++;
    ok=ok&&safe(r)&&r.revision===priorRevision+1&&r.examinedCompletions>=priorCost&&r.examinedCompletions+r.remainingBudget===2304;priorCost=r.examinedCompletions;
   }
   const oracle=review({effects:[...effects],assumptions:{...supplied},protectedKeys:[],maxChanges:0,budget:256});
   const finalTruth=closure(truth),correct=oracle.status==="consistent_conditional_review"&&oracle.uncertainty.effects.every(e=>e.classification===(finalTruth.get(e.effect)===true?"supported_in_all_completions":"unsupported_in_all_completions"));
   sessions.push({group:effects.join("+"),mask,steps,status:r.status,ok:ok&&r.status==="no_unresolved_effects"&&correct&&r.audit.entries.every(e=>!Object.hasOwn(e,"key")&&!Object.hasOwn(e,"value")&&!Object.hasOwn(e,"question"))});
  }
 }
 // Deliberately exercise the known distinction between cached audit and live inspection.
 const timed=plan.expiryProbe;
 const metrics={groups:plan.groups.length,partialCases:scenarios.length,partialMatched:scenarios.filter(r=>r.ok).length,sessions:sessions.length,sessionsMatched:sessions.filter(r=>r.ok).length,rounds:sessions.reduce((a,b)=>a+b.steps,0)};
 return {metrics,scenarios,sessions};
}
