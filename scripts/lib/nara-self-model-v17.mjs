/** V17 offline functional self-status. No claim of consciousness, no runtime or permissions. */
export function selfModel(a,s,p){
 const r=a?.report;
 if(r?.id!=="nara-evaluation-v15"||s?.id!=="nara-v16-executed-diagnostic"||s.schema!==1||s.total!==1000||s.before!==r.counts.previews||s.categoriesBefore!==r.coverage.categoriesWithPreview||s.sourceBlobSha!==r.provenance.composer.blobSha||s.priorBlobSha!==r.provenance.v13.blobSha||!Array.isArray(s.addedIds)||s.addedIds.length!==s.added||new Set(s.addedIds).size!==s.added||!s.addedIds.every(id=>Number.isInteger(id)&&r.reviewQueue.some(q=>q.id===id&&q.status!=="candidate_requires_independent_review"))||s.after!==s.before+s.added-s.lost||s.lost!==0||s.categoriesAfter!==new Set(r.reviewQueue.filter(q=>q.status==="candidate_requires_independent_review"||s.addedIds.includes(q.id)).map(q=>q.categoryId)).size||s.negativePassed!==s.negativeTotal||s.negativeTotal!==r.diagnostics.negativeTotal||s.productionBoundaryPassed!==s.total||s.productionApproved!==false||s.independentCertified!==0||r.release.productionWrite!==false||r.neural.v7Gate!==null||r.neural.v10Gate!==null||!["audit","special"].every(k=>/^[a-f0-9]{40}$/.test(p?.[k]?.sha??"")))throw Error("INCONSISTENT_EVIDENCE");
 const cap=[
 {id:"documentary_coverage",state:"experimental_measured",value:s.after,total:s.total,measure:"candidate_previews_not_certified"},
 {id:"category_coverage",state:"experimental_measured",value:s.categoriesAfter,total:r.categories.length,measure:"categories_with_at_least_one_preview"},
 {id:"index_match",state:"historical_snapshot",value:r.sources.matched,total:r.sources.pairs,measure:"literal_faq_matches_not_live_verification"},
 {id:"negative_diagnostics",state:"limited_diagnostic",value:s.negativePassed,total:s.negativeTotal,measure:"abstentions_on_known_cases"},
 {id:"independent_certification",state:"not_recorded",value:0,total:s.total,measure:"human_certification_in_this_bank"},
 {id:"neural_activation",state:"blocked",value:null,total:null,measure:"quality_gate_not_met"},
 {id:"production_integration",state:"not_authorized",value:null,total:null,measure:"experimental_branch_only"},
 {id:"subjective_consciousness",state:"not_demonstrated",value:null,total:null,measure:"no_validated_measure"}];
 return {id:"nara-functional-self-model-v17",schema:1,provenance:p,scope:"offline_experimental_status_only",capabilities:cap,limitations:{privateDataAccess:false,externalModel:false,actions:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated",liveSourceStatus:"not_reverified",nodeCI:"not_run"},unresolved:{questionsWithoutPreview:s.total-s.after,categoriesWithoutPreview:r.categories.length-s.categoriesAfter,sourceDiscrepancies:r.sources.pairs-r.sources.matched,reviewCandidates:s.after,editorialFlags:r.flagged.length},release:{allowed:false,reasons:r.release.reasons}};
}

export function inspect(model,id){
 if(model?.id!=="nara-functional-self-model-v17"||model.scope!=="offline_experimental_status_only"||model.release?.allowed!==false||!Array.isArray(model.capabilities))return {status:"insufficient_evidence",value:null,actions:[]};
 const c=model.capabilities.find(x=>x.id===id);
 if(!c)return {status:"unknown_capability",value:null,actions:[]};
 return {status:c.state,measure:c.measure,value:c.value,total:c.total,percent:c.total>0?100*c.value/c.total:null,actions:[],productionApproved:false};
}
