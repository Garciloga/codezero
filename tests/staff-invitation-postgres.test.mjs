import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('staff invitation completes profile/staff/audit as one PostgreSQL transaction',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create table public.profiles(id uuid primary key,role text,status text,deleted_at timestamptz,full_name text,plan_name text);
   create table public.admin_audit_log(id bigint generated always as identity primary key,
     actor_user_id uuid,action text not null,target_type text,target_id text,
     metadata jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
   insert into public.profiles(id,role,status) values
    ('${id(1)}','owner','active'),('${id(2)}','student','active'),('${id(3)}','student','active');
   grant usage on schema public to service_role;
   grant insert on public.admin_audit_log to service_role;
   grant usage on sequence public.admin_audit_log_id_seq to service_role;
   create function public.owner_grant_user_access(p_actor uuid,p_target uuid,p_name text,p_plan text)
   returns void language plpgsql as $$ begin
      if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
        then raise exception 'FORBIDDEN'; end if;
      update public.profiles set full_name=p_name,plan_name=p_plan where id=p_target and role='student';
      if not found then raise exception 'INVALID_TARGET'; end if;
      insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
      values(p_actor,'owner_user_created','profile',p_target::text,jsonb_build_object('plan_name',p_plan));
   end $$;`);
  for(const f of ['20261011121000_internal_rbac_finance_mx_draft.sql',
                  '20261011132000_staff_invitation_atomic_draft.sql'])
   await db.exec(readFileSync(new URL('../supabase/drafts/2026-10/'+f,import.meta.url),'utf8'));
  const rpc='select public.platform_complete_staff_invitation($1::uuid,$2::uuid,$3::text,$4::text)';
  await assert.rejects(()=>db.query(rpc,[id(3),id(2),'Colaborador Prueba','support']));
  await db.query(rpc,[id(1),id(2),'Colaborador Prueba','support']);
  assert.equal((await db.query('select count(*)::int AS n from public.platform_staff')).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int AS n from public.admin_audit_log where action in ('staff_invited','owner_user_created')")).rows[0].n,2);
  await db.exec(`create function public.reject_staff_invite() returns trigger language plpgsql as
    $$begin raise exception 'AUDIT_DOWN'; end$$;
    create trigger staff_invite_failure before insert on public.admin_audit_log
    for each row when (new.action='staff_invited') execute function public.reject_staff_invite();`);
  await assert.rejects(()=>db.query(rpc,[id(1),id(3),'Otro Colaborador','finance']));
  assert.equal((await db.query('select count(*)::int AS n from public.platform_staff')).rows[0].n,1);
  assert.equal((await db.query('select full_name from public.profiles where id=$1',[id(3)])).rows[0].full_name,null);
 } finally {await db.close()}
});
test('Auth-created invitation has compensation for failed staff transaction',()=>{
 const route=readFileSync(new URL('../app/api/internal/staff/route.ts',import.meta.url),'utf8');
 assert.match(route,/platform_complete_staff_invitation/);
 assert.match(route,/admin\.auth\.admin\.deleteUser\(invited\.user\.id\)/);
 assert.match(route,/isEmailDeliveryRateLimited\(inviteError\)/,'classify provider 429 in staff invitation flow');
 assert.match(route,/EMAIL_RATE_LIMITED/,'return a distinct throttle code instead of claiming delivery');
 assert.match(route,/status:throttled\?429:409/,'use HTTP 429 when email sending is rate-limited');
});
