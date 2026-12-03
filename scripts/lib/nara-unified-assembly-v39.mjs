/** V39 local offline assembly. No network, database, deployment or authorization. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selfModel} from './nara-self-model-v17.mjs';
import {buildReflection} from './nara-reflection-v19.mjs';
import {planLearning,compareLearning} from './nara-supervised-learning-v20.mjs';
import {RELATIONS,buildCausalModel,simulateCausal} from './nara-causal-v21.mjs';
import {GOALS,createPlanner} from './nara-planning-v22.mjs';
import {createDecisionEngine} from './nara-decision-v23.mjs';
import {CONTEXT_KEYS,createContextMemory} from './nara-context-v25.mjs';
import {createAssociativeMemory} from './nara-associative-v26.mjs';
import {createReflectiveReasoner} from './nara-reflective-reasoning-v27.mjs';
import {createRegulator} from './nara-regulation-v28.mjs';
import {createCorrectionEngine} from './nara-correction-v29.mjs';
import {createAdaptiveReview} from './nara-adaptive-review-v30.mjs';
import {createCompositionalReasoner} from './nara-composition-v31.mjs';
import {createProblemSolver} from './nara-problem-solver-v32.mjs';
import {buildFunctionalIdentity} from './nara-functional-identity-v33.mjs';
import {ENVIRONMENT_GROUPS,createEnvironmentModel} from './nara-environment-v34.mjs';
import {createContinuity} from './nara-continuity-v35.mjs';
import {createGoalAgenda} from './nara-goal-agenda-v36.mjs';
import {createInitiativeEngine} from './nara-initiative-v37.mjs';
import {createInitiativeEvaluator} from './nara-initiative-evaluation-v38.mjs';
import {createUnifiedKernel} from './nara-unified-v39.mjs';

export function assembleOffline({scope='synthetic_V39',ttlMs=1000,question}={}){
 const root=new URL('../../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',integration:'v24-integration-executed.json',adaptive:'v30-adaptive-review-executed.json',solver:'v32-problem-solver-executed.json',reasoning:'reasoning-v9-candidate.json',composer:'answers-v11-candidate.json',index:'v12-index-comparison.json',identity:'v33-identity-executed.json',environment:'v34-environment-executed.json'},art={};
 for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));art[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
 const {audit,special,integration,adaptive:ad,solver,reasoning,composer,index,identity:ir,environment:er}=art;
 const p={audit:{sha:audit.sha},special:{sha:special.sha}},reflection=buildReflection(audit.data,special.data,p);
 const identity=buildFunctionalIdentity(audit.data,special.data,{audit,special,integration,adaptive:ad,solver},selfModel);
 const model=buildCausalModel(RELATIONS,reasoning.data,composer.data,index.data,composer.sha),environment=createEnvironmentModel(composer.data,index.data,model,simulateCausal,ENVIRONMENT_GROUPS,{composer:composer.sha,index:index.sha,reasoning:reasoning.sha});
 const memory=createContextMemory({scope,ttlMs,keys:CONTEXT_KEYS}),continuity=createContinuity(identity,environment,memory),retrieve=createAssociativeMemory(model,GOALS,memory);
 const plan=createPlanner(model,GOALS),ids=GOALS.map(g=>g.id),decide=createDecisionEngine(plan,ids),reflect=createReflectiveReasoner(plan,decide,ids,model.inputs),regulate=createRegulator(plan,decide,reflect,ids,model.inputs),correct=createCorrectionEngine(plan,decide,reflect,createRegulator,ids,model.inputs),adaptive=createAdaptiveReview(correct,compareLearning),compose=createCompositionalReasoner(model,simulateCausal),solve=createProblemSolver(plan,compose,GOALS,model.inputs);
 // V26 expects the V24 decision response contract; this uses the actual V21/V23 engines, not the V24 editorial initializer.
 const decisionAdapter=r=>({id:'nara-cognitive-kernel-v24',kind:'decision',productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,automaticLearning:false,actions:[],result:{decision:decide({goals:r.goals,assumptions:r.assumptions,protectedKeys:r.protectedKeys}),conditionalScenario:simulateCausal(model,r.assumptions)}});
 const propose=createGoalAgenda(reflection,planLearning,ir.data,er.data,{audit:audit.sha,special:special.sha,identity:ir.sha,environment:er.sha}),initiate=createInitiativeEngine(propose,reflection,index.data),evaluator=createInitiativeEvaluator(initiate);
 const handlers={identity,environment,continuity,retrieve,decisionAdapter,reflect,regulate,solve,correct,adaptive,initiate,evaluator,question};
 return {run:createUnifiedKernel(handlers),memory,continuity,reflect,handlers,provenance:Object.fromEntries(Object.entries(art).map(([k,v])=>[k,v.sha]))};
}
