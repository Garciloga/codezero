import {NaraCognitiveCore} from './cognitive-core';
import {validateNeuralSnapshot} from './nara-neural';
import type {NeuralSnapshot,ScientificEvaluationReport,VerifiedSessionContext} from './nara-types';
import frozen from './models/frozen-evaluation.json';
import {safeQuestion} from './conversation-policy.mjs';
const bundle=frozen as {report:ScientificEvaluationReport;snapshots:NeuralSnapshot[]};
export function analyzeOwnerQuestion(question:string,ownerId:string){
 if(!safeQuestion(question)||!ownerId||!bundle.snapshots.every(s=>validateNeuralSnapshot(s).valid)||!bundle.snapshots.some(s=>s.version==='V100'))throw Error('INVALID_QUERY');
 // Isolated computational namespace, never a real tenant or a shared memory context.
 const now=Date.now();
 const session:VerifiedSessionContext={sessionId:'owner-conversation-'+now,userId:ownerId,email:'',orgId:'owner-lab:'+ownerId,role:'owner',issuedAt:now,expiresAt:now+60000,verifiedByServer:true};
 const core=new NaraCognitiveCore(JSON.parse(JSON.stringify(bundle)) as typeof bundle);
 const t=core.processCognitiveQuery(session,question);
 // Trace is diagnostic, not verified evidence. Never emit raw deductions or internal memory.
 return {version:t.version,classification:t.neuralCurrent.predictedClass,language:t.semantic.language,abstained:t.uncertainty.shouldAbstain,contradictions:t.reasoning.contradictionsDetected.length,causalWarnings:t.causal.correlationOnlyWarnings.length,latencyMs:t.totalLatencyMs};
}
