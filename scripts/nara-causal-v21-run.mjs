import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from './lib/nara-causal-v21.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root));
const files={v9:'docs/nara/reasoning-v9-candidate.json',composer:'docs/nara/answers-v11-candidate.json',index:'docs/nara/v12-index-comparison.json'},d={},provenance={};
for(const [k,path] of Object.entries(files)){const b=load(path);d[k]=JSON.parse(b);provenance[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const model=buildCausalModel(RELATIONS,d.v9,d.composer,d.index,provenance.composer.sha);
const scenarios=[{licenseAvailable:false},{entryWithoutValidatedPresence:true,connectionFailed:true},{bulkOffboarding:true,openShift:true},{pocketAssigned:true,employeeRole:true}];
const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});const report={model,provenance,scenarios:scenarios.map(x=>simulateCausal(model,x))};writeFileSync(new URL('nara-causal-v21.json',dir),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({relations:model.edges.length,inputs:model.inputs.length,scenarios:report.scenarios},null,2));
