import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {allPayloads} from "./draft-course-import-payload.mjs";

// All data in this check lives in an ephemeral in-memory database.
const db=new PGlite();
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const create=[
 "create role anon;",
 "create role authenticated;",
 "create role service_role bypassrls;",
 "create schema auth;",
 "create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;",
 "create table public.profiles(id uuid primary key,status text not null);",
 "create table public.organizations(id uuid primary key);",
 "create table public.organization_memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references public.profiles(id),role text not null,active boolean not null,reports_to uuid,primary key(organization_id,user_id),foreign key(organization_id,reports_to) references public.organization_memberships(organization_id,user_id));",
 "create table public.organization_teams(id uuid primary key,organization_id uuid not null references public.organizations(id),name text not null,unique(organization_id,id));",
 "create table public.organization_team_members(organization_id uuid not null,team_id uuid not null,user_id uuid not null,primary key(organization_id,team_id,user_id),foreign key(organization_id,team_id) references public.organization_teams(organization_id,id),foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id));",
 "create table public.organization_team_grants(organization_id uuid not null,team_id uuid not null,user_id uuid not null,can_view boolean not null default false,can_invite boolean not null default false,primary key(organization_id,team_id,user_id),foreign key(organization_id,team_id) references public.organization_teams(organization_id,id),foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id));",
 "create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text);",
 "grant usage on schema public,auth to authenticated,service_role;",
 "grant select on public.organization_memberships,public.profiles to authenticated;",
 "grant all on all tables in schema public to service_role;"
].join("\n");
let checks=0;
const check=async(label,fn)=>{await fn();checks++;console.log("PASS",label);};
const withRole=async(role,uid,fn)=>{
 await db.exec("set role "+role);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
 try{return await fn();}finally{await db.exec("reset role");}
};
const svc=(sql,params)=>withRole("service_role",id(1),()=>db.query(sql,params));
const words=n=>Array.from({length:n},(_,i)=>"evidencia"+i).join(" ");
await db.exec(create);
for(const f of ["20261011110000_course_assignment_drafts","20261024120000_draft_course_content_import","20261024130000_draft_course_practice_flow","20261024140000_draft_course_translations"])
 await db.exec(readFileSync("supabase/sandbox/migrations/"+f+".sql","utf8"));
await db.exec("grant all on all tables in schema public to service_role;");
// Org 10: owner 1, manager 2, learner 3 (reports to 2), learner 4 (no manager). Org 20: owner 9, learner 5.
for(const n of [1,2,3,4,5,9])await db.query("insert into public.profiles(id,status) values($1,'active')",[id(n)]);
for(const n of [10,20])await db.query("insert into public.organizations(id) values($1)",[id(n)]);
for(const [org,user,role,boss] of [[10,1,"owner",null],[10,2,"manager",null],[10,3,"learner",2],[10,4,"learner",null],[20,9,"owner",null],[20,5,"learner",null]])
 await db.query("insert into public.organization_memberships(organization_id,user_id,role,active,reports_to) values($1,$2,$3,true,$4)",[id(org),id(user),role,boss?id(boss):null]);
const payloads=allPayloads();
for(const p of payloads)await svc("select public.import_draft_course_version($1::jsonb)",[JSON.stringify(p)]);
const qbr=payloads.find(p=>p.course_key==="qbr_executive");
const due=(await db.query("select (current_date+30)::text d")).rows[0].d;
const assign=(org,actor,user,course)=>svc("select public.assign_draft_learning_route($1,$2,$3,null,$4,'communication','base',$5)",[id(org),id(actor),id(user),course,due]);
const assignmentOf=async(user,course)=>(await svc("select id from public.organization_course_assignment_drafts where user_id=$1 and course_key=$2",[id(user),course])).rows[0].id;
const submit=(user,assignment,practice,n=400)=>svc("select public.submit_draft_course_practice($1,$2,$3,$4,'EVID-SINT-0001') r",[id(user),assignment,practice,words(n)]);
const review=(actor,assignment,unit,s=[4,4,4,4,4],critical=false)=>svc("select public.review_draft_course_unit($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r",[id(actor),assignment,unit,...s,critical,"Revisión humana con evidencia verificable y criterios de la rúbrica."]);
const u1=qbr.units[0],u2=qbr.units[1];

