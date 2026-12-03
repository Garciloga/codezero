import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {extract,build,evaluate} from './lib/nara-semantic-v8.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root),'utf8');
const paths=['admin','employee','leaders','learning','careers'].map(n=>'lib/usage-guides/'+n+'.ts');const guides=paths.flatMap(p=>{const s=load(p),bytes=Buffer.from(s);const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');return extract(s,p,sha);});const design=JSON.parse(load('docs/nara/semantic-v8-graph-design.json')),bank=JSON.parse(load('docs/nara/usage-guide-questions.json'));const a=build(guides,design);const e=evaluate(a,bank,design);const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-semantic-v8.json',dir),JSON.stringify({...a,evaluation:e},null,2)+'\n');console.log(JSON.stringify(e,null,2));
