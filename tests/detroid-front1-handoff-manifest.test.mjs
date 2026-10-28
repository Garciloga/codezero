import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {buildHandoffManifest,generateFromGit,MANIFEST_PATH} from '../scripts/detroid-front1-handoff-manifest.mjs';
import {validateHandoffManifest} from '../scripts/detroid-front1-handoff-check.mjs';

const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40),D='d'.repeat(40),E='e'.repeat(40);
const pins={source:A,destination:B,base:C,generatedAt:'2026-10-27'};

function repo(){
 const dir=mkdtempSync(join(tmpdir(),'handoff-gen-'));
 const g=(...a)=>execFileSync('git',['-C',dir,...a],{encoding:'utf8'}).trim();
 g('init','-q','-b','detroid');g('config','user.email','t@t');g('config','user.name','t');
 const put=(p,c)=>{mkdirSync(dirname(join(dir,p)),{recursive:true});writeFileSync(join(dir,p),c);};
 const commit=m=>{g('add','-A');g('commit','-qm',m);return g('rev-parse','HEAD');};
 return {dir,g,put,commit,done:()=>rmSync(dir,{recursive:true,force:true})};
}

test('classifies same, missing and different blobs deterministically regardless of input order',()=>{
 const changes=[{path:'lib/z.ts',sourceBlob:D,destinationBlob:E},{path:'lib/a.ts',sourceBlob:D,destinationBlob:D},{path:'tests/x.test.mjs',sourceBlob:E,destinationBlob:null}];
 const one=buildHandoffManifest({...pins,changes});
 const two=buildHandoffManifest({...pins,changes:[...changes].reverse()});
 assert.equal(JSON.stringify(one),JSON.stringify(two));
 assert.deepEqual(one.unchanged,['lib/a.ts']);
 assert.equal(one.missing[0].action,'IMPORT_TEST_AFTER_REVIEW');
 assert.equal(one.different[0].destination,E);
 assert.equal(one.status,'REVIEW_REQUIRED');assert.equal(one.proof.readyToMerge,false);
 validateHandoffManifest(one);
});

test('keeps reviewed actions and flags changed source blobs for re-review without stacking notes',()=>{
 const previous={missing:[{path:'lib/m.ts',from:D,action:'IMPORT_WITH_PRIVACY_REVIEW',reason:'Original note.'}],different:[],guardrails:['keep me']};
 const same=buildHandoffManifest({...pins,previous,changes:[{path:'lib/m.ts',sourceBlob:D,destinationBlob:null}]});
 assert.equal(same.missing[0].reason,'Original note.');assert.deepEqual(same.proof.rereview,[]);
 assert.deepEqual(same.guardrails,['keep me']);
 const moved=buildHandoffManifest({...pins,previous,changes:[{path:'lib/m.ts',sourceBlob:E,destinationBlob:null}]});
 assert.equal(moved.missing[0].action,'IMPORT_WITH_PRIVACY_REVIEW');
 assert.match(moved.missing[0].reason,/re-review required\. Previous note: Original note\.$/);
 assert.deepEqual(moved.proof.rereview,['lib/m.ts']);
 const again=buildHandoffManifest({...pins,previous:moved,changes:[{path:'lib/m.ts',sourceBlob:A,destinationBlob:null}]});
 assert.equal((again.missing[0].reason.match(/Previous note:/g)||[]).length,1);
 assert.match(again.missing[0].reason,/Original note\.$/);
});

test('a kind change discards the stale action instead of inheriting it',()=>{
 const previous={missing:[{path:'lib/m.ts',from:D,action:'IMPORT_X',reason:'r'}],different:[]};
 const m=buildHandoffManifest({...pins,previous,changes:[{path:'lib/m.ts',sourceBlob:D,destinationBlob:E}]});
 assert.equal(m.different[0].action,'RECONCILE_AFTER_REVIEW');
});

test('rejects deletions, duplicates, bad SHAs, empty sets and bad dates',()=>{
 const bad=[
  {...pins,changes:[{path:'lib/a.ts',sourceBlob:null,destinationBlob:D}]},
  {...pins,changes:[{path:'lib/a.ts',sourceBlob:D,destinationBlob:null},{path:'lib/a.ts',sourceBlob:D,destinationBlob:null}]},
  {...pins,source:'nope',changes:[{path:'lib/a.ts',sourceBlob:D,destinationBlob:null}]},
  {...pins,changes:[{path:'lib/a.ts',sourceBlob:D,destinationBlob:'zz'}]},
  {...pins,changes:[]},
  {...pins,generatedAt:'today',changes:[{path:'lib/a.ts',sourceBlob:D,destinationBlob:null}]},
  {...pins,changes:[{path:'../etc/passwd',sourceBlob:D,destinationBlob:null}]},
 ];
 for(const input of bad)assert.throws(()=>buildHandoffManifest(input),/HANDOFF_(GENERATOR|MANIFEST)_INVALID/);
});

test('git wrapper derives the inventory from real trees and is read-only',()=>{
 const r=repo();
 try{
  r.put('lib/keep.ts','1');const base=r.commit('base');
  r.g('checkout','-qb','feat/detroid-chat-06-integracion');r.put('lib/shared.ts','dest');r.put('lib/same.ts','s');const dest=r.commit('dest');
  r.g('checkout','-q','detroid');r.g('checkout','-qb','feat/detroid-chat-01-motor');
  r.put('lib/shared.ts','src');r.put('lib/same.ts','s');r.put('lib/new.ts','n');r.put(MANIFEST_PATH,'{}');const src=r.commit('src');
  const before=r.g('status','--porcelain')+r.g('rev-parse','HEAD');
  const m=generateFromGit({repo:r.dir,sourceRef:src,destinationRef:dest,baseRef:base,previous:null,generatedAt:'2026-10-27'});
  assert.equal(r.g('status','--porcelain')+r.g('rev-parse','HEAD'),before);
  assert.deepEqual(m.unchanged,['lib/same.ts']);
  assert.deepEqual(m.missing.map(x=>[x.path,x.action]),[[MANIFEST_PATH,'PRESERVE_AS_PROVENANCE_ONLY'],['lib/new.ts','IMPORT_AFTER_REVIEW']]);
  assert.deepEqual(m.different.map(x=>x.path),['lib/shared.ts']);
  assert.equal(m.source.commit,src);assert.equal(m.destination.commit,dest);assert.equal(m.base.commit,base);
 }finally{r.done();}
});

test('git wrapper refuses a source that is not built on the pinned base',()=>{
 const r=repo();
 try{
  r.put('a','1');r.commit('root');r.put('b','2');const base=r.commit('base');
  r.g('checkout','-q','HEAD~1');r.g('checkout','-qb','other');r.put('c','3');const src=r.commit('src');
  assert.throws(()=>generateFromGit({repo:r.dir,sourceRef:src,destinationRef:base,baseRef:base,previous:null,generatedAt:'2026-10-27'}),/SOURCE_NOT_ON_BASE/);
 }finally{r.done();}
});

test('the committed manifest validates and keeps certification flags closed',()=>{
 const m=JSON.parse(readFileSync(resolve(import.meta.dirname,'..',MANIFEST_PATH),'utf8'));
 validateHandoffManifest(m);
 assert.equal(m.status,'REVIEW_REQUIRED');assert.equal(m.proof.readyToMerge,false);
});
