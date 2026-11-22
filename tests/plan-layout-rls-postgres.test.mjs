import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {readPlanLayoutContext} from '../lib/plan-layout-server.ts';
import {composeLayout} from '../lib/plan-layout-composer.ts';

/**
 * Cross-tenant security for the adaptive layout, against the REAL SQL of
 * migration 20261107090000 (tables, security-definer helpers, RLS and policies).
 * Only the statements the layout reads are extracted; nothing is copied by hand.
 */
const MIGRATION=fs.readFileSync('supabase/migrations/20261107090000_commercial_modules_entitlements.sql','utf8');
const pick=re=>{const m=MIGRATION.match(re);assert.ok(m,'statement missing in migration: '+re);return m[0];};
const STATEMENTS=[
 /create table public\.organization_module_entitlements \([\s\S]*?\n\);/,
 /create table public\.organization_module_seats \([\s\S]*?\n\);/,
 /alter table public\.organization_module_entitlements enable row level security;/,
 /alter table public\.organization_module_seats enable row level security;/,
 /create function codezero_private\.commercial_member[\s\S]*?\n\$\$;/,
 /create function codezero_private\.commercial_admin[\s\S]*?\n\$\$;/,
 /create function codezero_private\.commercial_staff[\s\S]*?\n\$\$;/,
 /create policy module_ent_member_read[\s\S]*?\);\n/,
 /create policy module_seats_read[\s\S]*?\)\);\n/,
].map(pick);

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ORG_A=id(100),ORG_B=id(200);
const OWNER_A=1,EMP_A=2,EMP_A_NOSEAT=3,OWNER_B=4,OUTSIDER=5;
const FUTURE='2999-01-01T00:00:00Z';

