import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {build,evaluate} from './lib/nara-reasoning-v9.mjs';
const root=new URL('../',import.meta.url),load=p=>readFileSync(new URL(p,root),'utf8');const docs=['admin','employee','leaders'].map(n=>{const path='lib/usage-guides/'+n+'.ts',content=load(path),b=Buffer.from(content),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');return {path,content,sha};});const a=build(docs),e=evaluate(a,JSON.parse(load('docs/nara/reasoning-v9-challenge.json')));const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-reasoning-v9.json',dir),JSON.stringify({...a,evaluation:e},null,2)+'\n');console.log(JSON.stringify(e,null,2));
