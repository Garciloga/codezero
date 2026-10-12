import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compareReviewedEvidence,COMPARISON_VERSION} from "../lib/assessment-90day-comparison.ts";
const U="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ORG="ffffffff-0000-4000-8000-ffffffffffff";
const make=(key,date,score,opts={})=>({
 id:key,user_id:U,organization_id:ORG,activity_key:"fictional-simulation",
 independent_key:key,kind:"project",assistance:"independent",
 review_source:"manager",observed_at:date,critical_errors:[],
 competency_scores:{diagnosis:score},...opts
});
const early=[
 make("a1","2026-01-01T12:00:00.000Z",1),
 make("a2","2026-01-02T12:00:00.000Z",2)
],later=[
 make("b1","2026-04-14T12:00:00.000Z",3),
 make("b2","2026-04-15T12:00:00.000Z",4)
];
const compare=(baseline=early,followup=later)=>compareReviewedEvidence({baseline,followup,userId:U,organizationId:ORG});
test("90-day comparison needs two independently reviewed cases per period",()=>{
 const result=compare();
 assert.equal(result.status,"available");
 assert.equal(result.version,COMPARISON_VERSION);
 assert.equal(result.minDays,90);
 assert.equal(result.basedOn,"reviewed_simulated_learning_evidence");
 assert.deepEqual(result.rows.map(r=>r.key),["diagnosis"]);
 assert.equal(result.rows[0].baseline,1.5);
 assert.equal(result.rows[0].followup,3.5);
 assert.equal(result.rows[0].delta,2);
 assert.equal(result.rows[0].baselineEvidence,2);
 assert.equal(result.rows[0].followupEvidence,2);
 assert.doesNotMatch(JSON.stringify(result),/employability|hiring|psycholog|personality|job.performance|user_id|organization_id/);
});
test("fail-closed on tenant/user mix, reused scenario key and future sequence",()=>{
 assert.throws(()=>compare([...early,{...make("a3","2026-01-03T12:00:00.000Z",2),organization_id:null}],later),/CROSS_SCOPE/);
 assert.throws(()=>compare([...early,{...make("a3","2026-01-03T12:00:00.000Z",2),user_id:"another"}],later),/CROSS_SCOPE/);
 assert.throws(()=>compare(early,[later[0],{...later[1],independent_key:"a1"}]),/REUSED_EVIDENCE/);
 assert.equal(compare(early,later.map(x=>({...x,observed_at:"2026-02-01T12:00:00Z"}))).reason,"waiting_90_days");
});
test("one case, self review and missing independent cases are not evidence of weakness",()=>{
 assert.equal(compare(early,[later[0]]).reason,"insufficient_independent_cases");
 assert.equal(compare(early,later.map(x=>({...x,review_source:"self"}))).reason,"missing_review");
 assert.equal(compare(early,later.map(x=>({...x,critical_errors:["missing-consent"]}))).reason,"missing_review");
 assert.equal(compare(early,later.map(x=>({...x,assistance:"guided"}))).reason,"missing_review");
});
test("draft has no new database, identity, payment, credential or API writes",()=>{
 const report=readFileSync(new URL("../app/components/assessment-development-report.tsx",import.meta.url),"utf8");
 const route=readFileSync(new URL("../app/api/decisions/step/route.ts",import.meta.url),"utf8");
 assert.match(report,/t\.comparisonPending/);
 assert.match(report,/t\.quarterAction/);
 assert.match(route,/process\.env\.GARCILOGA_ASSESSMENT_FEEDBACK==="1"/);
 assert.doesNotMatch(report,/fetch\(|submit\(|stripe|grant|learning_evidence_history/);
});
