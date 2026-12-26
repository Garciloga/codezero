import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {allPayloads} from "./draft-course-import-payload.mjs";

// Applies the single production migration to a clean base schema in an ephemeral in-memory database.
const db=new PGlite();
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
const svc=async(sql,params)=>{await db.exec("set role service_role");try{return await db.query(sql,params);}finally{await db.exec("reset role");}};
await db.exec(create);
await check("production migration applies cleanly on the base schema",async()=>{
 await db.exec(readFileSync("supabase/migrations/20261025160000_draft_courses_practice_flow.sql","utf8"));
 await db.exec("grant all on all tables in schema public to service_role;");
 const r=(await db.query("select count(*)::int n from pg_policies where tablename in ('draft_course_units','draft_course_versions')")).rows[0];
 assert.equal(r.n,2);
});
const payloads=allPayloads();
await check("imports the 19 courses with translations",async()=>{
 for(const p of payloads)assert.equal((await svc("select public.import_draft_course_version($1::jsonb) r",[JSON.stringify(p)])).rows[0].r,"imported");
 assert.equal((await svc("select count(*)::int n from public.draft_course_units")).rows[0].n,351);
 assert.equal((await svc("select count(*)::int n from public.draft_course_units where translations ?& array['en','pt','fr']")).rows[0].n,105);
});
await check("publishing requires the owner's recorded approval",async()=>{
 const p=payloads[0];
 await assert.rejects(svc("select public.publish_draft_course_version($1,$2)",[p.course_key,p.version]),/APPROVAL_REQUIRED/);
 for(const c of payloads){
  await svc("select public.approve_draft_course_version($1,$2,'Aprobación del propietario')",[c.course_key,c.version]);
  await svc("select public.publish_draft_course_version($1,$2)",[c.course_key,c.version]);
 }
 assert.equal((await svc("select count(*)::int n from public.draft_course_versions where published")).rows[0].n,19);
});
await check("authenticated users cannot call import, approval or publication",async()=>{
 for(const fn of ["import_draft_course_version(jsonb)","approve_draft_course_version(text,text,text)","publish_draft_course_version(text,text)","submit_draft_course_practice(uuid,uuid,text,text,text)","review_draft_course_unit(uuid,uuid,text,int,int,int,int,int,boolean,text)"])
  assert.equal((await db.query("select has_function_privilege('authenticated','public."+fn+"','EXECUTE') a")).rows[0].a,false,fn);
});
console.log(checks+" checks passed");
