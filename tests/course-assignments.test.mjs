import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {assignmentStatus,courseAssignmentsEnabled,parseAssignmentForm,validDue} from "../lib/course-assignments.ts";
import {pendingProductRoadmap} from "../lib/product-roadmap.ts";
const U="00000000-0000-4000-8000-000000000001",T="00000000-0000-4000-8000-000000000002";
const base={course:U,team:"",targets:[T],competency:"diagnosis",emphasis:"focused",due:"2026-12-01"};
test("course assignments need their own flag and published courses",()=>{
 assert.equal(courseAssignmentsEnabled({}),false);
 assert.equal(courseAssignmentsEnabled({GARCILOGA_COURSE_ASSIGNMENTS:"1"}),false);
 assert.equal(courseAssignmentsEnabled({GARCILOGA_COURSE_ASSIGNMENTS:"1",GARCILOGA_PUBLISHED_COURSES:"1"}),true);
});
test("form requires a published course id, a target, known competency/emphasis and a real date within a year",()=>{
 assert.ok(parseAssignmentForm(base,"2026-10-23"));
 assert.ok(parseAssignmentForm({...base,targets:[],team:T},"2026-10-23"));
 for(const bad of [{course:"x"},{targets:[],team:""},{targets:["nope"]},{competency:"personality"},{emphasis:"coercive"},{due:"2026-02-30"},{due:"2026-10-22"},{due:"2027-10-24"}])
  assert.equal(parseAssignmentForm({...base,...bad},"2026-10-23"),null,JSON.stringify(bad));
 assert.equal(validDue("2026-10-23","2026-10-23"),true);
 assert.deepEqual(parseAssignmentForm({...base,targets:[T,T]},"2026-10-23")?.targets,[T]);
});
test("status never claims completion without reading every lesson",()=>{
 const future=new Date(Date.now()+86400000).toISOString(),past=new Date(Date.now()-86400000).toISOString();
 assert.equal(assignmentStatus(2,2,past),"done");
 assert.equal(assignmentStatus(1,2,past),"overdue");
 assert.equal(assignmentStatus(1,2,future),"in_progress");
 assert.equal(assignmentStatus(0,2,future),"not_started");
 assert.equal(assignmentStatus(0,0,future),"not_started");
});
test("roadmap stops announcing team course assignment once it is enabled",()=>{
 const flags={companyMessaging:false,codePractice:false,roleTraining:false};
 assert.ok(pendingProductRoadmap(flags).some(i=>i.key==="team_course_assignment"));
 assert.ok(!pendingProductRoadmap({...flags,courseAssignments:true}).some(i=>i.key==="team_course_assignment"));
});
test("authorization is enforced in SQL, not only in the route",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261025120000_course_assignments.sql","utf8");
 assert.match(sql,/v\.can_manage\) then raise exception 'FORBIDDEN_TARGET'/);
 assert.match(sql,/state='published'/);
 assert.match(sql,/to service_role;/);
 assert.ok(!/grant (insert|update|delete|all)[^;]*to authenticated/.test(sql));
 const route=fs.readFileSync("app/api/teams/course-assignments/route.ts","utf8");
 assert.match(route,/trustedWorkspaceMutation/);assert.match(route,/p_actor:session\.user\.id/);
});
