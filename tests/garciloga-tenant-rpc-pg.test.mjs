/** PGlite regression on synthetic tenants. No cloud URLs, keys or real users. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const remediation=readFileSync(new URL(
  '../supabase/drafts/2026-10/tenant_workspace_access_remediation.DRAFT.sql',
  import.meta.url),'utf8');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

async function fixture() {
 const db=new PGlite();
 await db.exec(`
  CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA codezero_private;
  GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
  GRANT USAGE ON SCHEMA codezero_private TO service_role;
  CREATE TABLE public.organizations(id uuid PRIMARY KEY,active boolean NOT NULL);
  CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
  CREATE TABLE public.organization_memberships(
   organization_id uuid NOT NULL,user_id uuid NOT NULL,
   display_name text NOT NULL,role text NOT NULL,reports_to uuid,
   active boolean NOT NULL,job_title text,
   PRIMARY KEY(organization_id,user_id));
  CREATE TABLE codezero_private.organization_access(
   organization_id uuid NOT NULL,viewer_id uuid NOT NULL,target_id uuid NOT NULL,
   can_manage boolean NOT NULL, PRIMARY KEY(organization_id,viewer_id,target_id));
  CREATE TABLE public.exam_attempts(user_id uuid,exam_id bigint,passed boolean);
  CREATE TABLE public.level_exams(id bigint,level_id bigint);
  CREATE TABLE public.levels(id bigint,level_number integer);
  GRANT SELECT ON ALL TABLES IN SCHEMA public,codezero_private TO service_role;
  CREATE FUNCTION public.workspace_directory(p_org uuid,p_actor uuid)
  RETURNS TABLE(user_id uuid,display_name text,role text,reports_to uuid,active boolean,job_title text)
  LANGUAGE sql AS $stub$SELECT user_id,display_name,role,reports_to,active,job_title
   FROM public.organization_memberships WHERE organization_id=p_org$stub$;
  CREATE FUNCTION public.workspace_current_levels(p_org uuid,p_actor uuid)
  RETURNS TABLE(user_id uuid,current_level integer)
  LANGUAGE sql AS $stub$SELECT user_id,1 FROM public.organization_memberships
   WHERE organization_id=p_org$stub$;
 `);
 await db.query("select set_config('garciloga.local_qa_explicit',$1,false)",['garciloga-codezero-workspace-sandbox']);
 await db.query('INSERT INTO public.organizations VALUES ($1,true),($2,true)',[id(10),id(20)]);
 for(const n of [1,2,3,4,5,6,7,8,9,11])await db.query('INSERT INTO public.profiles VALUES($1,$2)',[id(n),n===7?'suspended':'active']);
 const members=[
  [10,1,'Alice','owner',null,true],
  [10,2,'Bruno','manager',id(1),true],
  [10,3,'Carla','learner',id(2),true],
  [10,4,'Dario','learner',id(1),true],
  [10,7,'Erika','learner',id(1),true],
  [10,8,'Hugo','supervisor',id(2),true],
  [10,9,'Ines','learner',id(8),true],
  [10,11,'Julia','admin',id(1),true],
  [20,5,'Fran','owner',null,true],
  [20,6,'Gina','learner',id(5),true]
 ];
 for(const [org,user,name,role,reports,active] of members){
  await db.query('INSERT INTO public.organization_memberships VALUES($1,$2,$3,$4,$5,$6,NULL)',
   [id(org),id(user),name,role,reports,active]);
 }
 for(const [org,viewer,targets] of [
  [10,1,[1,2,3,4,7,8,9,11]], [10,11,[1,2,3,4,7,8,9,11]],
  [10,2,[2,3,8,9]], [10,8,[8,9]], [10,9,[9]], [10,3,[3]], [10,4,[4,3]],
  [10,7,[7]], [20,5,[5,6]], [20,6,[6]]
 ]){
  for(const target of targets) await db.query(
   'INSERT INTO codezero_private.organization_access VALUES($1,$2,$3,$4)',
   [id(org),id(viewer),id(target),viewer===1||viewer===5||viewer===11]);
 }
 await db.exec(remediation);
 return db;
}
async function as(db,role,fn){
 await db.exec('BEGIN');
 try{await db.exec('SET LOCAL ROLE '+role);const result=await fn();await db.exec('COMMIT');return result;}
 catch(error){await db.exec('ROLLBACK');throw error;}
}
const roster=(db,org,actor)=>as(db,'service_role',()=>db.query(
 'SELECT user_id FROM public.workspace_directory($1,$2)',[id(org),id(actor)]));
const levels=(db,org,actor)=>as(db,'service_role',()=>db.query(
 'SELECT user_id FROM public.workspace_current_levels($1,$2)',[id(org),id(actor)]));
const ids=rows=>rows.map(r=>r.user_id).sort();

test('PGlite: manager and learner directories/levels are scoped by tenant and hierarchy',async()=>{
 const db=await fixture();
 try{
  assert.deepEqual(ids((await roster(db,10,1)).rows),[1,2,3,4,8,9,11].map(id).sort());
  assert.deepEqual(ids((await roster(db,10,11)).rows),[1,2,3,4,8,9,11].map(id).sort());
  assert.deepEqual(ids((await roster(db,10,2)).rows),[2,3,8,9].map(id).sort());
  assert.deepEqual(ids((await roster(db,10,8)).rows),[8,9].map(id).sort());
  assert.deepEqual(ids((await roster(db,10,9)).rows),[id(9)]);
  assert.deepEqual(ids((await roster(db,10,4)).rows),[3,4].map(id).sort());
  assert.deepEqual(ids((await roster(db,10,3)).rows),[id(3)]);
  assert.deepEqual(ids((await roster(db,20,5)).rows),[5,6].map(id).sort());
  assert.deepEqual(ids((await levels(db,10,2)).rows),[2,3,8,9].map(id).sort());
  assert.deepEqual(ids((await levels(db,10,8)).rows),[8,9].map(id).sort());
  assert.deepEqual(ids((await levels(db,10,3)).rows),[id(3)]);
  assert.deepEqual(ids((await levels(db,20,6)).rows),[id(6)]);
 }finally{await db.close()}
});
test('PGlite: wrong organization, suspended actor, deactivated org and stale access fail closed',async()=>{
 const db=await fixture();
 try{
  await assert.rejects(()=>roster(db,10,5),/FORBIDDEN/);
  await assert.rejects(()=>levels(db,20,1),/FORBIDDEN/);
  await assert.rejects(()=>roster(db,10,7),/FORBIDDEN/);
  await db.query('UPDATE public.organization_memberships SET active=false WHERE organization_id=$1 AND user_id=$2',[id(10),id(2)]);
  await assert.rejects(()=>roster(db,10,2),/FORBIDDEN/);
  await assert.rejects(()=>levels(db,10,2),/FORBIDDEN/);
  await db.query('UPDATE public.organizations SET active=false WHERE id=$1',[id(10)]);
  await assert.rejects(()=>roster(db,10,1),/FORBIDDEN/);
  await assert.rejects(()=>levels(db,10,1),/FORBIDDEN/);
 }finally{await db.close()}
});
test('PGlite: authenticated/anon cannot invoke privileged directory RPCs',async()=>{
 const db=await fixture();
 try{
  for(const role of ['anon','authenticated'])
  for(const fn of ['workspace_directory','workspace_current_levels']){
   const allowed=await db.query("SELECT has_function_privilege($1,$2,'EXECUTE') AS value",
    [role,'public.'+fn+'(uuid,uuid)']);
   assert.equal(allowed.rows[0].value,false);
   await assert.rejects(()=>as(db,role,()=>db.query(
    'SELECT * FROM public.'+fn+'($1,$2)',[id(10),id(1)])),/permission denied/i);
  }
 }finally{await db.close()}
});
