import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const db=new PGlite();
const ids={
 learnerA:'00000000-0000-4000-8000-000000000001',
 reviewerA:'00000000-0000-4000-8000-000000000002',
 learnerB:'00000000-0000-4000-8000-000000000003',
 tenantA:'10000000-0000-4000-8000-000000000001',
 tenantB:'10000000-0000-4000-8000-000000000002'
};
let passed=0;
async function expectReject(label,sql,params=[]){
 await assert.rejects(()=>db.query(sql,params),undefined,label);
 console.log('PASS reject:',label);passed++;
}
async function run(){
 await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);");
 await db.query('insert into auth.users(id) values ($1),($2),($3)',[ids.learnerA,ids.reviewerA,ids.learnerB]);
 await db.exec(readFileSync('supabase/sandbox/migrations/20261012_grc_draft_isolation.sql','utf8'));
 await db.query("insert into grc_draft.memberships(tenant_id,user_id,role) values ($1,$2,'learner'),($1,$3,'reviewer'),($4,$5,'learner')",[ids.tenantA,ids.learnerA,ids.reviewerA,ids.tenantB,ids.learnerB]);
 const a=await db.query('insert into grc_draft.assignments(tenant_id,learner_id,level,assigned_by) values ($1,$2,1,$3) returning id',[ids.tenantA,ids.learnerA,ids.reviewerA]);
 const aid=a.rows[0].id;
 await expectReject('tenant mismatch on submission','insert into grc_draft.submissions(tenant_id,assignment_id,learner_id) values ($1,$2,$3)',[ids.tenantB,aid,ids.learnerB]);
 const s=await db.query('insert into grc_draft.submissions(tenant_id,assignment_id,learner_id) values ($1,$2,$3) returning id',[ids.tenantA,aid,ids.learnerA]);
 const sid=s.rows[0].id;
 await expectReject('learner self-review',"insert into grc_draft.reviews(tenant_id,submission_id,reviewer_id,rubric,decision) values ($1,$2,$3,'{}','approved')",[ids.tenantA,sid,ids.learnerA]);
 await expectReject('foreign reviewer',"insert into grc_draft.reviews(tenant_id,submission_id,reviewer_id,rubric,decision) values ($1,$2,$3,'{}','approved')",[ids.tenantA,sid,ids.learnerB]);
 await db.query("insert into grc_draft.reviews(tenant_id,submission_id,reviewer_id,rubric,decision) values ($1,$2,$3,'{}','needs_revision')",[ids.tenantA,sid,ids.reviewerA]);
 passed++;console.log('PASS independent reviewer');
 await expectReject('submission reassignment','update grc_draft.submissions set tenant_id=$1 where id=$2',[ids.tenantB,sid]);
 await expectReject('review reassignment','update grc_draft.reviews set reviewer_id=$1 where submission_id=$2',[ids.learnerA,sid]);
 const b=await db.query('insert into grc_draft.assignments(tenant_id,learner_id,level,assigned_by) values ($1,$2,1,$3) returning id',[ids.tenantB,ids.learnerB,ids.learnerB]);
 const bs=await db.query('insert into grc_draft.submissions(tenant_id,assignment_id,learner_id) values ($1,$2,$3) returning id',[ids.tenantB,b.rows[0].id,ids.learnerB]);
 await expectReject('tenant A reviewer cannot review tenant B submission',
  "insert into grc_draft.reviews(tenant_id,submission_id,reviewer_id,rubric,decision) values ($1,$2,$3,'{}','approved')",
  [ids.tenantB,bs.rows[0].id,ids.reviewerA]);
 await expectReject('tenant B submission cannot be relabeled to tenant A',
  'update grc_draft.submissions set tenant_id=$1 where id=$2',[ids.tenantA,bs.rows[0].id]);
 await db.exec('set role authenticated');
 try {
  await expectReject('authenticated user cannot read private tenant A submissions','select id from grc_draft.submissions');
  await expectReject('authenticated user cannot read private tenant B progress','select id from grc_draft.reviews');
  await expectReject('authenticated user cannot insert private memberships',"insert into grc_draft.memberships(tenant_id,user_id,role) values ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','owner')");
 } finally { await db.exec('reset role'); }
 await db.exec(readFileSync('supabase/sandbox/migrations/20261019_grc_draft_progress_candidates.sql','utf8'));
 await expectReject('unapproved review cannot create progress candidate',
  'insert into grc_draft.progress_candidates(tenant_id,submission_id,review_id,learner_id,level) select $1,$2,id,$3,1 from grc_draft.reviews where submission_id=$2',
  [ids.tenantA,sid,ids.learnerA]);
 await db.query("update grc_draft.reviews set decision='approved' where submission_id=$1",[sid]);
 await db.query('insert into grc_draft.progress_candidates(tenant_id,submission_id,review_id,learner_id,level) select $1,$2,id,$3,1 from grc_draft.reviews where submission_id=$2',[ids.tenantA,sid,ids.learnerA]);
 passed++;console.log('PASS approved review produces sandbox candidate');
 await expectReject('duplicate candidate',
  'insert into grc_draft.progress_candidates(tenant_id,submission_id,review_id,learner_id,level) select $1,$2,id,$3,1 from grc_draft.reviews where submission_id=$2',
  [ids.tenantA,sid,ids.learnerA]);
 const grants=await db.query("select has_schema_privilege('authenticated','grc_draft','USAGE') as access");
 assert.equal(grants.rows[0].access,false);passed++;console.log('PASS no authenticated schema access');
 console.log('PASS sandbox GRC checks:',passed);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.close());
