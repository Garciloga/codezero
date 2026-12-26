import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {train} from './lib/nara-neural-intents-v4.mjs';
const b=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const a=train(b);const dir=new URL('../.cache/',import.meta.url);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-neural-intents-v4.json',dir),JSON.stringify(a)+'\n',{mode:0o600});console.log(JSON.stringify(a.evaluation,null,2));
