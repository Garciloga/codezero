import {mkdirSync,writeFileSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root));
const v9=JSON.parse(load('docs/nara/reasoning-v9-candidate.json')),b=load('docs/nara/answers-v11-candidate.json'),a=JSON.parse(b),index=JSON.parse(load('docs/nara/v12-index-comparison.json')),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,v9,a,index,sha),plan=createPlanner(model,GOALS);

const examples=[['bulk_import',{licenseAvailable:false}],['bulk_offboarding',{bulkOffboarding:true,openShift:true}],['center_presence',{requireCenterPresence:true}],['provisional_review',{entryWithoutValidatedPresence:true,connectionFailed:true}]];
const report={id:'nara-v22-preview',goals:GOALS.length,relations:model.edges.length,examples:examples.map(([goal,input])=>plan(goal,input)),productionApproved:false};
const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-planning-v22.json',dir),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report,null,2));
