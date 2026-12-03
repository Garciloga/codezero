import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {train,valid} from './lib/nara-neural-intents-v3.mjs';
const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const candidate=train(bank);if(!valid(candidate))throw Error('INVALID_MODEL');
const dir=new URL('../.cache/',import.meta.url);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-neural-intents-v3.json',dir),JSON.stringify(candidate)+'\n',{mode:0o600});console.log(JSON.stringify(candidate.evaluation,null,2));
