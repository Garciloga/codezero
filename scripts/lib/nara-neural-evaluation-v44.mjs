/** V44 frozen offline ranking diagnostic. No training or gate activation. */
export function evaluateFrozen(a,b,d,prior,h,valid,makePredictor){
 const fail=()=>{throw Error("V44_INVALID_EVIDENCE")};
 if(!valid(a)||a.gate!==null||b?.id!=="garciloga-controlled-learning-v10"||b.parentId!==a.id||b.gate!==null||b.model?.hidden!==12||b.model?.features!==8||b.model?.weights?.length!==120||!b.model.weights.every(Number.isFinite)||b.support?.length!==989||[a,b].some(x=>x.restrictions?.productionApproved!==false||x.restrictions?.runtimeIntegrated!==false||x.restrictions?.factualAnswers!==false)||d?.id!=="nara-v44-frozen-author-diagnostic-001"||d.schema!==1||d.notTrainingData!==true||d.independentHumanLabels!==false||d.productionApproved!==false||d.positives?.length!==50||d.negatives?.length!==15||d.threshold?.t!==0.4||d.threshold.margin!==0.15||d.threshold.minAccepted!==10||d.threshold.minPrecision!==0.9)fail();
 const all=[...d.positives,...d.negatives],ids=new Set(all.map(x=>x.id)),cat=new Set(d.positives.map(x=>x.categoryId));if(ids.size!==65||cat.size!==50||!d.positives.every(x=>Number.isInteger(x.categoryId)&&x.categoryId>=1&&x.categoryId<=50)||!all.every(x=>typeof x.question==="string"&&x.question.length>0&&x.question.length<=280))fail();
 const known=new Set([...a.support,...b.support,...prior].flatMap(r=>[h.normalize(r.question),h.canonical(r.question)])),seen=new Set(),overlap=[];
 for(const x of all){const n=h.normalize(x.question),c=h.canonical(x.question);if(!n||!c||seen.has(n)||seen.has(c)||known.has(n)||known.has(c))overlap.push(x.id);seen.add(n);seen.add(c);}
 if(overlap.length)throw Error("V44_EXACT_OVERLAP:"+overlap.join(","));
 const modes=[];
 for(const [name,m,support,blend] of [["v7_baseline",a.model,a.support,0],["v7_neural",a.model,a.support,1],["v10_baseline",b.model,b.support,0],["v10_neural",b.model,b.support,1]]){
  const idx=h.buildIndex(support,a.labels,a.groups,a.map);
  const positives=d.positives.map(x=>{const r=h.featureRows(idx,x.question),p=h.forward(m,r.f,blend,a.config.scale).p,k=h.rank(p),ok=h.accepted(r,p,d.threshold.t,d.threshold.margin);return {id:x.id,expected:x.categoryId,predicted:k[0]+1,top3:k.slice(0,3).map(i=>i+1),score:p[k[0]],wouldAccept:ok};});
  const negatives=d.negatives.map(x=>{const r=h.featureRows(idx,x.question),p=h.forward(m,r.f,blend,a.config.scale).p,k=h.rank(p);return {id:x.id,kind:x.kind,predicted:k[0]+1,score:p[k[0]],wouldAccept:h.accepted(r,p,d.threshold.t,d.threshold.margin)};});
  const correct=positives.filter(x=>x.predicted===x.expected).length,top3=positives.filter(x=>x.top3.includes(x.expected)).length,accepted=positives.filter(x=>x.wouldAccept),acceptedCorrect=accepted.filter(x=>x.predicted===x.expected).length,negativeAccepted=negatives.filter(x=>x.wouldAccept).length;
  modes.push({name,correct,top3,total:50,accepted:accepted.length,acceptedCorrect,precision:accepted.length?acceptedCorrect/accepted.length:null,negativeAccepted,negativeTotal:15,passesDiagnosticThreshold:accepted.length>=10&&acceptedCorrect/accepted.length>=0.9&&negativeAccepted===0,positives,negatives});
 }
 const runtime=makePredictor(a),gateAbstained=all.filter(x=>runtime(x.question).status==="insufficient_evidence").length;
 return {id:"nara-v44-neural-diagnostic",schema:1,positiveTotal:50,negativeTotal:15,exactOrCanonicalOverlap:0,knownRowsChecked:prior.length+a.support.length+b.support.length,independentHumanLabels:false,semanticIsolationVerified:false,threshold:{...d.threshold},modes,gateAbstained,gateTotal:65,v10GateActive:false,weightsChanged:false,trainingPerformed:false,decision:"retain_disabled_neural_gate",productionApproved:false,actions:[],subjectiveConsciousness:"not_demonstrated"};
}