await check("the seven new courses can be assigned; unknown courses are refused",async()=>{
 await assign(10,2,3,"qbr_executive");await assign(20,9,5,"qbr_executive");
 await assert.rejects(assign(10,2,3,"secret_course"));
});
await check("an unpublished course cannot be read or practised",async()=>{
 assert.equal((await withRole("authenticated",id(3),()=>db.query("select count(*)::int n from public.draft_course_units"))).rows[0].n,0);
 await assert.rejects(submit(3,await assignmentOf(3,"qbr_executive"),u1.practices[0].id),/COURSE_NOT_PUBLISHED/);
});
await svc("select public.approve_draft_course_version('qbr_executive',$1,'Aprobación del propietario')",[qbr.version]);
await svc("update public.draft_course_versions set published=true where course_key='qbr_executive'");
await check("published content is readable only by assigned learners, never answer keys",async()=>{
 assert.equal((await withRole("authenticated",id(3),()=>db.query("select count(*)::int n from public.draft_course_units"))).rows[0].n,15);
 assert.equal((await withRole("authenticated",id(4),()=>db.query("select count(*)::int n from public.draft_course_units"))).rows[0].n,0);
 await assert.rejects(withRole("authenticated",id(3),()=>db.query("select * from public.draft_course_unit_keys")));
});
await check("learners cannot call RPCs or write rows directly",async()=>{
 await assert.rejects(withRole("authenticated",id(3),()=>db.query("select public.submit_draft_course_practice($1,$2,$3,$4,'EVID-SINT-0001')",[id(3),id(1),u1.practices[0].id,words(400)])));
 await assert.rejects(withRole("authenticated",id(3),()=>db.query("insert into public.organization_course_practice_drafts(assignment_id,organization_id,user_id,course_key,version,unit_id,practice_id,answer,evidence_reference) values($1,$2,$2,'x','x','x','xxx',$3,'EVID-SINT-0001')",[id(1),id(3),words(400)])));
});
const a3=await assignmentOf(3,"qbr_executive"),a5=await assignmentOf(5,"qbr_executive");
await check("short answers, unknown practices, other people's assignments and skipped units are refused",async()=>{
 await assert.rejects(submit(3,a3,u1.practices[0].id,50),/ANSWER_TOO_SHORT|INVALID_PRACTICE/);
 await assert.rejects(submit(3,a3,"qbr_executive-p9-u9-e9"),/UNKNOWN_PRACTICE/);
 await assert.rejects(submit(4,a3,u1.practices[0].id),/ASSIGNMENT_UNAVAILABLE/);
 await assert.rejects(submit(3,a3,u2.practices[0].id),/PREVIOUS_UNIT_REQUIRED/);
});
await check("a unit is reviewed only when all five practices are submitted, never by the learner",async()=>{
 for(const p of u1.practices.slice(0,4))await submit(3,a3,p.id);
 await assert.rejects(review(2,a3,u1.unit_id),/UNIT_INCOMPLETE/);
 await submit(3,a3,u1.practices[4].id);
 await assert.rejects(submit(3,a3,u1.practices[4].id),/PRACTICE_ALREADY_SUBMITTED/);
 await assert.rejects(review(3,a3,u1.unit_id),/INDEPENDENT_REVIEW_REQUIRED/);
 await assert.rejects(review(4,a3,u1.unit_id),/REVIEW_NOT_AUTHORIZED/);
 await assert.rejects(review(9,a3,u1.unit_id),/REVIEW_NOT_AUTHORIZED/);
});
await check("low score or critical error requests changes; resubmission and approval unlock the next unit",async()=>{
 assert.equal((await review(2,a3,u1.unit_id,[4,4,4,4,4],true)).rows[0].r,"needs_changes");
 await assert.rejects(submit(3,a3,u2.practices[0].id),/PREVIOUS_UNIT_REQUIRED/);
 for(const p of u1.practices)await submit(3,a3,p.id);
 assert.equal((await review(2,a3,u1.unit_id,[4,4,4,2,4])).rows[0].r,"needs_changes");
 for(const p of u1.practices)await submit(3,a3,p.id);
 assert.equal((await review(1,a3,u1.unit_id,[4,4,4,3,4])).rows[0].r,"approved");
 assert.equal((await svc("select count(*)::int n from public.organization_course_unit_reviews_drafts where assignment_id=$1",[a3])).rows[0].n,3);
 assert.equal((await svc("select max(revision)::int n from public.organization_course_practice_drafts where assignment_id=$1",[a3])).rows[0].n,3);
 assert.equal((await submit(3,a3,u2.practices[0].id)).rows.length,1);
});
await check("tenant isolation: learners see only their own submissions and reviews",async()=>{
 await submit(5,a5,u1.practices[0].id);
 assert.equal((await withRole("authenticated",id(5),()=>db.query("select count(*)::int n from public.organization_course_practice_drafts"))).rows[0].n,1);
 assert.equal((await withRole("authenticated",id(5),()=>db.query("select count(*)::int n from public.organization_course_unit_reviews_drafts"))).rows[0].n,0);
 assert.equal((await withRole("authenticated",id(3),()=>db.query("select count(*)::int n from public.organization_course_unit_reviews_drafts"))).rows[0].n,3);
 await assert.rejects(review(2,a5,u1.unit_id),/REVIEW_NOT_AUTHORIZED/);
});
console.log(checks+" checks passed");
