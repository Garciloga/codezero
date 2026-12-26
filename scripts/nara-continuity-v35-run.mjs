import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selfModel} from './lib/nara-self-model-v17.mjs';
import {buildFunctionalIdentity} from './lib/nara-functional-identity-v33.mjs';
import {RELATIONS,buildCausalModel,simulateCausal} from './lib/nara-causal-v21.mjs';
import {ENVIRONMENT_GROUPS,createEnvironmentModel} from './lib/nara-environment-v34.mjs';
import {CONTEXT_KEYS,createContextMemory} from './lib/nara-context-v25.mjs';
import {createContinuity} from './lib/nara-continuity-v35.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',integration:'v24-integration-executed.json',adaptive:'v30-adaptive-review-executed.json',solver:'v32-problem-solver-executed.json',reasoning:'reasoning-v9-candidate.json',composer:'answers-v11-candidate.json',index:'v12-index-comparison.json'};
const arts={};for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));arts[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const {audit,special,integration,adaptive,solver,reasoning,composer,index}=arts;
const identity=buildFunctionalIdentity(audit.data,special.data,{audit,special,integration,adaptive,solver},selfModel),model=buildCausalModel(RELATIONS,reasoning.data,composer.data,index.data,composer.sha),env=createEnvironmentModel(composer.data,index.data,model,simulateCausal,ENVIRONMENT_GROUPS,{composer:composer.sha,index:index.sha,reasoning:reasoning.sha});
const m=createContextMemory({scope:'session_V35A',ttlMs:1000,keys:CONTEXT_KEYS}),other=createContextMemory({scope:'session_V35B',ttlMs:1000,keys:CONTEXT_KEYS}),c=createContinuity(identity,env,m);
const s0=m.empty(100),s1=m.update(s0,200,0,{licenseAvailable:false,openShift:true}),s2=m.update(s1,300,1,{licenseAvailable:true,openShift:null,pocketAssigned:true}),s3=m.update(s2,400,2,{licenseAvailable:true});
const a=c.serialize(s1,250),b=c.serialize(s2,350),d=c.serialize(s3,450),view=c.inspect(b,350,2),delta=c.compare(a,b,350,2),refresh=c.compare(b,d,450,3);
if(view.lineage.continuityVersion!==35||delta.corrected.join()!=='licenseAvailable'||delta.removed.join()!=='openShift'||delta.added.join()!=='pocketAssigned'||refresh.refreshed.join()!=='licenseAvailable'||view.productionApproved||view.actions.length)throw Error('V35_REGRESSION');console.log(JSON.stringify({id:'nara-v35-continuity-demo',synthetic:true,view,delta,refresh},null,2));
