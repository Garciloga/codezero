import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {randomUUID} from 'node:crypto';import {PGlite} from '@electric-sql/pglite';
const owner=randomUUID(),alice=randomUUID(),bob=randomUUID(),manager=randomUUID(),foreign=randomUUID(),org=randomUUID(),other=randomUUID();
const until='2099-01-01T00:00:00Z',product={key:'suite_qa_bundle',label:'Suite QA',billing_type:'monthly',entitlement_key:'suite_qa',status:'active',description:'Synthetic QA module',entry_path:'/oportunidades',audience:'both',features:['opportunities','talent.intelligence']};
const sql=readFileSync('supabase/migrations/20261103140635_suite_modular_catalog_and_licenses.sql','utf8');
async function setup(){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth,public to authenticated,service_role;
create table profiles(id uuid primary key,role text,status text,plan_name text);create table organizations(id uuid primary key,active boolean);
create table plans(name text primary key);insert into plans values('free'),('starter'),('pro'),('enterprise');
create table addons(key text primary key check(key ~ '^[a-z][a-z0-9_]{1,63}$'),label text not null,billing_type text not null check(billing_type in ('monthly','one_time')),entitlement_key text not null,status text not null check(status in ('active','coming_soon')));
create table account_addons(user_id uuid references profiles(id),addon_key text,status text,catalog_key text references addons(key),paid_until timestamptz,stripe_subscription_id text,updated_at timestamptz default now(),primary key(user_id,addon_key));
create table organization_memberships(organization_id uuid references organizations(id),user_id uuid references profiles(id),role text,active boolean,primary key(organization_id,user_id));
create table organization_contracts(organization_id uuid primary key references organizations(id),plan_name text,active boolean,valid_until timestamptz,seat_limit integer);
grant all on profiles,organizations,plans,addons,account_addons,organization_memberships,organization_contracts to service_role;grant select on profiles,organizations,organization_memberships to authenticated;
insert into profiles values('${owner}','owner','active','pro'),('${alice}','student','active','free'),('${bob}','student','active','free'),('${manager}','student','active','enterprise'),('${foreign}','admin','active','pro');
insert into organizations values('${org}',true),('${other}',true);insert into organization_memberships values('${org}','${manager}','owner',true),('${org}','${alice}','learner',true),('${org}','${bob}','learner',true),('${other}','${foreign}','owner',true);
insert into addons values('ai_tutor','Tutor','monthly','ai_tutor','active');insert into account_addons(user_id,addon_key,catalog_key,status,stripe_subscription_id) values('${alice}','ai_tutor','ai_tutor','active','sub_existing');`);
await db.exec(sql);await db.exec('set role service_role');return db;}
const save=(db,p=product,r=randomUUID(),actor=owner)=>db.query('select suite_save_product($1,$2,$3)::jsonb result',[actor,r,p]);
const grant=(db,{actor=owner,user=null,organization=null,seats=1,revoke=false,request=randomUUID(),key=product.key,end=until}={})=>db.query('select suite_grant_module($1,$2,$3,$4,$5,$6,$7,$8,$9)',[actor,request,key,user,organization,seats,end,revoke,'QA explicit grant']);
const access=async(db,actor,feature='opportunities',organization=null)=>(await db.query('select suite_module_access($1,$2,$3) allowed',[actor,feature,organization])).rows[0].allowed;
const seat=(db,user,assign=true,actor=manager)=>db.query('select suite_assign_module_seat($1,$2,$3,$4,$5,$6)',[actor,randomUUID(),org,product.key,user,assign]);
test('configurable catalog preserves legacy products and immutable contracted features; receipts detect key reuse',async()=>{const db=await setup();try{
const request=randomUUID();await save(db,product,request);await save(db,product,request);assert.equal((await db.query('select count(*)::int n from suite_module_audit')).rows[0].n,1);
await assert.rejects(()=>save(db,{...product,label:'Changed'},request),/IDEMPOTENCY_CONFLICT/);await assert.rejects(()=>save(db,{...product,key:'ai_tutor'}),/LEGACY_PRODUCT_READ_ONLY/);await assert.rejects(()=>save(db,product,randomUUID(),foreign),/FORBIDDEN/);
await assert.rejects(()=>save(db,{...product,entry_path:'//evil.test'}));await assert.rejects(()=>save(db,{...product,features:undefined}),/INVALID_PRODUCT/);
await grant(db,{user:alice});await assert.rejects(()=>save(db,{...product,features:['opportunities']}),/CONTRACTED_FEATURES_IMMUTABLE/);
assert.equal(await access(db,alice,'talent.intelligence'),true);assert.equal(await access(db,bob),false);
}finally{await db.close();}});
test('manual access expires/revokes; paid legacy ownership is never overwritten; audit failure rolls back grant',async()=>{const db=await setup();try{
await save(db);await grant(db,{user:alice});assert.equal(await access(db,alice),true);assert.equal(await access(db,alice,'ai_tutor'),true);
await assert.rejects(()=>grant(db,{user:alice,key:'ai_tutor'}),/EXISTING_CONTRACT_PRESERVED/);
await grant(db,{user:alice,revoke:true});assert.equal(await access(db,alice),false);assert.equal(await access(db,alice,'ai_tutor'),true);
await assert.rejects(()=>grant(db,{user:bob,end:'2000-01-01'}),/INVALID_GRANT/);
await db.exec(`reset role;create function reject_suite_audit() returns trigger language plpgsql as $$begin raise exception 'AUDIT_UNAVAILABLE';end$$;create trigger reject_audit before insert on suite_module_audit for each row execute function reject_suite_audit();set role service_role;`);
await assert.rejects(()=>grant(db,{user:bob}),/AUDIT_UNAVAILABLE/);assert.equal(await access(db,bob),false);
}finally{await db.close();}});
test('tenant seats are bounded, individually assigned and never elevate roles or cross companies',async()=>{const db=await setup();try{
await save(db);await grant(db,{organization:org,seats:1});assert.equal(await access(db,alice,'opportunities',org),false);
await assert.rejects(()=>seat(db,alice,true,foreign),/FORBIDDEN/);await assert.rejects(()=>seat(db,alice,true,alice),/FORBIDDEN/);
await seat(db,alice);assert.equal(await access(db,alice,'opportunities',org),true);assert.equal(await access(db,alice),true,'portable personal tool can use its assigned seat');assert.equal(await access(db,alice,'opportunities',other),false);assert.equal(await access(db,owner,'opportunities',org),false);
await assert.rejects(()=>seat(db,bob),/SEAT_LIMIT_REACHED/);await seat(db,alice,false);await seat(db,bob);assert.equal(await access(db,alice,'opportunities',org),false);assert.equal(await access(db,bob,'opportunities',org),true);
await grant(db,{organization:org,revoke:true});assert.equal(await access(db,bob,'opportunities',org),false);
}finally{await db.close();}});
test('plan inclusions cannot revoke active contracts; RLS denies other tenants and direct permission mutations',async()=>{const db=await setup();try{
await save(db);await db.query('select suite_set_plan_module($1,$2,$3,$4,true)',[owner,randomUUID(),'pro',product.key]);assert.equal(await access(db,owner),true);
await assert.rejects(()=>db.query('select suite_set_plan_module($1,$2,$3,$4,false)',[owner,randomUUID(),'pro',product.key]),/ACTIVE_CONTRACTS_PRESERVED/);
await grant(db,{organization:org});await seat(db,alice);
await db.exec(`reset role;set role authenticated;select set_config('test.uid','${foreign}',false);`);
assert.equal((await db.query('select * from organization_addons')).rows.length,0);assert.equal((await db.query('select * from organization_addon_seats')).rows.length,0);
await assert.rejects(()=>db.query('select * from suite_module_audit'),/permission denied/);await assert.rejects(()=>db.query('select suite_module_access($1,$2,$3)',[alice,'opportunities',org]),/permission denied/);
await assert.rejects(()=>db.query("insert into organization_addon_seats values($1,$2,$3,now())",[org,product.key,foreign]),/permission denied/);
}finally{await db.close();}});
