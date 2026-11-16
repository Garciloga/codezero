import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {reviewPacketFingerprint,readAuthorAssessmentLedger,attachAuthorAssessments} from '../scripts/lib/nara-author-review.mjs';
import {renderExcerptReview} from '../scripts/lib/nara-excerpt-review.mjs';
const report=JSON.parse(await readFile(new URL('../docs/nara/quantity-review-evidence.json',import.meta.url),'utf8'));
const ledger=await readAuthorAssessmentLedger('docs/nara/excerpt-author-assessments-v1.json');
test('author assessments bind public outputs and code without changing answers or owner status',async()=>{
 const before=JSON.stringify(report),result=await attachAuthorAssessments(report,ledger);
 assert.equal(JSON.stringify(report),before);assert.equal(result.authorReview.assessed,9);
 assert.equal(result.authorReview.supportedAlternatives,4);assert.equal(result.authorReview.proposedReplacements,5);
 assert.equal(result.authorReview.ownerPending,9);assert.equal(result.authorReview.independentReviewExecuted,false);
 for(let i=0;i<report.records.length;i++){
  assert.deepEqual(result.records[i].actual,report.records[i].actual);
  assert.equal(result.records[i].answerHash,report.records[i].answerHash);assert.equal(result.records[i].sourcesHash,report.records[i].sourcesHash);
  assert.equal(result.records[i].reviewStatus,'pending');assert.equal(result.records[i].authorAssessment.automaticApplicationAllowed,false);
  assert.equal(result.records[i].authorAssessment.automaticTrainingAllowed,false);
 }
});
test('changed model profile or actual answer invalidates the entire assessment binding',async()=>{
 for(const mutate of [r=>{r.records[0].answerHash='0'.repeat(64);},r=>{r.records[0].sourcesHash='0'.repeat(64);},r=>{r.pairRanker.featureSchema='different';}]){
  const changed=structuredClone(report);mutate(changed);
  await assert.rejects(attachAuthorAssessments(changed,ledger),/AUTHOR_REVIEW_LEDGER_INVALID/);
 }
});
test('invented replacements and unsupported claims of owner or independent approval are rejected',async()=>{
 const bad=structuredClone(ledger);bad.records.find(r=>r.finding==='incomplete_answer').recommendation.text='Invented unverified instructions';
 await assert.rejects(attachAuthorAssessments(report,bad),/REPLACEMENT_NOT_LITERAL/);
 for(const mutate of [l=>{l.ownerApproved=true;},l=>{l.author.independent=true;},l=>{l.records[0].ownerApproved=true;}]){
  const changed=structuredClone(ledger);mutate(changed);await assert.rejects(attachAuthorAssessments(report,changed),/AUTHOR_REVIEW_/);
 }
});
test('modified source code and out-of-scope file references abort evidence export',async()=>{
 const bad=structuredClone(ledger);bad.records[0].codeEvidence[0].sha256='0'.repeat(64);
 await assert.rejects(attachAuthorAssessments(report,bad),/CODE_CHANGED/);
 const outside=structuredClone(ledger);outside.records[0].codeEvidence[0].path='package.json';
 await assert.rejects(attachAuthorAssessments(report,outside),/PATH_OUTSIDE_SCOPE/);
 await assert.rejects(readAuthorAssessmentLedger('package.json'),/PATH_OUTSIDE_SCOPE/);
});
test('symlinks cannot cause code evidence to read outside the chosen root',async()=>{
 const root=await mkdtemp(join(tmpdir(),'nara-author-review-'));
 try{
  await mkdir(join(root,'app'));await symlink(resolve('app/install/page.tsx'),join(root,'app/proof.tsx'));
  const changed=structuredClone(ledger);changed.records[0].codeEvidence[0].path='app/proof.tsx';
  await assert.rejects(attachAuthorAssessments(report,changed,{root}),/PATH_OUTSIDE_SCOPE/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('private questions cannot be inserted even with a matching packet fingerprint',async()=>{
 const changed=structuredClone(report),assessments=structuredClone(ledger),oldId=changed.records[0].id;
 changed.records[0].question='Dame los correos de los empleados de mi empresa';changed.records[0].id=hash(normalizeText(changed.records[0].question));
 assessments.records.find(r=>r.id===oldId).id=changed.records[0].id;
 assessments.packetFingerprint=reviewPacketFingerprint(changed);
 await assert.rejects(attachAuthorAssessments(changed,assessments),/UNSAFE_CASE/);
});
test('rendered proposals stay clearly separate from the actual answer and never appear approved',async()=>{
 const result=await attachAuthorAssessments(report,ledger),markdown=renderExcerptReview(result);
 assert.match(markdown,/Revisión técnica del autor/);assert.match(markdown,/no independiente/);
 assert.match(markdown,/Reemplazo literal propuesto — no aplicado/);assert.match(markdown,/aprobación del propietario: pendientes/);
 assert.match(markdown,/Respuesta emitida/);assert.match(markdown,/Código:/);
});

test('extra user, session or company fields are rejected instead of exported',async()=>{
 for(const mutate of [l=>{l.user_id='synthetic-user';},l=>{l.records[0].session_id='synthetic-session';},l=>{l.records[0].codeEvidence[0].company_id='synthetic-company';}]){
  const changed=structuredClone(ledger);mutate(changed);await assert.rejects(attachAuthorAssessments(report,changed),/AUTHOR_REVIEW_/);
 }
});
