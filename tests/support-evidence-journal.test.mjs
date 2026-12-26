import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSupportEvidenceJournal,reviewSupportEvidenceJournal,
  SUPPORT_EVIDENCE_GRACE_HOURS,SUPPORT_EVIDENCE_REVIEW_LIMIT} from '../lib/support-evidence-journal.mjs';
const owner='00000000-0000-4000-8000-000000000001';
const id='00000000-0000-4000-8000-000000000002';
const hash='f'.repeat(64);
const path=`${owner}/${id}.webp`;
const today='2026-10-16T16:00:00.000Z';
const record=(changes={})=>({owner_id:owner,evidence_id:id,storage_path:path,sha256:hash,
  created_at:'2026-10-12T10:00:00.000Z',...changes});

test('registry generates only a canonical owner-and-uuid-scoped WebP path',()=>{
 const result=prepareSupportEvidenceJournal(owner.toUpperCase(),id.toUpperCase(),hash.toUpperCase());
 assert.deepEqual(result,{ownerId:owner,evidenceId:id,sha256:hash,storagePath:path});
 assert.ok(Object.isFrozen(result));
});
test('rejects untrusted, traversing, malformed paths and hashes at registration',()=>{
 for(const [a,b,c] of [['../other',id,hash],[owner,'../../etc',hash],[owner,id,'invalid'],
   [owner,id,null],['',id,hash],[owner,id,'a'.repeat(65)]]) {
  assert.throws(()=>prepareSupportEvidenceJournal(a,b,c),/INVALID_EVIDENCE_REGISTRATION/);
 }
});
test('linked ticket evidence can never be classified as orphan',()=>{
 const report=reviewSupportEvidenceJournal([record()],[path],today);
 assert.deepEqual(report,{scanned:1,linked:1,gracePeriod:0,reviewUnlinked:0,pathsForManualReview:[]});
});
test('unlinked recent evidence stays inside 48-hour grace period',()=>{
 assert.equal(SUPPORT_EVIDENCE_GRACE_HOURS,48);
 const report=reviewSupportEvidenceJournal([record({created_at:'2026-10-16T15:00:00.000Z'})],[],today);
 assert.equal(report.gracePeriod,1);assert.equal(report.reviewUnlinked,0);
});
test('old unlinked registration is ONLY a manual-review candidate, not deletion',()=>{
 const report=reviewSupportEvidenceJournal([record()],[],today);
 assert.equal(report.reviewUnlinked,1);assert.deepEqual(report.pathsForManualReview,[path]);
 assert.ok(Object.isFrozen(report));assert.ok(Object.isFrozen(report.pathsForManualReview));
});
test('a candidate becomes linked when a delayed ticket write is subsequently visible',()=>{
 assert.equal(reviewSupportEvidenceJournal([record()],[],today).reviewUnlinked,1);
 assert.equal(reviewSupportEvidenceJournal([record()],[path],today).reviewUnlinked,0);
});
test('invalid journal rows and clock anomalies fail closed',()=>{
 const bad=[record({storage_path:'../other.webp'}),record({owner_id:'foreign'}),
   record({sha256:'bad'}),record({created_at:'2099-01-01T00:00:00.000Z'}),
   record({created_at:'INVALID'}),null];
 for(const row of bad) assert.throws(()=>reviewSupportEvidenceJournal([row],[],today),/INVALID_EVIDENCE_JOURNAL_ROW/);
 assert.throws(()=>reviewSupportEvidenceJournal([record(),record()],[],today),/INVALID_EVIDENCE_JOURNAL_ROW/);
 assert.throws(()=>reviewSupportEvidenceJournal([],[],'yesterday'),/INVALID_REVIEW_TIME/);
});
test('bounded reports reject excess inputs or invalid references',()=>{
 assert.equal(SUPPORT_EVIDENCE_REVIEW_LIMIT,100);
 assert.throws(()=>reviewSupportEvidenceJournal(new Array(101).fill(record()),[],today),/INVALID_EVIDENCE_BATCH/);
 assert.throws(()=>reviewSupportEvidenceJournal([],new Array(101).fill(path),today),/INVALID_EVIDENCE_BATCH/);
 assert.throws(()=>reviewSupportEvidenceJournal([],['x'.repeat(121)],today),/INVALID_REFERENCE_PATH/);
});
test('path and identifiers are retained only in internal plan, not public summary',()=>{
 const report=reviewSupportEvidenceJournal([record()],[],today);
 const {pathsForManualReview,...summary}=report;
 assert.deepEqual(summary,{scanned:1,linked:0,gracePeriod:0,reviewUnlinked:1});
 assert.ok(!JSON.stringify(summary).includes(owner));
});
