import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {passportProofSummary} from '../lib/evolution/skillproof/passport-summary.ts';
const ORG='123e4567-e89b-42d3-a456-426614174000';
const ME='123e4567-e89b-42d3-a456-426614174001';
const OTHER='123e4567-e89b-42d3-a456-426614174002';
const p1='123e4567-e89b-42d3-a456-426614174003';
const p2='123e4567-e89b-42d3-a456-426614174004';
const evidence=['123e4567-e89b-42d3-a456-426614174005','123e4567-e89b-42d3-a456-426614174006'];
const proof=(update={})=>({id:p1,organization_id:ORG,subject_id:ME,competency:'communication',
 evidence_ids:evidence,status:'approved',revision:1,requested_at:'2026-09-11T00:00:00Z',decided_at:'2026-10-11T00:00:00Z',...update});
test('approved human SkillProof is distinct from pending, rejected and revoked',()=>{
 const r=passportProofSummary([proof(),proof({id:p2,status:'pending',decided_at:null})],ME,ORG);
 assert.equal(r.status,'ready');assert.equal(r.approved.length,1);assert.equal(r.pending.length,1);
 assert.equal(r.approved[0].evidenceCount,2);
 assert.deepEqual(r.approved.map(x=>x.competency),['communication']);
});
test('revoked or rejected proofs never count as valid approvals',()=>{
 const r=passportProofSummary([proof({status:'revoked'}),proof({id:p2,status:'rejected'})],ME,ORG);
 assert.equal(r.status,'ready');assert.equal(r.approved.length,0);
 assert.equal(r.revoked,1);assert.equal(r.rejected,1);
});
test('unauthorized org/subject records fail closed instead of being silently merged',()=>{
 assert.equal(passportProofSummary([proof({subject_id:OTHER})],ME,ORG).status,'unavailable');
 assert.equal(passportProofSummary([proof({organization_id:OTHER})],ME,ORG).status,'unavailable');
 assert.equal(passportProofSummary(null,ME,ORG).status,'unavailable');
 assert.equal(passportProofSummary([proof({competency:'__proto__'})],ME,ORG).status,'unavailable');
});
test('empty but authorized data is distinguished from a failed read',()=>{
 const a=passportProofSummary([],ME,ORG);
 assert.equal(a.status,'ready');assert.equal(a.approved.length,0);assert.equal(a.pending.length,0);
 assert.equal(passportProofSummary([],ME,'invalid').status,'unavailable');
});
test('invalid, incomplete or duplicate proof records never become approved proof',()=>{
 const bad=[proof({evidence_ids:[evidence[0]]}),proof({evidence_ids:[evidence[0],evidence[0]]}),
  proof({status:'approved',decided_at:'invalid'}),proof({revision:0})];
 for(const p of bad)assert.equal(passportProofSummary([p],ME,ORG).status,'unavailable');
 assert.equal(passportProofSummary([proof(),proof()],ME,ORG).status,'unavailable');
 assert.deepEqual(passportProofSummary([proof({status:'approved',decided_at:null})],ME,ORG).approved,[]);
});
test('passport queries the current owner and organization only, with opt-in review/sharing workflow',()=>{
 const src=readFileSync(new URL('../app/pasaporte/page.tsx',import.meta.url),'utf8');
 const panel=readFileSync(new URL('../app/components/passport-skillproof-panel.tsx',import.meta.url),'utf8');
 const proofs=readFileSync(new URL('../lib/evolution/skillproof/proofs.ts',import.meta.url),'utf8');
 assert.match(src,/accountNavigation\(\)/);
 assert.match(src,/eq\('organization_id',org\)\.eq\('subject_id',account\.user\.id\)/);
 assert.match(src,/skillproofLinksEnabled\(\)/);
 assert.match(src,/PassportSkillProofPanel/);
 assert.match(panel,/href="\/skillproof"/);
 assert.match(panel,/data\.approved/);
 assert.match(panel,/data\.pending/);
 assert.match(panel,/certificado|certificate/i);
 assert.match(proofs,/review_skillproof/);
 assert.match(proofs,/revoke_skillproof_link/);
 assert.doesNotMatch(src,/createAdminSupabase|service_role|\.insert\(|\.upsert\(/);
});
