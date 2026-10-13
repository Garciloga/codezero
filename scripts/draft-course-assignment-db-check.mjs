import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";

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
 "create table public.organization_memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references public.profiles(id),role text not null,display_name text not null default 'Persona de prueba',active boolean not null,reports_to uuid,primary key(organization_id,user_id),foreign key(organization_id,reports_to) references public.organization_memberships(organization_id,user_id));",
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
const denied=fn=>assert.rejects(fn);
const withRole=async(role,uid,fn)=>{
 await db.exec("set role "+role);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
 try{return await fn();}finally{await db.exec("reset role");}
};
try {
 await db.exec(create);
 await db.exec(readFileSync("supabase/sandbox/migrations/20261011110000_course_assignment_drafts.sql","utf8"));
 await db.exec(readFileSync("supabase/sandbox/migrations/20261013010000_team_course_assignment_management.sql","utf8"));
 for(const n of [1,2,3,4,5,6,7,8,9]){
   await db.query("insert into public.profiles(id,status) values($1,$2)",[id(n),n===8?"suspended":"active"]);
 }
 for(const n of [10,20])await db.query("insert into public.organizations(id) values($1)",[id(n)]);
 const members=[
  [10,1,"owner",true,null],[10,2,"manager",true,null],[10,3,"learner",true,2],
  [10,4,"learner",true,null],[20,5,"learner",true,null],[10,6,"supervisor",true,null],
  [10,7,"learner",false,null],[10,8,"learner",true,null],[20,9,"owner",true,null]
 ];
 for(const [org,user,role,active,boss] of members)
  await db.query("insert into public.organization_memberships(organization_id,user_id,role,active,reports_to) values($1,$2,$3,$4,$5)",[id(org),id(user),role,active,boss?id(boss):null]);
 for(const [team,name] of [[101,"Alfa"],[102,"Beta"]])
  await db.query("insert into public.organization_teams(id,organization_id,name) values($1,$2,$3)",[id(team),id(10),name]);
 for(const [team,user] of [[101,3],[102,4],[102,7],[102,8]])
  await db.query("insert into public.organization_team_members(organization_id,team_id,user_id) values($1,$2,$3)",[id(10),id(team),id(user)]);
 for(const [team,user,view,assign] of [[102,2,true,false],[102,6,false,true]])
  await db.query("insert into public.organization_team_grants(organization_id,team_id,user_id,can_view,can_invite,can_assign_courses) values($1,$2,$3,$4,false,$5)",[id(10),id(team),id(user),view,assign]);
 const due=(await db.query("select (current_date+30)::text as due")).rows[0].due;
 const assign=(actor,user,team,org=10)=>withRole("service_role",id(actor),()=>db.query("select public.assign_draft_learning_route($1,$2,$3,$4,$5,$6,$7,$8) as saved",[id(org),id(actor),user?id(user):null,team?id(team):null,"grc_advanced","diagnosis","focused",due]));
 await check("RPC explicitly inaccessible to authenticated clients",async()=>{
   const r=await db.query("select has_function_privilege('authenticated','public.assign_draft_learning_route(uuid,uuid,uuid,uuid,text,text,text,date)','EXECUTE') as allowed");
   assert.equal(r.rows[0].allowed,false);
   await denied(()=>withRole("authenticated",id(3),()=>db.query("select public.assign_draft_learning_route($1,$2,$3,$4,$5,$6,$7,$8)",[id(10),id(3),id(3),null,"grc_advanced","diagnosis","base",due])));
 });
 await check("manager can plan for direct report but not other teams based on view alone",async()=>{
   assert.equal((await assign(2,3,101)).rows[0].saved,1);
   await denied(()=>assign(2,4,102));
 });
 await check("team assignment permission is distinct from view and never leaks companies",async()=>{
   assert.equal((await assign(6,null,102)).rows[0].saved,1);
   await denied(()=>assign(6,3,101));
   await denied(()=>assign(6,5,102));
   await denied(()=>assign(6,5,null,20));
 });
 await check("inactive or suspended targets are excluded even from owner/team assignment",async()=>{
   await denied(()=>assign(1,7,null));
   await denied(()=>assign(1,8,null));
   await denied(()=>assign(1,5,null));
   assert.equal((await assign(1,4,null)).rows[0].saved,1);
 });
 await check("revoking the separate permission immediately stops delegated assignment",async()=>{
   await db.query("update public.organization_team_grants set can_assign_courses=false where user_id=$1",[id(6)]);
   await denied(()=>assign(6,4,102));
 });
 await check("RLS returns only active employee's own records",async()=>{
   const own3=await withRole("authenticated",id(3),()=>db.query("select user_id from public.organization_course_assignment_drafts"));
   const own4=await withRole("authenticated",id(4),()=>db.query("select user_id from public.organization_course_assignment_drafts"));
   const other=await withRole("authenticated",id(5),()=>db.query("select user_id from public.organization_course_assignment_drafts"));
   assert.ok(own3.rows.length>=1&&own3.rows.every(r=>r.user_id===id(3)));
   assert.ok(own4.rows.length>=1&&own4.rows.every(r=>r.user_id===id(4)));
   assert.equal(other.rows.length,0);
 });
 await check("course draft has no effect on real learning assignment records",async()=>{
   assert.equal((await db.query("select count(*)::integer as n from public.learning_assignments")).rows[0].n,0);
 });

 // Persistent, server-reviewed decision chain: still only sandbox-draft progress.
 await check("draft decision RPCs cannot be called by authenticated clients",async()=>{
   for(const sig of [
     "public.submit_draft_course_decision(uuid,uuid,int,int,int,text,text,text)",
     "public.review_draft_course_decision(uuid,uuid,int,int,int,int,int,boolean,text)"
   ]){
     const r=await db.query("select has_function_privilege('authenticated',$1,'EXECUTE') as allowed",[sig]);
     assert.equal(r.rows[0].allowed,false,sig);
   }
   const table=await db.query("select has_table_privilege('authenticated','public.organization_course_decision_drafts','INSERT') as allowed");
   assert.equal(table.rows[0].allowed,false);
 });
 const a=(await db.query("select id from public.organization_course_assignment_drafts where user_id=$1 and organization_id=$2 limit 1",[id(3),id(10)])).rows[0].id;
 const learner4=(await db.query("select id from public.organization_course_assignment_drafts where user_id=$1 and organization_id=$2 limit 1",[id(4),id(10)])).rows[0].id;
 const essay="He verificado que los datos disponibles no distinguen correlación de causalidad. Comparo las alternativas según el impacto, la autorización del responsable, los riesgos de privacidad y la evidencia faltante. Propondría una prueba acotada y reversible, con métricas y seguimiento documentados.";
 const submit=(actor,assignment,level,unit,phase,reason=essay)=>withRole("service_role",id(actor),()=>db.query(
   "select public.submit_draft_course_decision($1,$2,$3,$4,$5,$6,$7,$8) as decision",
   [id(actor),assignment,level,unit,phase,"b",reason,"registro-caso-sintetico-"+level+"-"+unit+"-"+phase]));
 const review=(actor,decision,scores=[4,4,3,3,3],critical=false)=>withRole("service_role",id(actor),()=>db.query(
   "select public.review_draft_course_decision($1,$2,$3,$4,$5,$6,$7,$8,$9) as result",
   [id(actor),decision,...scores,critical,"He cotejado la evidencia contra el caso sintético, el cálculo, las alternativas, las restricciones de autorización y la defensa de la decisión."]));
 let first,second;
 await check("learner submits only own assigned case and cannot skip a pending phase",async()=>{
   await denied(()=>submit(3,learner4,1,1,1));
   await denied(()=>submit(4,a,1,1,1));
   await denied(()=>submit(3,a,1,1,2));
   await denied(()=>submit(3,a,2,1,1));
   await denied(()=>submit(3,a,1,2,1));
   await denied(()=>submit(3,a,1,1,1,"Terminé"));
   first=(await submit(3,a,1,1,1)).rows[0].decision;
   await denied(()=>submit(3,a,1,1,1));
 });
 await check("review requires active independent supervisor within own reporting scope",async()=>{
   await denied(()=>review(3,first));
   await denied(()=>review(6,first));
   await denied(()=>review(9,first));
   assert.equal((await review(2,first)).rows[0].result,"approved");
   await denied(()=>review(2,first));
 });
 await check("phase 2 opens only after phase 1 approved; low scores request changes",async()=>{
   second=(await submit(3,a,1,1,2)).rows[0].decision;
   assert.equal((await review(2,second,[3,3,3,3,3])).rows[0].result,"needs_changes");
   await denied(()=>submit(3,a,1,1,3));
   const retry=(await submit(3,a,1,1,2)).rows[0].decision;
   assert.equal(retry,second);
   const state=await db.query("select revision,status from public.organization_course_decision_drafts where id=$1",[second]);
   assert.equal(state.rows[0].revision,2);
   assert.equal(state.rows[0].status,"submitted");
   assert.equal((await review(2,second,[4,4,4,4,4])).rows[0].result,"approved");
   const reviews=await db.query("select decision_revision,decision_status from public.organization_course_decision_reviews_drafts where decision_id=$1 order by decision_revision",[second]);
   assert.deepEqual(reviews.rows.map(x=>x.decision_revision),[1,2]);
   assert.deepEqual(reviews.rows.map(x=>x.decision_status),["needs_changes","approved"]);
 });
 await check("immutable approved decisions, revocations, RLS and production progress isolation",async()=>{
   await denied(()=>submit(3,a,1,1,2));
   const self=await withRole("authenticated",id(3),()=>db.query("select id from public.organization_course_decision_drafts"));
   const elsewhere=await withRole("authenticated",id(4),()=>db.query("select id from public.organization_course_decision_drafts"));
   const ownReviews=await withRole("authenticated",id(3),()=>db.query("select id from public.organization_course_decision_reviews_drafts"));
   assert.equal(self.rows.length,2);
   assert.equal(elsewhere.rows.length,0);
   assert.equal(ownReviews.rows.length,3);
   await db.query("update public.organization_course_assignment_drafts set status='revoked' where id=$1",[a]);
   await denied(()=>submit(3,a,1,1,3));
   assert.equal((await db.query("select count(*)::int as n from public.learning_assignments")).rows[0].n,0);
 });


 const overview=(actor,org=10,limit=100,offset=0)=>withRole("service_role",id(actor),()=>
  db.query("select * from public.list_draft_course_assignments($1,$2,$3,$4)",
   [id(org),id(actor),limit,offset]));
 const revoke=(actor,assignment,org=10)=>withRole("service_role",id(actor),()=>
  db.query("select public.revoke_draft_course_assignment($1,$2,$3) as changed",
   [id(org),id(actor),assignment]));
 await check("assignment ledger and cancellation are privileged server-only capabilities",async()=>{
   for(const sig of [
     "public.list_draft_course_assignments(uuid,uuid,int,int)",
     "public.revoke_draft_course_assignment(uuid,uuid,uuid)"]){
     const r=await db.query("select has_function_privilege('authenticated',$1,'EXECUTE') as allowed",[sig]);
     assert.equal(r.rows[0].allowed,false,sig);
   }
   const events=await db.query("select has_table_privilege('authenticated','public.organization_course_assignment_events_drafts','SELECT') as allowed");
   assert.equal(events.rows[0].allowed,false);
 });
 await check("assignment list is scoped to company, direct reports and explicit grants",async()=>{
   const owner=(await overview(1)).rows;
   const manager=(await overview(2)).rows;
   const otherOrg=(await overview(9,20)).rows;
   assert.ok(owner.length>=2);
   assert.ok(manager.length>=1&&manager.every(x=>x.user_id===id(3)));
   assert.equal(otherOrg.length,0);
   await denied(()=>overview(3));
   await denied(()=>overview(1,20));
   await denied(()=>overview(1,10,0));
   await denied(()=>overview(1,10,100,-1));
   assert.equal((await overview(1,10,1,0)).rows.length,1);
 });
 await check("cancel only authorized assignments; repeats are idempotent",async()=>{
   await denied(()=>revoke(2,learner4));
   await denied(()=>revoke(9,learner4));
   await denied(()=>revoke(1,learner4,20));
   await denied(()=>revoke(3,learner4));
   await db.query("update public.organization_team_grants set can_assign_courses=true where user_id=$1",[id(6)]);
   assert.equal((await revoke(6,learner4)).rows[0].changed,true);
   assert.equal((await revoke(6,learner4)).rows[0].changed,false);
   assert.equal((await db.query("select status from public.organization_course_assignment_drafts where id=$1",[learner4])).rows[0].status,"revoked");
   const events=await db.query("select event_type,actor_id from public.organization_course_assignment_events_drafts where assignment_id=$1 order by created_at",[learner4]);
   assert.ok(events.rows.some(e=>e.event_type==="revoked"&&e.actor_id===id(6)));
   assert.equal((await db.query("select count(*)::int as n from public.learning_assignments")).rows[0].n,0);
 });
 await check("reassignment reactivates the same plan, without granting production progress",async()=>{
   assert.equal((await assign(1,4,null)).rows[0].saved,1);
   const plan=await db.query("select id,status from public.organization_course_assignment_drafts where user_id=$1 and organization_id=$2",[id(4),id(10)]);
   assert.equal(plan.rows[0].id,learner4);
   assert.equal(plan.rows[0].status,"draft");
   const events=await db.query("select event_type from public.organization_course_assignment_events_drafts where assignment_id=$1",[learner4]);
   assert.ok(events.rows.some(e=>e.event_type==="updated"));
   assert.equal((await db.query("select count(*)::int as n from public.learning_assignments")).rows[0].n,0);
 });

 console.log("Course assignment isolated database checks:",checks,"passed");
}finally{await db.close();}
