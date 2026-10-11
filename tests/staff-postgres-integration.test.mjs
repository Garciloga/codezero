import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('staff permission/role updates are owner-only and audit-atomic in PGlite',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create table public.profiles(id uuid primary key,role text,status text,deleted_at timestamptz);
  create table public.admin_audit_log(id bigint generated always as identity primary key,
   actor_user_id uuid,action text not null,target_type text,target_id text,metadata jsonb not null default '{}'::jsonb,created_at timestamptz default now());
  insert into public.profiles(id,role,status) values
   ('${id(1)}','owner','active'),('${id(2)}','student','active'),
   ('${id(3)}','student','active'),('${id(4)}','owner','active');
  grant usage on schema public to service_role;
  grant insert on public.admin_audit_log to service_role;
  grant usage on sequence public.admin_audit_log_id_seq to service_role;`);
  for(const f of ['20261011121000_internal_rbac_finance_mx_draft.sql',
                  '20261011130000_internal_staff_multirole_draft.sql',
                  '20261011131500_staff_atomic_actions_draft.sql']){
   await db.exec(readFileSync(new URL('../supabase/drafts/2026-10/'+f,import.meta.url),'utf8'));
  }
  await db.query('insert into public.platform_staff(user_id,role_key,created_by) values($1,$2,$3)',[id(2),'support',id(1)]);
  const stmt='select public.platform_apply_staff_change($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text)';
  const act=(owner,target,action,role=null,permission=null,effect=null)=>db.query(stmt,[owner,target,action,role,permission,effect]);
  await assert.rejects(()=>act(id(2),id(3),'permission',null,'finance.view','allow'));
  await assert.rejects(()=>act(id(1),id(4),'role','finance'));
  await assert.rejects(()=>act(id(1),id(3),'permission',null,'finance.view','allow'));
  await assert.rejects(()=>act(id(1),id(2),'permission',null,'customer.learning.view','allow'));
  await act(id(1),id(2),'grant_role','finance');
  await act(id(1),id(2),'permission',null,'finance.write','deny');
  const grants=(await db.query('select role_key from public.platform_staff_role_grants')).rows.map(x=>x.role_key);
  assert.deepEqual(grants,['finance']);
  const denies=(await db.query('select effect from public.platform_permission_overrides where user_id=$1',[id(2)])).rows;
  assert.deepEqual(denies,[{effect:'deny'}]);
  await db.exec(`create function public.reject_staff_audit() returns trigger language plpgsql as
   $$begin raise exception 'AUDIT_DOWN'; end$$;
   create trigger staff_audit_failure before insert on public.admin_audit_log for each row
   when (new.action='platform_staff_revoke') execute function public.reject_staff_audit();`);
  await assert.rejects(()=>act(id(1),id(2),'revoke'));
  const after=(await db.query('select active from public.platform_staff where user_id=$1',[id(2)])).rows[0];
  assert.equal(after.active,true,'staff revoke must roll back when audit fails');
  await db.exec('drop trigger staff_audit_failure on public.admin_audit_log;');
  await act(id(1),id(2),'revoke');
  const suspended=(await db.query('select active from public.platform_staff where user_id=$1',[id(2)])).rows[0];
  assert.equal(suspended.active,false);
 }finally{await db.close()}
});