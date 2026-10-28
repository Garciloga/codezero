import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
export const owner='11111111-1111-4111-8111-111111111111';
export const reviewer='22222222-2222-4222-8222-222222222222';
export const outsider='33333333-3333-4333-8333-333333333333';
export async function academicDatabase(path){
 const db=new PGlite(path);
 try{
  // Minimal pre-existing platform tables. The complete, unmodified academic
  // production migration is then installed, including RLS, triggers and reviews.
  await db.exec(`
   create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema codezero_private;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.profiles(id uuid primary key,status text not null,role text not null,full_name text,plan_name text);
   create table public.organizations(id uuid primary key,active boolean not null default true);
   create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text,display_name text,primary key(organization_id,user_id));
   create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text,activity_type text constraint learning_assignments_activity_type_check check(activity_type in ('lesson','exam','project')),activity_id bigint,title text,competency text,primary key(organization_id,user_id,activity_key));
   create table public.learning_evidence(organization_id uuid,user_id uuid,activity_key text,completed boolean,score integer,observed_at timestamptz default now(),primary key(organization_id,user_id,activity_key));
   create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid);
   create table public.organization_audit_log(organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
   insert into public.profiles(id,status,role) values('${owner}','active','learner'),('${reviewer}','active','admin'),('${outsider}','active','learner');
   grant usage on schema auth,codezero_private to authenticated,service_role;
   grant select on codezero_private.organization_access to authenticated;
   grant all on all tables in schema public,codezero_private to service_role;
  `);
  const root=new URL('../../',import.meta.url);
  for(const file of ['supabase/migrations/20261008044128_production_role_training_and_project_approval.sql','supabase/migrations/20261028045100_detroid_attempt_store.sql','supabase/migrations/20261028045101_detroid_academic_evidence.sql'])await db.exec(await readFile(new URL(file,root),'utf8'));
  await db.exec('set role service_role');return db;
 }catch(error){await db.close();throw error;}
}
