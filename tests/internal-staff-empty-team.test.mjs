import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('first invitation on an empty team, then academic.edit, using the shipped migration',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
  create type public.user_role as enum('user','owner');
  create table auth.users(id uuid primary key,email text);
  create table public.profiles(id uuid primary key,email text not null,full_name text,role public.user_role not null default 'user',status text not null default 'active',deleted_at timestamptz);
  create table public.admin_audit_log(id bigserial primary key,actor_user_id uuid,action text not null,target_type text,target_id text,metadata jsonb not null default '{}'::jsonb,created_at timestamptz default now());
  create table public.platform_staff(user_id uuid primary key references public.profiles(id),role_key text not null,active boolean not null default true,created_by uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
  create table public.platform_staff_role_grants(user_id uuid references public.platform_staff(user_id),role_key text,granted_by uuid,primary key(user_id,role_key));
  create table public.platform_permission_overrides(user_id uuid references public.profiles(id),permission_key text,effect text not null,updated_by uuid,updated_at timestamptz not null default now(),primary key(user_id,permission_key));
  insert into auth.users values('${id(1)}','a@example.test'),('${id(2)}','b@example.test'),('${id(3)}','c@example.test');
  insert into public.profiles(id,email,role) values('${id(1)}','a@example.test','owner'),('${id(2)}','b@example.test','user'),('${id(3)}','c@example.test','user');`);
  const sql=read('supabase/migrations/20261226110000_internal_staff_academic_permissions.sql');
  await db.exec(sql);await db.exec(sql);
  const invite=(actor,target,role='academic')=>db.query('select public.platform_complete_staff_invitation($1::uuid,$2::uuid,$3,$4)',[actor,target,'Persona de prueba',role]);
  const allow=(actor,target,permission)=>db.query("select public.platform_apply_staff_change($1::uuid,$2::uuid,'permission',null,$3,'allow')",[actor,target,permission]);
  await assert.rejects(()=>invite(id(2),id(3)),/INVITE_NOT_AUTHORIZED/);
  await assert.rejects(()=>allow(id(1),id(2),'academic.edit'),/STAFF_NOT_FOUND/);
  await invite(id(1),id(2));
  await assert.rejects(()=>invite(id(1),id(2)),/STAFF_ALREADY_EXISTS/);
  await assert.rejects(()=>allow(id(2),id(2),'academic.approve'),/OWNER_REQUIRED/);
  await assert.rejects(()=>allow(id(1),id(2),'academic.other'),/INVALID_PERMISSION/);
  await allow(id(1),id(2),'academic.edit');
  assert.deepEqual((await db.query('select permission_key,effect from public.platform_permission_overrides')).rows,[{permission_key:'academic.edit',effect:'allow'}]);
  assert.deepEqual((await db.query('select action from public.admin_audit_log order by id')).rows.map(r=>r.action),['platform.staff.invited','platform.staff.role_granted','platform.staff.permission_changed']);
  for(const role of ['anon','authenticated'])for(const fn of ['platform_complete_staff_invitation(uuid,uuid,text,text)','platform_apply_staff_change(uuid,uuid,text,text,text,text)'])
   assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') ok',[role,'public.'+fn])).rows[0].ok,false);
  await db.exec(read('supabase/rollbacks/20261226110000_internal_staff_academic_permissions.down.sql'));
  assert.equal((await db.query('select count(*)::int n from public.platform_staff')).rows[0].n,1);
 }finally{await db.close();}
});
