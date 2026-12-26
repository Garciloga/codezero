import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from './lib/nara-causal-v21.mjs';
import {GOALS} from './lib/nara-planning-v22.mjs';
import {createCognitiveKernel} from './lib/nara-cognitive-v24.mjs';
import {CONTEXT_KEYS,createContextMemory} from './lib/nara-context-v25.mjs';
import {createAssociativeMemory} from './lib/nara-associative-v26.mjs';
const root=new URL('../',import.meta.url),files={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',composer:'answers-v11-candidate.json',graph:'semantic-v8-candidate.json',index:'v12-index-comparison.json',neural:'neural-intents-v7-candidate.json',learning:'learning-v10-candidate.json',aliases:'v13-editorial-paraphrases.json',specialAliases:'v16-specialized-aliases.json',bank:'customer-questions-1000.json',v9:'reasoning-v9-candidate.json'},d={provenance:{}};
for(const [k,f] of Object.entries(files)){const path='docs/nara/'+f,b=readFileSync(new URL(path,root));d[k]=JSON.parse(b);d.provenance[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const model=buildCausalModel(RELATIONS,d.v9,d.composer,d.index,d.provenance.composer.sha),kernel=createCognitiveKernel(d),memory=createContextMemory({scope:'synthetic_V26',keys:CONTEXT_KEYS}),retrieve=createAssociativeMemory(model,GOALS,memory);
const s=memory.update(memory.empty(1000),2000,0,{licenseAvailable:false,openShift:true,pocketAssigned:true,entryWithoutValidatedPresence:true,connectionFailed:true});
const result=retrieve(s,3000,{goals:['bulk_import','rehire'],assumptions:{},protectedKeys:[]},kernel);
if(result.origins.length!==1||result.excluded.memory!==4||result.result.result.decision.preferred?.key!=='licenseAvailable'||result.productionApproved!==false||result.actions.length)throw Error('V26_INTEGRATION_REGRESSION');
console.log(JSON.stringify(result,null,2));
