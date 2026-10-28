import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {projectDetroidPassport} from '../lib/detroid/passport-projection.ts';
const AT='2026-10-27T05:00:00.000Z',NOW=new Date(AT),keys=Object.keys(COMPETENCIES);
const scope={actorUserId:'owner',subjectUserId:'owner',organizationId:null,
 canReadPassport:true,canReadDetroidReviews:true};
const academicRow=(id,patch={})=>({
 id,user_id:'owner',organization_id:null,activity_key:'training-reviewed',
 independent_key:'case-'+id,kind:'deliverable',competency_scores:{diagnosis:3},
 assistance:'independent',review_source:'manager',observed_at:'2026-10-26T21:00:00.000Z',
 critical_errors:[],...patch,
});
const canonicalRow=(key)=>({
 key,name:COMPETENCIES[key],validatedLevel:key==='diagnosis'?3:null,
 provisionalLevel:key==='diagnosis'?3:null,evidenceCount:key==='diagnosis'?3:0,
 independentCaseCount:key==='diagnosis'?3:0,
 coverageState:key==='diagnosis'?'sufficient':'insufficient',
 requiredLevel:key==='diagnosis'?3:null,
 sourceRefs:key==='diagnosis'?['acad-1','acad-2','acad-3']:[],
 lastReviewedAt:key==='diagnosis'?'2026-10-26T21:00:00.000Z':null,
});
const link=(candidateKey,patch={})=>({
 candidateKey,competencyKey:'diagnosis',criterionKey:'detect-root-cause',
 subjectUserId:'owner',organizationId:null,independentKey:'same-case-family',
 scenarioId:'case-faro',scenarioVersion:1,rubricVersion:'rubric-v1',
 attemptId:'attempt-1',sourceEventId:'event-1',nodeId:'node-1',
 reviewState:'pending_review',reviewId:null,reviewRevision:null,reviewedAt:null,
 autonomyObserved:null,contributesToCanonicalLevel:false,
 provenance:{sourceType:'detroid_committed_decision',sourceKey:candidateKey,simulated:true},
 ...patch,
});
function fixture(){
 return {scope:{...scope},canonical:{contractVersion:1,context:{kind:'individual',id:null},
  profileVersion:1,readAt:AT,competencies:keys.map(canonicalRow)},
  academic:{subjectUserId:'owner',organizationId:null,complete:true,
   readAt:AT,records:['acad-1','acad-2','acad-3'].map(id=>academicRow(id))},
  detroid:{subjectUserId:'owner',organizationId:null,complete:true,readAt:AT,links:[]},
  now:NOW};
}
const projection=(f)=>projectDetroidPassport(f);
const diagnosed=(p)=>p.competencies.find(x=>x.key==='diagnosis');
const reviewed=(id,patch={})=>link(id,{reviewState:'reviewed_for_consideration',
 reviewId:'review-id',reviewRevision:1,reviewedAt:'2026-10-27T04:59:00.000Z',
 autonomyObserved:'independent',...patch});

