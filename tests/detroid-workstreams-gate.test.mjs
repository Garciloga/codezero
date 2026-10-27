import test from 'node:test';
import assert from 'node:assert/strict';
import {WORKSTREAMS,assessWorkstreams} from '../scripts/detroid-workstreams-gate.mjs';

const base='a'.repeat(40);
const entry=([id,report])=>({id,head:id.repeat(5),mergeBase:base,commits:1,
 files:['docs/detroid/chat-workstreams/'+report,'lib/detroid/workstream-'+id+'.ts'],reportPresent:true});
const snapshot=()=>({base,entries:WORKSTREAMS.map(entry)});

test('identical branch heads do not count as integrated source code',()=>{
 const s=snapshot();s.entries[0].commits=0;s.entries[0].files=[];s.entries[0].reportPresent=false;
 const result=assessWorkstreams(s);
 assert.equal(result.status,'BLOCKED');
 assert.ok(result.issues.some(x=>x.kind==='NO_SOURCE_COMMITS'));
 assert.equal(result.certified,false);
});
test('missing source branch and report block reconciliation',()=>{
 const s=snapshot();s.entries=s.entries.filter(x=>x.id!=='04-corporativo');
 s.entries[0].reportPresent=false;
 const result=assessWorkstreams(s);
 assert.ok(result.issues.some(x=>x.kind==='MISSING_BRANCH'&&x.id==='04-corporativo'));
 assert.ok(result.issues.some(x=>x.kind==='MISSING_SOURCE_REPORT'));
 assert.equal(result.readyForPr262,false);
});
test('same modified implementation file from two workstreams requires explicit conflict review',()=>{
 const s=snapshot();s.entries[1].files.push('lib/detroid/workstream-01-motor.ts');
 const result=assessWorkstreams(s);
 assert.ok(result.issues.some(x=>x.kind==='FILE_OVERLAP'&&x.owners.length===2));
 assert.equal(result.canStartControlledReconciliation,false);
});
test('main, migrations, route and config changes cannot silently pass',()=>{
 const s=snapshot();s.entries[3].files.push('supabase/migrations/20261026_detroid.sql');
 const result=assessWorkstreams(s);
 assert.ok(result.issues.some(x=>x.kind==='SENSITIVE_CHANGE_REVIEW'));
 assert.equal(result.status,'BLOCKED');
});
test('diverged base and documentation-only branch are blocked',()=>{
 const s=snapshot();s.entries[2].mergeBase='b'.repeat(40);
 s.entries[4].files=['docs/detroid/chat-workstreams/05-experiencia.md'];
 const result=assessWorkstreams(s);
 assert.ok(result.issues.some(x=>x.kind==='DIVERGED_FROM_DETROID_BASE'));
 assert.ok(result.issues.some(x=>x.kind==='NO_IMPLEMENTATION_DIFF'));
});
test('clean independent workstreams permit review, not certification',()=>{
 const result=assessWorkstreams(snapshot());
 assert.equal(result.status,'REVIEW_REQUIRED');
 assert.equal(result.canStartControlledReconciliation,true);
 assert.equal(result.tests,'NOT_RUN');
 assert.equal(result.certified,false);
 assert.equal(result.readyForPr262,false);
});