async function setup(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;
  create schema codezero_private;
  create table public.organizations(id uuid primary key,active boolean not null default true);
  create table public.profiles(id uuid primary key,status text not null,role text not null default 'learner');
  create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references public.profiles,role text not null,active boolean not null default true,primary key(organization_id,user_id));
  grant usage on schema public,auth,codezero_private to authenticated;`);
 for(const s of STATEMENTS)await db.exec(s);
 await db.exec(`grant select on public.organization_module_entitlements,public.organization_module_seats to authenticated;
  grant execute on function codezero_private.commercial_member(uuid,uuid),codezero_private.commercial_admin(uuid,uuid),codezero_private.commercial_staff(uuid) to authenticated;
  insert into organizations values('${ORG_A}',true),('${ORG_B}',true);
  insert into profiles(id,status) values${[OWNER_A,EMP_A,EMP_A_NOSEAT,OWNER_B,OUTSIDER].map(n=>`('${id(n)}','active')`).join(',')};
  insert into organization_memberships values('${ORG_A}','${id(OWNER_A)}','owner',true),('${ORG_A}','${id(EMP_A)}','learner',true),('${ORG_A}','${id(EMP_A_NOSEAT)}','learner',true),('${ORG_B}','${id(OWNER_B)}','owner',true);
  insert into organization_module_entitlements values
   ('${ORG_A}','plan_enterprise',10,'${FUTURE}',true,'{contract}',now()),
   ('${ORG_A}','time_tracking',0,'${FUTURE}',true,'{contract}',now()),
   ('${ORG_B}','plan_pro',0,'${FUTURE}',true,'{stripe}',now()),
   ('${ORG_B}','talent_search',0,'${FUTURE}',true,'{stripe}',now());
  insert into organization_module_seats values
   ('${ORG_A}','plan_enterprise','${id(OWNER_A)}','${id(OWNER_A)}',now()),
   ('${ORG_A}','plan_enterprise','${id(EMP_A)}','${id(OWNER_A)}',now());`);
 return db;
}

/** Minimal PostgREST-like client: every query runs as `authenticated` with the user's JWT uid. */
function clientAs(db,user){
 return {from(table){
  const filters=[];
  const q={select(){return q;},eq(col,val){filters.push([col,val]);return q;},
   then(resolve,reject){
    const where=filters.map(([c],i)=>`${c}=$${i+1}`).join(' and ');
    const run=async()=>{
     await db.exec(`begin;set local role authenticated;select set_config('request.jwt.uid','${id(user)}',true)`);
     try{const r=await db.query(`select * from public.${table}${where?' where '+where:''}`,filters.map(f=>f[1]));await db.exec('commit');return {data:r.rows,error:null};}
     catch(error){await db.exec('rollback');return {data:null,error};}
    };
    return run().then(resolve,reject);
   }};
  return q;
 }};
}
const AUTH=[{title:'x',items:[['Inicio','/inicio',''],['Personas',`/teams/${ORG_A}/people`,''],['Talent','/talent/buscar',''],['Mi plan',`/teams/${ORG_A}/mi-plan`,'']]}];
const layoutFor=(context,role)=>composeLayout(AUTH,{session:'resolved',organizationId:ORG_A,...context,role,flags:{},locale:'es-MX',theme:'system',proposedPlansActive:false});

test('RLS: each member reads only its own organization entitlements (no cross-tenant leak)',async()=>{
 const db=await setup();
 try{
  const a=await readPlanLayoutContext(clientAs(db,OWNER_A),ORG_A,id(OWNER_A));
  assert.equal(a.contract,'verified');assert.equal(a.plan,'enterprise');
  assert.deepEqual(a.entitlements,['plan_enterprise','time_tracking']);
  // Owner of B asking for A: RLS returns zero rows, never B's rows or A's rows.
  const cross=await readPlanLayoutContext(clientAs(db,OWNER_B),ORG_A,id(OWNER_B));
  assert.deepEqual(cross.entitlements,[]);assert.equal(cross.plan,null);
  const b=await readPlanLayoutContext(clientAs(db,OWNER_B),ORG_B,id(OWNER_B));
  assert.deepEqual(b.entitlements,['plan_pro','talent_search']);
  const outsider=await readPlanLayoutContext(clientAs(db,OUTSIDER),ORG_A,id(OUTSIDER));
  assert.deepEqual(outsider.entitlements,[]);
 }finally{await db.close();}
});

test('RLS: employees see only their own seat; owners see all seats of their org',async()=>{
 const db=await setup();
 try{
  const owner=await readPlanLayoutContext(clientAs(db,OWNER_A),ORG_A,id(OWNER_A));
  assert.equal(owner.seats.assigned,2);assert.equal(owner.seats.purchased,10);assert.equal(owner.seats.userHasSeat,true);
  const emp=await readPlanLayoutContext(clientAs(db,EMP_A),ORG_A,id(EMP_A));
  assert.equal(emp.seats.assigned,1,'employee sees only own seat row');assert.equal(emp.seats.userHasSeat,true);
  const noSeat=await readPlanLayoutContext(clientAs(db,EMP_A_NOSEAT),ORG_A,id(EMP_A_NOSEAT));
  assert.equal(noSeat.seats.assigned,0);assert.equal(noSeat.seats.userHasSeat,false);
  // Without a seat on the seat-limited base plan only the essentials remain in the menu.
  const menu=layoutFor(noSeat,'employee').sidebar.flatMap(s=>s.items.map(i=>i.href));
  assert.ok(!menu.includes(`/teams/${ORG_A}/people`));assert.ok(menu.includes('/inicio'));
 }finally{await db.close();}
});

test('RLS: inactive membership, disabled profile or inactive organization read nothing',async()=>{
 const db=await setup();
 try{
  await db.exec(`update organization_memberships set active=false where user_id='${id(EMP_A)}'`);
  assert.deepEqual((await readPlanLayoutContext(clientAs(db,EMP_A),ORG_A,id(EMP_A))).entitlements,[]);
  await db.exec(`update profiles set status='disabled' where id='${id(OWNER_A)}'`);
  assert.deepEqual((await readPlanLayoutContext(clientAs(db,OWNER_A),ORG_A,id(OWNER_A))).entitlements,[]);
  await db.exec(`update organizations set active=false where id='${ORG_B}'`);
  assert.deepEqual((await readPlanLayoutContext(clientAs(db,OWNER_B),ORG_B,id(OWNER_B))).entitlements,[]);
 }finally{await db.close();}
});

test('authenticated cannot write entitlements or seats (no client-side license grants)',async()=>{
 const db=await setup();
 try{
  for(const sql of [
   `insert into organization_module_entitlements values('${ORG_A}','talent_search',0,'${FUTURE}',true,'{x}',now())`,
   `update organization_module_entitlements set seat_limit=999 where organization_id='${ORG_A}'`,
   `insert into organization_module_seats values('${ORG_A}','plan_enterprise','${id(EMP_A_NOSEAT)}','${id(EMP_A_NOSEAT)}',now())`]){
   await db.exec(`begin;set local role authenticated;select set_config('request.jwt.uid','${id(OWNER_A)}',true)`);
   await assert.rejects(()=>db.exec(sql),/permission denied/);
   await db.exec('rollback');
  }
 }finally{await db.close();}
});

test('read error degrades to unverified safe state, never Free or cross-org data',async()=>{
 const broken={from:()=>({select(){return this;},eq(){return this;},then:r=>r({data:null,error:new Error('db down')})})};
 const c=await readPlanLayoutContext(broken,ORG_A,id(OWNER_A));
 assert.equal(c.contract,'unverified');assert.equal(c.plan,null);
 assert.equal(layoutFor(c,'owner').state,'unverified');
});
