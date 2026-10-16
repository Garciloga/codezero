import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const code=ts.transpileModule(readFileSync(new URL('../lib/training-form-integrity.ts',import.meta.url),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const module={exports:{}};
new Function('module','exports',code)(module,module.exports);
const {hasUnambiguousTrainingScalars}=module.exports;
test('valid learner, manager and multi-unit actions stay accepted',()=>{
 for(const action of ['submit','diploma','position','weekly_assign','reinforce','profile']) {
  const f=new FormData();f.set('action',action);f.set('organization_id','');f.set('due_at','2026-10-20');
  if(action==='reinforce'){f.append('units','common-communication');f.append('units','weekly-faro-1');}
  assert.equal(hasUnambiguousTrainingScalars(f),true,action);
 }
});
test('missing or ambiguous action and other scalar fields fail closed',()=>{
 const empty=new FormData();assert.equal(hasUnambiguousTrainingScalars(empty),false);
 for(const key of ['action','organization_id','activity','request_id','route','user_id','due_at','position','version','draft','assistance','reevaluation_of']) {
  const form=new FormData();form.append('action','submit');
  if(key==='action')form.append('action','profile');
  else{form.append(key,'first');form.append(key,'second');}
  assert.equal(hasUnambiguousTrainingScalars(form),false,key);
 }
});
test('uploaded files cannot be coerced into scalar or multi-select values',()=>{
 for(const key of ['request_id','user_id','units']) {
  const f=new FormData();f.set('action','submit');f.set(key,new Blob(['bad']),'injected.txt');
  assert.equal(hasUnambiguousTrainingScalars(f),false,key);
 }
});
