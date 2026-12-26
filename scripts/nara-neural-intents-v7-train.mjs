import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {train,valid} from './lib/nara-neural-intents-v7.mjs';
const load=p=>JSON.parse(readFileSync(new URL('../docs/nara/'+p,import.meta.url),'utf8'));
const a=train(load('customer-questions-1000.json'),load('neural-intents-v5-examples.json'),load('neural-intents-v6-hierarchy.json'),load('neural-intents-v7-challenge.json'));if(!valid(a))throw Error('INVALID_ARTIFACT');const dir=new URL('../.cache/',import.meta.url);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-neural-intents-v7.json',dir),JSON.stringify(a)+'\n',{mode:0o600});console.log(JSON.stringify(a.evaluation,null,2));
