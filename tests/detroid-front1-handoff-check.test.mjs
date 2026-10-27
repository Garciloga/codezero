import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspectLocalHandoff,inspectHandoff,validateHandoffManifest} from '../scripts/detroid-front1-handoff-check.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const executable=resolve(here,'../scripts/detroid-front1-handoff-check.mjs');
const sha=()=> 'a'.repeat(40);
function shell(dir,...args){return execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();}
function put(dir,path,content){mkdirSync(dirname(join(dir,path)),{recursive:true});writeFileSync(join(dir,path),content);}
function tree(dir,ref){const text=shell(dir,'ls-tree','-r',ref);return new Map(text.split('\n').filter(Boolean).map(line=>{const match=/blob ([a-f0-9]{40})\t(.*)$/.exec(line);return [match[2],match[1]]}));}
function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'detroid-handoff-'));
 shell(dir,'init','-q','--initial-branch=detroid');
 shell(dir,'config','user.email','qa@example.invalid');shell(dir,'config','user.name','QA');
 put(dir,'src/same.ts','same');put(dir,'src/different.ts','baseline');
 shell(dir,'add','.');shell(dir,'commit','-qm','baseline');
 const base=shell(dir,'rev-parse','HEAD');
 shell(dir,'switch','-qc','feat/detroid-chat-01-motor');
 put(dir,'src/different.ts','new security logic');put(dir,'src/missing.ts','new auth boundary');
 shell(dir,'add','.');shell(dir,'commit','-qm','f1');
 const src=shell(dir,'rev-parse','HEAD');
 const srcTree=tree(dir,src);
 shell(dir,'switch','-q','detroid');shell(dir,'switch','-qc','feat/detroid-chat-06-integracion');
 put(dir,'src/different.ts','old security logic');
 shell(dir,'add','.');shell(dir,'commit','-qm','f6');
 const dst=shell(dir,'rev-parse','HEAD'),dstTree=tree(dir,dst);
 const manifest={schemaVersion:1,kind:'detroid_front1_front6_selective_reconciliation',status:'REVIEW_REQUIRED',
  proof:{readyToMerge:false,changed:3,same:1,missing:1,divergent:1},
  base:{branch:'detroid',commit:base},
  source:{branch:'feat/detroid-chat-01-motor',commit:src},
  destination:{branch:'feat/detroid-chat-06-integracion',commit:dst},
  missing:[{path:'src/missing.ts',from:srcTree.get('src/missing.ts'),action:'IMPORT_AFTER_REVIEW'}],
  different:[{path:'src/different.ts',from:srcTree.get('src/different.ts'),destination:dstTree.get('src/different.ts'),action:'RECONCILE'}],
  unchanged:['src/same.ts']};
 put(dir,'handoff.json',JSON.stringify(manifest));
 return {dir,manifest,base,src,dst};
}
function withRepo(fn){const f=fixture();try{return fn(f)}finally{rmSync(f.dir,{recursive:true,force:true})}}