test('F1: reuses existing passport status and academic records without certification',()=>{
 const out=projection(fixture());
 assert.equal(diagnosed(out).status.key,'demonstrated');
 assert.equal(diagnosed(out).canonicalValidatedLevel,3);
 assert.equal(diagnosed(out).independentCaseCount,3);
 assert.equal(diagnosed(out).canonicalEvidence.length,3);
 assert.equal(out.demonstratedCompetencies,1);
 assert.equal(out.certificatesIssued,0);
 assert.equal(out.certificationsChanged,false);
 assert.equal(out.changesAcademicEvidence,false);
 assert.equal(out.shareable,false);
 assert.equal(out.visibility,'owner_private');
 assert.equal(out.competencies.length,keys.length);
});
test('F2: missing academic evidence is unknown, not a negative skill measurement',()=>{
 const out=projection(fixture());
 const missing=out.competencies.find(x=>x.key==='planning');
 assert.equal(missing.canonicalValidatedLevel,null);
 assert.equal(missing.status.key,'developing');
 assert.equal(missing.requiredLevel,null);
 assert.deepEqual(missing.canonicalEvidence,[]);
});
test('F3: pending Detroid review is visible but never establishes credit or changes level',()=>{
 const f=fixture();f.detroid.links=[link('proposal-1')];
 const before=projection(fixture()),after=projection(f);
 assert.equal(diagnosed(after).canonicalValidatedLevel,diagnosed(before).canonicalValidatedLevel);
 assert.equal(diagnosed(after).independentCaseCount,3);
 assert.equal(diagnosed(after).detroid.pendingReview,1);
 assert.equal(diagnosed(after).detroid.events[0].canonicalCreditEstablished,false);
 assert.equal(diagnosed(after).detroid.contributesToValidatedLevel,false);
});
test('F4: considered human review is not canonical academic evidence',()=>{
 const f=fixture();f.detroid.links=[reviewed('proposal-1')];
 const out=projection(f);
 assert.equal(diagnosed(out).detroid.reviewedForConsideration,1);
 assert.equal(diagnosed(out).canonicalEvidence.length,3);
 assert.equal(diagnosed(out).detroid.events[0].canonicalCreditEstablished,false);
 assert.equal(out.certificatesIssued,0);
});
test('F5: rejected review remains separate, not negative performance',()=>{
 const f=fixture();f.detroid.links=[reviewed('rejected-1',{
  reviewState:'rejected',autonomyObserved:null})];
 const out=projection(f);
 assert.equal(diagnosed(out).detroid.rejected,1);
 assert.equal(diagnosed(out).canonicalValidatedLevel,3);
 assert.equal(diagnosed(out).status.key,'demonstrated');
});
test('F6: latest human correction is reprojected without storing stale summary',()=>{
 const f=fixture();f.detroid.links=[reviewed('proposal-1')];
 assert.equal(diagnosed(projection(f)).detroid.reviewedForConsideration,1);
 f.detroid.links=[reviewed('proposal-1',{reviewState:'rejected',reviewRevision:2})];
 const newer=projection(f);
 assert.equal(diagnosed(newer).detroid.reviewedForConsideration,0);
 assert.equal(diagnosed(newer).detroid.rejected,1);
 assert.equal(diagnosed(newer).canonicalValidatedLevel,3);
});
test('F7: repeated decisions from same case never count as independent canonical proof',()=>{
 const f=fixture();
 f.detroid.links=[link('proposal-1'),link('proposal-2',{nodeId:'node-2'})];
 const out=projection(f);
 assert.equal(diagnosed(out).detroid.pendingReview,2);
 assert.equal(diagnosed(out).independentCaseCount,3);
 assert.equal(out.demonstratedCompetencies,1);
});
test('F8: only the owner may open this private projection',()=>{
 const f=fixture();f.scope.actorUserId='manager';
 assert.throws(()=>projection(f),/FORBIDDEN/);
 f.scope.actorUserId='owner';f.scope.canReadPassport=false;
 assert.throws(()=>projection(f),/FORBIDDEN/);
 f.scope.canReadPassport=true;f.scope.canReadDetroidReviews=false;
 assert.throws(()=>projection(f),/FORBIDDEN/);
});
test('F9: foreign academic data and Detroid reviews are rejected, not silently filtered',()=>{
 const f=fixture();f.academic.records=[academicRow('x',{user_id:'other'})];
 assert.throws(()=>projection(f),/FORBIDDEN/);
 f.academic.records=['acad-1','acad-2','acad-3'].map(id=>academicRow(id));
 f.detroid.links=[link('x',{subjectUserId:'other'})];
 assert.throws(()=>projection(f),/FORBIDDEN/);
 f.detroid.links=[];f.detroid.organizationId='other-org';
 assert.throws(()=>projection(f),/PASSPORT_SNAPSHOT_UNAVAILABLE/);
});
test('F10: organization context must match across all inputs',()=>{
 const f=fixture();
 f.scope.organizationId='org-1';
 assert.throws(()=>projection(f),/PASSPORT_SNAPSHOT_UNAVAILABLE|PASSPORT_CANONICAL_UNAVAILABLE/);
 f.academic.organizationId='org-1';f.detroid.organizationId='org-1';
 assert.throws(()=>projection(f),/PASSPORT_CANONICAL_UNAVAILABLE/);
});
test('F11: incomplete, expired and mixed-time snapshots fail closed',()=>{
 const f=fixture();f.academic.complete=false;
 assert.throws(()=>projection(f),/PASSPORT_SNAPSHOT_UNAVAILABLE/);
 f.academic.complete=true;f.academic.readAt='2026-10-27T04:55:00.000Z';
 assert.throws(()=>projection(f),/PASSPORT_SNAPSHOT_UNAVAILABLE/);
 f.academic.readAt='2026-10-27T04:59:30.000Z';
 assert.throws(()=>projection(f),/INCONSISTENT_PASSPORT_READ/);
});
test('F12: orphan canonical source and mismatched competency evidence fail closed',()=>{
 const f=fixture();f.academic.records=f.academic.records.slice(1);
 assert.throws(()=>projection(f),/MISSING_CANONICAL_SOURCE/);
 f.academic.records=[academicRow('acad-1',{competency_scores:{planning:3}}),
   academicRow('acad-2'),academicRow('acad-3')];
 assert.throws(()=>projection(f),/MISSING_CANONICAL_SOURCE/);
});
test('F13: duplicate academic IDs and candidate keys are rejected',()=>{
 const f=fixture();f.academic.records=[...f.academic.records,f.academic.records[0]];
 assert.throws(()=>projection(f),/INVALID_PASSPORT_EVIDENCE/);
 f.academic.records=['acad-1','acad-2','acad-3'].map(id=>academicRow(id));
 f.detroid.links=[link('duplicate'),link('duplicate')];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
});
test('F14: review from future or with corrupt version/provenance is rejected',()=>{
 const f=fixture();f.detroid.links=[reviewed('a',{reviewedAt:'2027-01-01T00:00:00.000Z'})];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
 f.detroid.links=[link('a',{scenarioVersion:0})];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
 f.detroid.links=[link('a',{provenance:{sourceType:'detroid_committed_decision',
  sourceKey:'forged',simulated:true}})];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
});
test('F15: an attempted Detroid grade or certificate contribution is rejected',()=>{
 const f=fixture();f.detroid.links=[link('a',{contributesToCanonicalLevel:true})];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
});
test('F16: duplicate competency rows and incomplete canonical mapping fail closed',()=>{
 const f=fixture();f.canonical.competencies=[...f.canonical.competencies,f.canonical.competencies[0]];
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
 f.canonical.competencies=keys.slice(1).map(canonicalRow);
 assert.throws(()=>projection(f),/INCOMPLETE_CANONICAL_PASSPORT/);
});
test('F17: academic provenance is sanitized and no free decision text appears',()=>{
 const f=fixture();f.detroid.links=[reviewed('proposal-1')];
 f.academic.records[0].feedback='PRIVATE_REVIEW_COMMENT_DO_NOT_EXPOSE';
 const out=projection(f);
 assert.equal(JSON.stringify(out).includes('PRIVATE_REVIEW_COMMENT_DO_NOT_EXPOSE'),false);
 const detail=diagnosed(out).canonicalEvidence.find(e=>e.evidenceId==='acad-1');
 assert.equal(detail.reviewSource,'human');
 assert.equal(detail.provenance,'existing_academic_history');
});
test('F18: malformed pending review is rejected rather than upgraded',()=>{
 const f=fixture();
 f.detroid.links=[link('a',{reviewId:'human-review',reviewRevision:1})];
 assert.throws(()=>projection(f),/INVALID_DETROID_PASSPORT_LINK/);
});
test('F19: all Detroid links removed after revocation disappear on next read',()=>{
 const f=fixture();f.detroid.links=[reviewed('proposal-1')];
 assert.equal(diagnosed(projection(f)).detroid.events.length,1);
 f.detroid.links=[];
 assert.equal(diagnosed(projection(f)).detroid.events.length,0);
});
test('F20: output ordering stays deterministic regardless of source insertion order',()=>{
 const a=fixture();a.detroid.links=[link('z'),link('a'),link('m')];
 const b=fixture();b.detroid.links=[...a.detroid.links].reverse();
 assert.deepEqual(projection(a),projection(b));
});

