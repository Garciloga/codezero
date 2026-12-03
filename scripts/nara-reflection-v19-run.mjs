import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from './lib/nara-reflection-v19.mjs';
const root=new URL('../',import.meta.url),paths={audit:'docs/nara/evaluation-v15-report.json',special:'docs/nara/v16-specialized-executed.json'},d={},p={};
for(const [k,path] of Object.entries(paths)){const b=readFileSync(new URL(path,root));d[k]=JSON.parse(b);p[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const model=buildReflection(d.audit,d.special,p),dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-reflection-v19.json',dir),JSON.stringify(model,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({summary:model.summary,lanes:model.lanes,limitations:model.limitations},null,2));
