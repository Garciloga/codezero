import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeAliases} from '../scripts/lib/nara-specialist-v16.mjs';
const load=p=>JSON.parse(readFileSync(new URL('../docs/nara/'+p,import.meta.url),'utf8'));
const base=load('v13-editorial-paraphrases.json'),special=load('v16-specialized-aliases.json'),sha=base.candidateBlobSha;
test('specialist batch source binding and unique IDs',()=>{assert.equal(mergeAliases(base,special,sha).entries.length,65);assert.throws(()=>mergeAliases(base,{...special,candidateBlobSha:'0'.repeat(40)},sha));assert.throws(()=>mergeAliases(base,{...special,entries:[base.entries[0]]},sha));});
