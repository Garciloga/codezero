import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const sql=readFileSync(new URL('../supabase/migrations/20261109230214_company_employee_module_permissions.sql',import.meta.url),'utf8');
test('actual permission migration: tenant owner/admin, full employee, Pocket employee and outsider matrix',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create table auth.users(id uuid primary key);
   create table public.organizations(id uuid primary key,active boolean not null);
   create table public.organization_memberships(organization_id uuid references organizations,user_id uuid references auth.users,role text,active boolean,primary key(organization_id,user_id));
   grant usage on schema public,auth to service_role,authenticated,anon;
   grant select on public.organizations to service_role;
   grant select,update on public.organization_memberships to service_role;
   insert into auth.users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,8) i;
   insert into organizations values('${id(101)}',true),('${id(102)}',true);
   insert into organization_memberships values
    ('${id(101)}','${id(1)}','owner',true),('${id(101)}','${id(2)}','admin',true),
    ('${id(101)}','${id(3)}','employee',true),('${id(101)}','${id(4)}','employee',true),
    ('${id(102)}','${id(5)}','owner',true),('${id(102)}','${id(6)}','employee',true),
    ('${id(101)}','${id(7)}','admin',false);`);
  await db.exec(sql);
  const set=(org,actor,target,view=true,edit=false)=>db.query('select public.set_company_module_permission($1,$2,$3,$4,$5,$6)',[id(org),id(actor),id(target),'time_off',view,edit]);
  await db.exec('set role service_role');
  for(const actor of [1,2]){
   for(const target of [3,4])await set(101,actor,target,true,actor===2);
  }
  const before=(await db.query('select count(*)::int as n from organization_member_permission_audit')).rows[0].n;
  await set(101,2,3,true,true);
  assert.equal((await db.query('select count(*)::int as n from organization_member_permission_audit')).rows[0].n,before,'same permission is an audited no-op');
  for(const actor of [3,4,5,7,8])await assert.rejects(set(101,actor,3),/FORBIDDEN/);
  await assert.rejects(set(102,1,6),/FORBIDDEN/);
  await assert.rejects(set(101,1,6),/MEMBER_NOT_FOUND/);
  for(const target of [1,2])await assert.rejects(set(101,1,target),/PROTECTED_ADMIN_ROLE/);
  await assert.rejects(set(101,1,3,false,true),/INVALID_PERMISSION/);
  assert.equal((await db.query('select count(*)::int as n from organization_member_module_permissions where organization_id=$1',[id(102)])).rows[0].n,0,'tenant B untouched');
  const history=(await db.query('select * from organization_member_permission_audit')).rows;
  assert.equal(history.length,4);assert.ok(history.every(r=>r.organization_id===id(101)&&[id(1),id(2)].includes(r.actor_user_id)));
  await db.exec('reset role');await db.query('update organizations set active=false where id=$1',[id(101)]);
  await db.exec('set role service_role');await assert.rejects(set(101,1,3),/FORBIDDEN/);
  for(const role of ['authenticated','anon']){
   await db.exec(`reset role;set role ${role}`);
   await assert.rejects(set(101,1,3),/permission denied/);
   await assert.rejects(db.query('select * from organization_member_module_permissions'),/permission denied/);
   await assert.rejects(db.query('select * from organization_member_permission_audit'),/permission denied/);
  }
 }finally{await db.close();}
});
