import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from './lib/nara-causal-v21.mjs';
import {ENVIRONMENT_GROUPS,createEnvironmentModel} from './lib/nara-environment-v34.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>{const b=readFileSync(new URL(f,root));return {data:JSON.parse(b),sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}};
const v=load('reasoning-v9-candidate.json'),c=load('answers-v11-candidate.json'),i=load('v12-index-comparison.json'),a=c.data,manifest=i.data,p={composer:c.sha,index:i.sha,reasoning:v.sha};
const model=buildCausalModel(RELATIONS,v.data,a,manifest,c.sha),inspect=createEnvironmentModel(a,manifest,model,simulateCausal,ENVIRONMENT_GROUPS,p);
const overview=inspect({kind:'overview'}),graph=inspect({kind:'relations'}),scenario=inspect({kind:'scenario',assumptions:{licenseAvailable:false,entryWithoutValidatedPresence:true,connectionFailed:true}}),guide=inspect({kind:'guide',id:'cupo-de-licencias'}),group=inspect({kind:'group',id:'workforce'});
if(overview.result.guideCount!==78||overview.result.faqTotal!==392||overview.result.matched!==384||graph.result.rules.length!==12||graph.result.links.length!==3||[overview,graph,scenario].some(r=>r.productionApproved||r.actions.length))throw Error('V34_REGRESSION');console.log(JSON.stringify({id:'nara-v34-environment-demo',overview,graph,scenario},null,2));
