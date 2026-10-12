import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const db=new PGlite();
const A="10000000-0000-4000-8000-000000000001";
const B="10000000-0000-4000-8000-000000000002";
const LEARNER="00000000-0000-4000-8000-000000000001";
const REVIEWER="00000000-0000-4000-8000-000000000002";
const FOREIGN="00000000-0000-4000-8000-000000000003";
const raw={
 perfect:JSON.stringify({humanReviewed:true,competencyScores:{a:4,b:4,c:4,d:4,e:4}}),
 borderline:JSON.stringify({humanReviewed:true,competencyScores:{a:4,b:4,c:3,d:3,e:3}}),
 low:JSON.stringify({humanReviewed:true,competencyScores:{a:4,b:4,c:4,d:3,e:2}})
};
let tests=0;
async function reject(label,statement,args=[]){
 await assert.rejects(()=>db.query(statement,args),undefined,label);
 console.log("PASS deny",label);tests++;
}
async function createReview({level=1,kind="perfect",critical=[],evidence=["SYN-e1","SYN-e2","SYN-e3","SYN-e4","SYN-e5"],decision="approved",practices=5}={}){
 const assignment=(await db.query("insert into grc_draft.assignments(tenant_id,learner_id,level,assigned_by) values ($1,$2,$3,$4) on conflict(tenant_id,learner_id,level) do update set level=excluded.level returning id",[A,LEARNER,level,REVIEWER])).rows[0].id;
 const submission=(await db.query("insert into grc_draft.submissions(tenant_id,assignment_id,learner_id,evidence_manifest) values ($1,$2,$3,$4::jsonb) returning id",[A,assignment,LEARNER,JSON.stringify(evidence)])).rows[0].id;
 for(let i=1;i<=practices;i++)await db.query(
  "insert into grc_draft.verified_practices(tenant_id,submission_id,practice_id,evidence_reference,reviewer_id) values($1,$2,$3,$4,$5)",
  [A,submission,"SYN-practice-"+i,"SYN-reviewed-evidence-"+i,REVIEWER]);
 return (await db.query("insert into grc_draft.reviews(tenant_id,submission_id,reviewer_id,rubric,critical_errors,decision) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6) returning id",[A,submission,REVIEWER,raw[kind],JSON.stringify(critical),decision])).rows[0].id;
}
try{
 await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);");
 await db.query("insert into auth.users(id) values ($1),($2),($3)",[LEARNER,REVIEWER,FOREIGN]);
 await db.exec(readFileSync("supabase/sandbox/migrations/20261012_grc_draft_isolation.sql","utf8"));
 await db.exec(readFileSync("supabase/sandbox/patches/20261012_grc_progress_ledger.DRAFT.sql","utf8"));
 await db.query("insert into grc_draft.memberships(tenant_id,user_id,role) values ($1,$2,'learner'),($1,$3,'reviewer'),($4,$5,'learner')",[A,LEARNER,REVIEWER,B,FOREIGN]);
 const permitted=await db.query("select has_schema_privilege('authenticated','grc_draft','USAGE') as schema_usage,has_function_privilege('authenticated','grc_draft.record_verified_progress(uuid)','EXECUTE') as can_record");
 assert.deepEqual(permitted.rows,[{schema_usage:false,can_record:false}]);tests++;console.log("PASS no public Auth access");
 const r1=await createReview({level:1});
 assert.equal((await db.query("select grc_draft.record_verified_progress($1) as stored",[r1])).rows[0].stored,true);
 assert.equal((await db.query("select grc_draft.record_verified_progress($1) as stored",[r1])).rows[0].stored,true);
 assert.equal((await db.query("select count(*)::integer as n from grc_draft.level_progress")).rows[0].n,1);
 tests++;console.log("PASS same request idempotent and one row");
 await reject("null review is denied","select grc_draft.record_verified_progress(null)");
 const r2=await createReview({level:2,decision:"needs_revision"});
 await reject("unapproved review cannot change progress","select grc_draft.record_verified_progress($1)",[r2]);
 const r3=await createReview({level:3,critical:["privacy_exposure"]});
 await reject("critical errors cannot be ignored","select grc_draft.record_verified_progress($1)",[r3]);
 const r4=await createReview({level:4,kind:"borderline"});
 assert.equal((await db.query("select grc_draft.record_verified_progress($1) as ok",[r4])).rows[0].ok,true);
 tests++;console.log("PASS 85 percent level 4");
 const r5=await createReview({level:8,kind:"borderline"});
 await reject("85 percent cannot pass level 8","select grc_draft.record_verified_progress($1)",[r5]);
 const r6=await createReview({level:9,kind:"low"});
 await reject("one competency below 3 blocked","select grc_draft.record_verified_progress($1)",[r6]);
 const r7=await createReview({level:10,evidence:["SYN-e1"]});
 await reject("less than five evidence refs blocked","select grc_draft.record_verified_progress($1)",[r7]);
 const r8=await createReview({level:11,evidence:["SYN-e1","SYN-e1","SYN-e2","SYN-e3","SYN-e4"]});
 await reject("duplicate evidence blocked","select grc_draft.record_verified_progress($1)",[r8]);
 const noPractices=await createReview({level:13,practices:4});
 await reject("four verified practices cannot grant progress","select grc_draft.record_verified_progress($1)",[noPractices]);
  const r9=await createReview({level:12});
 await db.query("update grc_draft.memberships set active=false where tenant_id=$1 and user_id=$2",[A,REVIEWER]);
 await reject("revoked reviewer blocked","select grc_draft.record_verified_progress($1)",[r9]);
 await db.query("update grc_draft.memberships set active=true where tenant_id=$1 and user_id=$2",[A,REVIEWER]);
 const replay=await createReview({level:1});
 await reject("different review cannot overwrite completed level","select grc_draft.record_verified_progress($1)",[replay]);
 assert.equal((await db.query("select count(*)::integer as n from grc_draft.level_progress")).rows[0].n,2);
 tests++;console.log("PASS only first approved review controls each level");
 await reject("past recorded review cannot rewrite rubric","update grc_draft.reviews set rubric='{}'::jsonb where id=$1",[r1]);
 await reject("past recorded review cannot change approved decision","update grc_draft.reviews set decision='rejected' where id=$1",[r1]);
 await reject("progress cannot be mutated","update grc_draft.level_progress set score100=100 where review_id=$1",[r4]);
 await reject("progress cannot be deleted","delete from grc_draft.level_progress where review_id=$1",[r4]);
 assert.equal((await db.query("select count(*)::integer as n from grc_draft.level_progress")).rows[0].n,2);
 const credited=(await db.query("select submission_id from grc_draft.level_progress where review_id=$1",[r1])).rows[0].submission_id;
 await reject("credited submission evidence is immutable",
   "update grc_draft.submissions set evidence_manifest='[]'::jsonb where id=$1",[credited]);
 await reject("credited practice evidence cannot be removed",
   "delete from grc_draft.verified_practices where submission_id=$1",[credited]);
 await reject("credited practice evidence cannot be rewritten",
   "update grc_draft.verified_practices set evidence_reference='changed' where submission_id=$1",[credited]);
  tests++;console.log("PASS recorded decisions and historical progress immutable");

 console.log("PASS GRC DRAFT LEDGER CHECKS:",tests);
}catch(error){console.error("FAIL GRC DRAFT LEDGER",error);process.exitCode=1;
}finally{await db.close();}