test('F21: canonical source count must match the evidentiary ledger references',()=>{
 const f=fixture();
 f.canonical.competencies.find(r=>r.key==='diagnosis').evidenceCount=4;
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});
test('F22: independent case count cannot exceed the source evidence count',()=>{
 const f=fixture();
 f.canonical.competencies.find(r=>r.key==='diagnosis').independentCaseCount=4;
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});
test('F23: last reviewed time after the common read barrier is impossible',()=>{
 const f=fixture();
 f.canonical.competencies.find(r=>r.key==='diagnosis').lastReviewedAt='2027-01-01T00:00:00.000Z';
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});

test('F24: passport refuses a demonstrated level with missing human-review provenance',()=>{
 const f=fixture();
 f.canonical.competencies.find(r=>r.key==='diagnosis').lastReviewedAt=null;
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});
test('F25: passport cannot show a demonstrated skill backed by fewer than three cases',()=>{
 const f=fixture(),row=f.canonical.competencies.find(r=>r.key==='diagnosis');
 row.independentCaseCount=2;
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});
test('F26: passport rejects a renamed noncanonical competency entry',()=>{
 const f=fixture();
 f.canonical.competencies.find(r=>r.key==='diagnosis').name='Unknown skill';
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
});

test('F: private passport permissions require literal true booleans',()=>{
 const f=fixture();
 f.scope.canReadPassport='true';
 assert.throws(()=>projection(f),/FORBIDDEN/);
 f.scope.canReadPassport=true;
 f.scope.canReadDetroidReviews='true';
 assert.throws(()=>projection(f),/FORBIDDEN/);
});

test('F: microsecond timestamps after the common read barrier cannot form canonical proof',()=>{
 const f=fixture();
 f.canonical.competencies.find(row=>row.key==='diagnosis').lastReviewedAt=
   '2026-10-27T05:00:00.000001Z';
 assert.throws(()=>projection(f),/INVALID_CANONICAL_PASSPORT_VIEW/);
 const g=fixture();
 g.academic.records[0].observed_at='2026-10-27T05:00:00.000001Z';
 assert.throws(()=>projection(g),/INVALID_PASSPORT_EVIDENCE/);
});
