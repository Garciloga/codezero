import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {audit} from './lib/nara-evaluation-v15.mjs';
const paths={
  "bank": "docs/nara/customer-questions-1000.json",
  "v12": "docs/nara/orchestrator-v12-evaluation.json",
  "v13": "docs/nara/v13-editorial-evaluation.json",
  "index": "docs/nara/v12-index-comparison.json",
  "composer": "docs/nara/answers-v11-candidate.json",
  "aliases": "docs/nara/v13-editorial-paraphrases.json",
  "v7": "docs/nara/neural-intents-v7-candidate.json",
  "v10": "docs/nara/learning-v10-candidate.json"
};
const root=new URL('../',import.meta.url),input={},provenance={};
for(const [k,path] of Object.entries(paths)){const b=readFileSync(new URL(path,root));input[k]=JSON.parse(b);provenance[k]={path,blobSha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const report=audit(input,provenance);const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-evaluation-v15.json',dir),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({...report,reviewQueue:undefined,categories:undefined},null,2));
