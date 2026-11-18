import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const report=load('NARA_P0_ROLES_PERMISSIONS_SOURCE_AUDIT.json');
const base=load('NARA_ABSTENTION_REVIEW_QUEUE.json').rows.filter(x=>x.priority==='P0_PRIVACY'&&x.category==='Roles y permisos');

test('all priority role cases are triaged and remain uncertified',()=>{
 assert.equal(report.total,19);
 assert.equal(report.sourceAnchors,147);
 assert.deepEqual(report.byClassification,{"DOCUMENTED_PATH":5,"LIMITED_OR_DISTINCT_FLOW":9,"NOT_CONFIRMED":5});
 assert.equal(report.independentlyCertified,0);
 assert.equal(report.nodeSuiteRun,false);
 assert.equal(report.liveGuideVerified,0);
 assert.deepEqual(report.rows.map(r=>r.id),base.map(r=>r.id));
 assert.deepEqual(report.rows.filter(r=>r.codeClassification==='NOT_CONFIRMED').map(r=>r.id),[172,173,176,177,178]);
 for(const r of report.rows){
  const origin=base.find(x=>x.id===r.id);
  assert.equal(r.question,origin.question);
  assert.equal(r.originalLane,origin.lane);
  assert.equal(r.certified,false);
  assert.equal(r.decision,null);
  assert.equal(r.liveGuideVerified,false);
  assert.equal(r.authenticatedRoleTestRun,false);
  assert.equal(r.tenantIsolationVerified,false);
  assert.equal(r.independentHumanReviewed,false);
  assert.deepEqual(r.independentReviewers,[]);
  assert.ok(r.codeEvidence.length>=2);
 }
});

test('all source excerpts still match the exact code line and Git SHA',()=>{
 let checked=0;const files=new Map();
 for(const row of report.rows)for(const e of row.codeEvidence){
  let x=files.get(e.path);
  if(!x){
   const code=readFileSync(new URL('../'+e.path,import.meta.url),'utf8');
   const sha=createHash('sha1').update('blob '+Buffer.byteLength(code)+'\0'+code).digest('hex');
   x={sha,lines:code.split('\n')};
   files.set(e.path,x);
  }
  assert.equal(e.blobSha,x.sha,'SHA changed '+e.path);
  assert.equal(e.exactExcerpt,x.lines[e.line-1]?.trim().slice(0,350),'excerpt changed '+e.path+':'+e.line);
  checked++;
 }
 assert.equal(checked,report.sourceAnchors);
});

test('Pocket is not a role and module visibility cannot grant administration',()=>{
 const pocket=readFileSync(new URL('../lib/company-mobile-experience.ts',import.meta.url),'utf8');
 const modal=readFileSync(new URL('../app/components/enterprise/member-module-permissions.tsx',import.meta.url),'utf8');
 assert.ok(pocket.includes('Presentation mode, never a role, plan, entitlement or privacy override.'));
 assert.ok(modal.includes('editar no concede facultades de administración'));
});
