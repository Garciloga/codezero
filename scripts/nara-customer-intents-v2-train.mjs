#!/usr/bin/env node
/**
 * Offline experiment. Trains only topic labels from the 1000 public synthetic
 * customer questions. Never modifies Nara runtime, site content, model weights
 * currently in production, Supabase or Vercel.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {buildCharacterCandidate} from './lib/nara-customer-intents-v2.mjs';
const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const candidate=buildCharacterCandidate(bank);
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
const output=new URL('nara-customer-intents-character-v2.json',cache);
writeFileSync(output,JSON.stringify(candidate,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
 questions:bank.cases.length,categories:bank.categories.length,
 heldOut: candidate.validation.heldOut,correct: candidate.validation.correct,
 accuracy:candidate.validation.accuracy,
 improvementVersusPrior: candidate.validation.correct-57,
 sourceSha256:candidate.sourceSha256,
 artifact:'.cache/nara-customer-intents-character-v2.json',
 runtimeIntegrated:false,productionApproved:false
},null,2));
