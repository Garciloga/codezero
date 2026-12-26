/** V40 historical architecture evidence audit; not independent validation or production approval. */
export const EVIDENCE=[
  {
    "version": 17,
    "file": "NARA_SELF_MODEL_V17.md",
    "sha": "6eb37e8d33cc6ee792d3871b65ed8689038e1c17",
    "count": 12,
    "kind": "documented_count"
  },
  {
    "version": 18,
    "file": "NARA_METACOGNITION_V18.md",
    "sha": "cfe1724321599b2755bb9573605e4a34a43c5d3b",
    "count": 15,
    "kind": "documented_count"
  },
  {
    "version": 19,
    "file": "v19-reflection-executed.json",
    "sha": "535905ca6eeb1cbacb03e82bb0290ccf2b6f61c4",
    "count": 16,
    "kind": "structured_report"
  },
  {
    "version": 20,
    "file": "v20-learning-executed.json",
    "sha": "aee211c8b3a0d4224ad6e0531e9a1de17785a09b",
    "count": 18,
    "kind": "structured_report"
  },
  {
    "version": 21,
    "file": "v21-causal-executed.json",
    "sha": "ce9ac9e7a42854c3ea265b1099ca1648b0aeaab5",
    "count": 24,
    "kind": "structured_report"
  },
  {
    "version": 22,
    "file": "v22-planning-executed.json",
    "sha": "b0d4c481c0772702b60a865b60421c9859e06691",
    "count": 26,
    "kind": "structured_report"
  },
  {
    "version": 23,
    "file": "v23-decision-executed.json",
    "sha": "557863ac05a7dfd60e39f111378641bca2875dc1",
    "count": 23,
    "kind": "structured_report"
  },
  {
    "version": 24,
    "file": "v24-integration-executed.json",
    "sha": "b8de44bb8a70c3ecc0aeee7c69c964457aacc323",
    "count": 16,
    "kind": "structured_report"
  },
  {
    "version": 25,
    "file": "v25-context-executed.json",
    "sha": "01e71078ca2c735e5f8ea56fe4b0010bcac697af",
    "count": 24,
    "kind": "structured_report"
  },
  {
    "version": 26,
    "file": "v26-associative-executed.json",
    "sha": "24121e91e0ae47424c75dd8210a7058d8c96c330",
    "count": 27,
    "kind": "structured_report"
  },
  {
    "version": 27,
    "file": "v27-reflection-executed.json",
    "sha": "77a4b775e89c645dae7dc1eddd95296655356fb0",
    "count": 26,
    "kind": "structured_report"
  },
  {
    "version": 28,
    "file": "v28-regulation-executed.json",
    "sha": "d30e63614df7a1de6ce9d2c4ec337bd37dfe46f7",
    "count": 24,
    "kind": "structured_report"
  },
  {
    "version": 29,
    "file": "v29-correction-executed.json",
    "sha": "b6544eb9a40ec45b0c9e6c038577b15ec11ff302",
    "count": 25,
    "kind": "structured_report"
  },
  {
    "version": 30,
    "file": "v30-adaptive-review-executed.json",
    "sha": "a65f8121aca6facfcc6d44e4edd2982d0d3e6c83",
    "count": 25,
    "kind": "structured_report"
  },
  {
    "version": 31,
    "file": "v31-composition-executed.json",
    "sha": "26d4acb3b826f9e73b9cff4bebbff79b3603e088",
    "count": 26,
    "kind": "structured_report"
  },
  {
    "version": 32,
    "file": "v32-problem-solver-executed.json",
    "sha": "799a6f24c71993cff549aaec94dc09f3a8deebd6",
    "count": 27,
    "kind": "structured_report"
  },
  {
    "version": 33,
    "file": "v33-identity-executed.json",
    "sha": "cdf23670b337bca35c4fa60e81454c96113580d6",
    "count": 26,
    "kind": "structured_report"
  },
  {
    "version": 34,
    "file": "v34-environment-executed.json",
    "sha": "1b7d241694b31d1617b3a1e1cf4f21dee9b4a05d",
    "count": 27,
    "kind": "structured_report"
  },
  {
    "version": 35,
    "file": "v35-continuity-executed.json",
    "sha": "6296ce067f45334a0fb4b8ddff365ad23e6dce6f",
    "count": 28,
    "kind": "structured_report"
  },
  {
    "version": 36,
    "file": "v36-goal-agenda-executed.json",
    "sha": "d20bf02b7d434621a973348fb54474a017d53ed8",
    "count": 27,
    "kind": "structured_report"
  },
  {
    "version": 37,
    "file": "v37-initiative-executed.json",
    "sha": "480dfe931088f1226335a0485501e1ab48fd8bc2",
    "count": 27,
    "kind": "structured_report"
  },
  {
    "version": 38,
    "file": "v38-initiative-evaluation-executed.json",
    "sha": "f3fc1afd0bcc7343d9b48f1b52f8e9b15cebefd7",
    "count": 28,
    "kind": "structured_report"
  },
  {
    "version": 39,
    "file": "v39-unified-executed.json",
    "sha": "4fdd1eba09bbbb36982a20c0b76aa06b820c1136",
    "count": 31,
    "kind": "structured_report"
  }
];
export function auditArchitecture(records){
 const fail=()=>{throw Error("V40_INVALID_EVIDENCE")};
 if(!Array.isArray(records)||records.length!==EVIDENCE.length)fail();
 const map=new Map(records.map(r=>[r.version,r]));
 if(map.size!==records.length)fail();
 for(const e of EVIDENCE){const r=map.get(e.version);if(!r||r.sha!==e.sha||r.kind!==e.kind||r.passed!==e.count||r.total!==e.count||r.productionApproved!==false||r.liveVerified!==false)fail();}
 const count=EVIDENCE.reduce((n,e)=>n+map.get(e.version).passed,0);
 const r24=map.get(24).facts,r30=map.get(30).facts,r33=map.get(33).facts,r34=map.get(34).facts,r35=map.get(35).facts,r39=map.get(39).facts;
 if(r24?.fullBankExecuted!==false||r24.actualEditorialPreviewExecuted!==false||r30?.trainingPerformed!==false||r30.weightsChanged!==false||r30.trainingIsolationVerified!==false||r33?.candidate!==69||r33.total!==1000||r33.categories!==27||r33.categoryTotal!==50||r33.independentCertified!==0||r33.consciousnessPercent!==null||r34?.guides!==78||r34.faqTotal!==392||r34.matched!==384||r34.tenantStateKnown!==false||r35?.persistentStorageDeployed!==false||r35.authenticatedStorage!==false||r39?.fullAssemblyExecuted!==false||r39.fullEditorialPipelineExecuted!==false||r39.fullBankExecuted!==false)fail();
 return {id:"nara-v40-architecture-audit",schema:1,status:"roadmap_documented_release_not_certified",roadmap:{version:40,target:40,percent:100,measure:"version_count_only"},historicalDiagnostics:{passed:count,total:count,versions:records.length,structuredReports:EVIDENCE.filter(e=>e.kind==="structured_report").length,documentedCounts:2,independentCertification:false,rerunInThisAudit:false},knowledge:{candidate:r33.candidate,total:r33.total,candidatePercent:100*r33.candidate/r33.total,categories:r33.categories,categoryTotal:r33.categoryTotal,categoryPercent:100*r33.categories/r33.categoryTotal,independentCertified:r33.independentCertified,guides:r34.guides,faqTotal:r34.faqTotal,matched:r34.matched,unmatched:r34.faqTotal-r34.matched},gates:[{id:"native_assembly_and_suite",state:"not_run_in_evidence"},{id:"full_editorial_bank",state:"not_run_in_evidence"},{id:"current_public_sources",state:"not_reverified"},{id:"independent_certification",state:"not_recorded"},{id:"neural_training_and_holdout",state:"not_demonstrated"},{id:"authenticated_persistence",state:"not_deployed"},{id:"production_release",state:"not_authorized_by_this_audit"}],next:[{id:"V41",task:"execute_native_assembly_and_repair_integration"},{id:"V42",task:"reverify_public_sources_and_run_full_bank"},{id:"V43",task:"expand_evidence_and_independently_certify"},{id:"V44",task:"evaluate_neural_candidate_on_isolated_holdout"},{id:"V45",task:"review_authenticated_persistence_and_release_readiness"}],subjectiveConsciousness:"not_demonstrated",consciousnessPercent:null,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true};
}
