/** V19: immutable historical reflection; no customer messages, runtime or self-training. */
export function buildReflection(a,s,p) {
 const r=a?.report;
 const fail=()=>{throw Error("V19_INCONSISTENT_EVIDENCE")};
 if(r?.id!=="nara-evaluation-v15"||s?.id!=="nara-v16-executed-diagnostic"||s.schema!==1||s.total!==1000||!Array.isArray(r.reviewQueue)||r.reviewQueue.length!==1000||!Array.isArray(r.categories)||r.categories.length!==50||new Set(r.categories.map(c=>c.id)).size!==50||s.sourceBlobSha!==r.provenance?.composer?.blobSha||s.priorBlobSha!==r.provenance?.v13?.blobSha||s.productionApproved!==false||s.independentCertified!==0||s.lost!==0||s.negativePassed!==s.negativeTotal||s.negativeTotal!==r.diagnostics?.negativeTotal||s.productionBoundaryPassed!==1000||r.release?.productionWrite!==false||r.release?.automaticPromotion!==false||!["audit","special"].every(k=>/^[a-f0-9]{40}$/.test(p?.[k]?.sha??"")))fail();
 const mapping={candidate_requires_independent_review:"candidate_review",pending_source_review:"source_review",pending_knowledge_or_scope_review:"knowledge_scope_review",editorial_deferred:"ambiguity_review",blocked_by_existing_guards:"guard_review_no_override"};
 const validPriority=new Set(["scope_review","candidate_review","source_review","source_drift_review","knowledge_or_scope_review","ambiguity_review","guard_review_no_override"]);
 const ids=new Set(),groups=new Map(r.categories.map(c=>[c.id,{id:c.id,before:0,after:0,total:0,open:0,guard:0,drift:0,ambiguity:0}]));
 const added=new Set(s.addedIds??[]);
 if(!Array.isArray(s.addedIds)||added.size!==s.addedIds.length||added.size!==s.added||!Number.isInteger(s.added)||!Number.isInteger(s.before)||!Number.isInteger(s.after)||s.after!==s.before+s.added)fail();
 const rows=[];
 for(const q of r.reviewQueue){
   const g=groups.get(q.categoryId),original=Object.hasOwn(mapping,q.status)?mapping[q.status]:null;
   if(!g||!Number.isInteger(q.id)||ids.has(q.id)||!original||!validPriority.has(q.priority))fail();
   ids.add(q.id);g.total++;
   const before=original==="candidate_review",recovered=added.has(q.id);
   if(recovered&&before)fail();
   const candidate=before||recovered;
   let lane=candidate?(before&&q.priority==="scope_review"?"scope_review":"candidate_review"):original==="guard_review_no_override"?original:original==="ambiguity_review"?original:q.priority==="source_drift_review"?"source_drift_review":original;
   if(original==="guard_review_no_override"&&recovered)fail();
   g.before+=+before;g.after+=+candidate;g.open+=+!candidate;g.guard+=+(lane==="guard_review_no_override");g.drift+=+(lane==="source_drift_review");g.ambiguity+=+(lane==="ambiguity_review");
   rows.push({id:q.id,categoryId:q.categoryId,transition:recovered?"new_candidate":before?"candidate_retained":"unresolved_retained",lane});
 }
 if([...added].some(id=>!ids.has(id))||[...groups.values()].some(g=>g.total!==20)||rows.filter(x=>x.transition==="candidate_retained").length!==s.before||rows.filter(x=>x.transition!=="unresolved_retained").length!==s.after||s.before!==r.counts?.previews||[...groups.values()].filter(g=>g.before>0).length!==s.categoriesBefore||[...groups.values()].filter(g=>g.after>0).length!==s.categoriesAfter)fail();
 const lanes={};for(const x of rows)lanes[x.lane]=(lanes[x.lane]??0)+1;
 const categories=[...groups.values()].sort((a,b)=>b.open-a.open||b.drift-a.drift||a.id-b.id);
 return {id:"nara-reflective-memory-v19",schema:1,scope:"historical_offline_diagnostics",provenance:p,summary:{total:rows.length,candidatesBefore:s.before,candidatesAfter:s.after,newCandidates:s.added,unresolvedRetained:1000-s.after,independentCertified:0,categoriesWithNoCandidate:categories.filter(g=>g.after===0).length},lanes,categories,rows,limitations:{repeatedUnresolvedIsNotRepeatedError:true,liveVerified:false,v18BankExecuted:false,automaticLearning:false,productionApproved:false,actions:[],subjectiveConsciousness:"not_demonstrated"}};
}