test('clean local Git trees give review-only status, never a merge or certification',()=>withRepo(({dir,manifest})=>{
 const r=inspectLocalHandoff(manifest,dir);
 assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.verifiedBlobClaims,3);
 assert.deepEqual(r.counts,{total:3,unchanged:1,missing:1,different:1});
 assert.equal(r.certified,false);assert.equal(r.readyForPr262,false);assert.equal(r.canMerge,false);
 assert.equal(r.tests,'NOT_RUN');assert.equal(r.build,'NOT_RUN');
}));
test('advancing source HEAD with unrelated files does not hide or reclassify tracked SHAs',()=>withRepo(({dir,manifest})=>{
 shell(dir,'switch','-q','feat/detroid-chat-01-motor');put(dir,'scripts/new-handoff-check.mjs','// unrelated');
 shell(dir,'add','.');shell(dir,'commit','-qm','new checker');
 const r=inspectLocalHandoff(manifest,dir);
 assert.equal(r.status,'REVIEW_REQUIRED');
 assert.ok(r.notes.some(x=>x.code==='SOURCE_HEAD_MOVED_REVALIDATE_FULL_DIFF'));
 assert.equal(r.verifiedBlobClaims,3);
}));
test('any destination HEAD drift aborts even if all tracked blobs stay identical',()=>withRepo(({dir,manifest})=>{
 put(dir,'UNRELATED.md','new commit in integration branch');shell(dir,'add','.');shell(dir,'commit','-qm','f6 advances');
 const r=inspectLocalHandoff(manifest,dir);
 assert.equal(r.status,'BLOCKED');
 assert.ok(r.issues.some(x=>x.code==='DESTINATION_HEAD_CHANGED'));
}));
test('destination altered tracked blob detects drift in addition to branch HEAD change',()=>withRepo(({dir,manifest})=>{
 put(dir,'src/different.ts','conflicting independent edit');shell(dir,'add','.');shell(dir,'commit','-qm','changed old code');
 const r=inspectLocalHandoff(manifest,dir);
 assert.ok(r.issues.some(x=>x.code==='BLOB_DRIFT'&&x.path==='src/different.ts'));
}));
test('a previously missing file appearing in integration forces remanifest',()=>withRepo(({dir,manifest})=>{
 put(dir,'src/missing.ts','someone imported it');shell(dir,'add','.');shell(dir,'commit','-qm','import part');
 const r=inspectLocalHandoff(manifest,dir);
 assert.ok(r.issues.some(x=>x.code==='BLOB_DRIFT'&&x.path==='src/missing.ts'));
}));
test('source tracked content drift is blocked even if a new source commit exists',()=>withRepo(({dir,manifest})=>{
 shell(dir,'switch','-q','feat/detroid-chat-01-motor');
 put(dir,'src/missing.ts','unauthorized modification');shell(dir,'add','.');shell(dir,'commit','-qm','edited expected source');
 const r=inspectLocalHandoff(manifest,dir);
 assert.ok(r.issues.some(x=>x.code==='BLOB_DRIFT'&&x.path==='src/missing.ts'));
}));
test('re-pointed base ref is blocked even when changed-file inventory is the same',()=>withRepo(({dir,manifest})=>{
 shell(dir,'switch','-q','detroid');put(dir,'BASE.md','base drift');shell(dir,'add','.');shell(dir,'commit','-qm','new detroid head');
 const r=inspectLocalHandoff(manifest,dir);
 assert.ok(r.issues.some(x=>x.code==='BASE_HEAD_CHANGED'));
}));
test('invalid manifests fail closed on traversal, duplications and misleading counts',()=>withRepo(({manifest})=>{
 const clone=()=>structuredClone(manifest);
 const a=clone();a.missing[0].path='../secret';assert.throws(()=>validateHandoffManifest(a),/unsafe path/);
 const trailing=clone();trailing.missing[0].path='src/..';assert.throws(()=>validateHandoffManifest(trailing),/unsafe path/);
 const b=clone();b.unchanged.push('src/missing.ts');b.proof.changed=4;b.proof.same=2;
 assert.throws(()=>validateHandoffManifest(b),/duplicate path/);
 const c=clone();c.proof.changed=999;assert.throws(()=>validateHandoffManifest(c),/manifest totals/);
 const d=clone();d.proof.readyToMerge=true;assert.throws(()=>validateHandoffManifest(d),/certification status/);
}));
test('pure inspector rejects misleading SHA even if maps are otherwise identical',()=>withRepo(({dir,manifest})=>{
 const src=tree(dir,manifest.source.commit),dest=tree(dir,manifest.destination.commit);
 const altered=structuredClone(manifest);altered.different[0].from=sha();
 const r=inspectHandoff(altered,{sourceTree:src,destinationTree:dest,sourceHead:manifest.source.commit,
  destinationHead:manifest.destination.commit,baseHead:manifest.base.commit,
  sourceMergeBase:manifest.base.commit,destinationMergeBase:manifest.base.commit});
 assert.ok(r.issues.some(x=>x.code==='BLOB_DRIFT'&&x.path==='src/different.ts'));
}));
test('CLI returns JSON review-only with exit 0; no ref or index changes',()=>withRepo(({dir})=>{
 const head=shell(dir,'rev-parse','HEAD'),status=shell(dir,'status','--porcelain');
 const out=spawnSync(process.execPath,[executable,'--repo',dir,'--manifest','handoff.json'],{encoding:'utf8'});
 assert.equal(out.status,0,out.stderr);
 const response=JSON.parse(out.stdout);
 assert.equal(response.status,'REVIEW_REQUIRED');assert.equal(response.readyForPr262,false);
 assert.equal(shell(dir,'rev-parse','HEAD'),head);assert.equal(shell(dir,'status','--porcelain'),status);
}));
test('CLI fails closed (exit 2) when HEAD changed or required refs are missing',()=>withRepo(({dir})=>{
 put(dir,'CHANGED.md','new commit');shell(dir,'add','.');shell(dir,'commit','-qm','integration moved');
 let out=spawnSync(process.execPath,[executable,'--repo',dir,'--manifest','handoff.json'],{encoding:'utf8'});
 assert.equal(out.status,2);assert.equal(JSON.parse(out.stdout).status,'BLOCKED');
 shell(dir,'switch','-q','detroid');shell(dir,'branch','-D','feat/detroid-chat-06-integracion');
 out=spawnSync(process.execPath,[executable,'--repo',dir,'--manifest','handoff.json'],{encoding:'utf8'});
 assert.equal(out.status,2);assert.equal(JSON.parse(out.stdout).status,'BLOCKED');
}));
