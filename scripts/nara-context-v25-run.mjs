import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCognitiveKernel} from './lib/nara-cognitive-v24.mjs';
import {CONTEXT_KEYS,createContextMemory} from './lib/nara-context-v25.mjs';
const root=new URL('../',import.meta.url),files={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',composer:'answers-v11-candidate.json',graph:'semantic-v8-candidate.json',index:'v12-index-comparison.json',neural:'neural-intents-v7-candidate.json',learning:'learning-v10-candidate.json',aliases:'v13-editorial-paraphrases.json',specialAliases:'v16-specialized-aliases.json',bank:'customer-questions-1000.json',v9:'reasoning-v9-candidate.json'},d={provenance:{}};
for(const [k,f] of Object.entries(files)){const path='docs/nara/'+f,b=readFileSync(new URL(path,root));d[k]=JSON.parse(b);d.provenance[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const kernel=createCognitiveKernel(d),m=createContextMemory({scope:'synthetic_session',keys:CONTEXT_KEYS});
const saved=m.update(m.empty(1000),2000,0,{licenseAvailable:false}),restored=m.restore(m.serialize(saved,3000),3000);
const request={goals:['bulk_import','rehire'],assumptions:{},protectedKeys:[]};
const preview=m.decision(restored,3000,request,kernel),conflict=m.decision(restored,3000,{...request,assumptions:{licenseAvailable:true}},kernel);
if(preview.result.result.decision.preferred?.key!=='licenseAvailable'||conflict.status!=='context_conflict_requires_explicit_update'||preview.productionApproved!==false||preview.actions.length)throw Error('V25_INTEGRATION_REGRESSION');
console.log(JSON.stringify({id:'nara-v25-synthetic-integration',preview,conflict,productionApproved:false},null,2));
