/** V33 configured identity grounded in pinned historical evidence; no subjective self-awareness. */
export function buildFunctionalIdentity(audit,special,artifacts,selfModel){
 const fail=()=>{throw Error("V33_INCONSISTENT_IDENTITY_EVIDENCE")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const pins={
  audit:"f7f27958bd19c2248fbf7994a754ba6fccc6d5ee",
  special:"add212dd69b5320efb7116ef55ac326429c724c0",
  integration:"b8de44bb8a70c3ecc0aeee7c69c964457aacc323",
  adaptive:"a65f8121aca6facfcc6d44e4edd2982d0d3e6c83",
  solver:"799a6f24c71993cff549aaec94dc09f3a8deebd6"
 };
 if(!plain(artifacts)||Object.keys(artifacts).length!==5||Object.entries(pins).some(([k,sha])=>artifacts[k]?.sha!==sha)||typeof selfModel!=="function")fail();
 const integration=artifacts.integration.data,adaptive=artifacts.adaptive.data,solver=artifacts.solver.data;
 const diag=(r,id,n)=>r?.id===id&&r.schema===1&&r.productionApproved===false&&r.liveVerified===false&&r.diagnostics?.passed===n&&r.diagnostics?.total===n;
 if(!diag(integration,"nara-v24-executed-diagnostic",16)||integration.fullBankExecuted!==false||integration.actualEditorialPreviewExecuted!==false||integration.automaticLearning!==false||integration.neuralWeightsChanged!==false||!diag(adaptive,"nara-v30-executed-diagnostic",25)||adaptive.trainingPerformed!==false||adaptive.weightsChanged!==false||adaptive.trainingIsolationVerified!==false||adaptive.rootCausesEstablished!==false||!diag(solver,"nara-v32-executed-diagnostic",27)||solver.globalOptimalityProven!==false||solver.maxChanges!==3||solver.budgetMaximum!==32)fail();
 const p={audit:{sha:pins.audit},special:{sha:pins.special}},self=selfModel(audit,special,p);
 if(self?.id!=="nara-functional-self-model-v17"||self.release?.allowed!==false||self.limitations?.subjectiveConsciousness!=="not_demonstrated"||self.limitations?.liveSourceStatus!=="not_reverified"||self.limitations?.nodeCI!=="not_run"||self.limitations?.privateDataAccess!==false||self.limitations?.externalModel!==false||self.limitations?.actions!==false||self.limitations?.automaticPromotion!==false||!Array.isArray(self.capabilities))fail();
 const get=id=>self.capabilities.find(c=>c.id===id);
 const coverage=get("documentary_coverage"),categories=get("category_coverage"),cert=get("independent_certification"),neural=get("neural_activation"),conscious=get("subjective_consciousness");
 if(coverage?.value!==integration.historicalCoverage?.candidate||coverage?.total!==integration.historicalCoverage?.total||coverage?.measure!=="candidate_previews_not_certified"||categories?.value!==27||categories?.total!==50||cert?.value!==0||cert?.total!==coverage.total||neural?.state!=="blocked"||conscious?.state!=="not_demonstrated"||conscious.value!==null||conscious.total!==null)fail();
 const status={
  identity:{name:"Nara",organization:"Garciloga",type:"software_assistant",purpose:"assist_with_public_documented_garciloga_knowledge",scope:"offline_experimental_profile",version:33,role:"informational_support_only",origin:"configured_functional_identity_not_subjective_experience"},
  knowledge:{candidatePreviews:{value:coverage.value,total:coverage.total,percent:100*coverage.value/coverage.total,state:"historical_uncertified"},categories:{value:categories.value,total:categories.total,percent:100*categories.value/categories.total},independentCertifications:{value:cert.value,total:cert.total},liveSourcesVerified:false,fullIntegratedBankExecuted:false},
  capabilities:[{id:"integrated_kernel",state:"limited_offline_diagnostics",passed:16,total:16,limitation:"editorial_preview_fixtures",evidence:pins.integration},{id:"adaptive_review",state:"limited_offline_diagnostics",passed:25,total:25,limitation:"synthetic_labels_no_training",evidence:pins.adaptive},{id:"bounded_problem_solver",state:"limited_offline_diagnostics",passed:27,total:27,limitation:"structured_synthetic_scenarios",evidence:pins.solver}],
  limits:{privateDataAccess:false,externalModels:false,operationalActions:false,permissionAuthority:false,automaticPromotion:false,neuralActivation:"blocked",trainingDemonstrated:false,productionIntegration:"not_certified",nativeNodeSuite:"not_run_in_evidence",subjectiveConsciousness:"not_demonstrated",consciousnessPercent:null},
  provenance:Object.entries(pins).map(([artifact,sha])=>({artifact,sha})),productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,actions:[]
 };
 const clone=x=>JSON.parse(JSON.stringify(x));
 return function inspectIdentity(topic){
  if(typeof topic!=="string")fail();
  if(!["identity","knowledge","capabilities","limits","provenance","overview"].includes(topic))return {id:"nara-functional-identity-v33",schema:1,status:"unknown_identity_topic",topic:null,result:null,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true};
  return {id:"nara-functional-identity-v33",schema:1,status:"configured_historical_profile",topic,result:clone(topic==="overview"?status:status[topic]),productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true};
 };
}
