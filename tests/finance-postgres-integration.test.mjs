import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// A completely isolated, in-memory PostgreSQL runtime. Nothing connects to live Supabase.
// These DRAFT migrations must work together before being considered for deployment.
const sampleUser='00000000-0000-4000-8000-000000000001';
const key1='00000000-0000-4000-8000-000000000011';
const key2='00000000-0000-4000-8000-000000000012';
const key3='00000000-0000-4000-8000-000000000013';
const entryKey='00000000-0000-4000-8000-000000000031';
const failedEntryKey='00000000-0000-4000-8000-000000000032';
const obligationKey='00000000-0000-4000-8000-000000000041';
const obligationKey2='00000000-0000-4000-8000-000000000042';
const obligationFailedKey='00000000-0000-4000-8000-000000000043';
const ms=[
  '20261011121000_internal_rbac_finance_mx_draft.sql',
  '20261011124500_finance_obligation_tracking_draft.sql',
  '20261011130000_internal_staff_multirole_draft.sql'
];
const sql=file=>readFileSync(new URL('../supabase/drafts/2026-10/'+file,import.meta.url),'utf8');
const count=async(db,table)=>Number((await db.query('select count(*)::int AS n from public.'+table)).rows[0].n);
const entryArgs=[sampleUser];
test('draft financial migrations: real PostgreSQL transactions, idempotency and RLS',async()=>{
 const db=new PGlite();
 try {
   await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.profiles(id uuid primary key, role text not null default 'student');
    create table public.admin_audit_log(
       id bigint generated always as identity primary key,actor_user_id uuid,
       action text not null,target_type text not null,target_id text,
       metadata jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
    insert into public.profiles(id,role) values ('${sampleUser}','owner');
    grant usage on schema public to anon,authenticated,service_role;
    grant select,insert,update,delete on public.admin_audit_log to service_role;
    grant usage,select on sequence public.admin_audit_log_id_seq to service_role;`);
   for(const f of ms)await db.exec(sql(f));

   // Neither anonymous nor authenticated users can read the finance ledger.
   for(const role of ['anon','authenticated']){
     await db.exec('begin; set local role '+role+';');
     let refused=false;
     try{await db.query('select * from public.finance_entries')}catch{refused=true;}
     await db.exec('rollback');
     assert.equal(refused,true,role+' must not read financial records');
   }

   const entryQuery=`select public.finance_create_manual_entry(
      $1::date,$2::text,$3::text,$4::numeric,$5::numeric,$6::numeric,
      $7::boolean,$8::text,$9::numeric,$10::numeric,$11::uuid,$12::uuid) as id`;
   const args=['2026-10-11','expense','Prueba honorarios',1000,0.16,160,true,
              'professional_general',100,106.67,sampleUser,entryKey];
   const create=await db.query(entryQuery,args);
   assert.match(create.rows[0].id,/^[0-9a-f-]{36}$/);
   assert.equal(await count(db,'finance_entries'),1);
   assert.equal((await db.query("select count(*)::int n from public.admin_audit_log where action='finance_entry_manual_created'")).rows[0].n,1);
   const replay=await db.query(entryQuery,args);
   assert.equal(replay.rows[0].id,create.rows[0].id,'an identical submitted form is a no-op');
   for(const changed of [
     args.map((value,i)=>i===3?1001:value),
     args.map((value,i)=>i===2?'Distinto gasto':value)
   ])await assert.rejects(()=>db.query(entryQuery,changed),/IDEMPOTENCY_CONFLICT/);
   assert.equal(await count(db,'finance_entries'),1,'retries must never duplicate entries');
   assert.equal((await db.query("select count(*)::int n from public.admin_audit_log where action='finance_entry_manual_created'")).rows[0].n,1);

   // Force audit failure. A financial entry must not persist without its audit.
   await db.exec(`create function public.reject_finance_audit() returns trigger language plpgsql
    as $$ begin raise exception 'AUDIT_DOWN'; end $$;
    create trigger audit_failure before insert on public.admin_audit_log
    for each row when (new.action='finance_entry_manual_created')
    execute function public.reject_finance_audit();`);
   await assert.rejects(()=>db.query(entryQuery,[...args.slice(0,2),'Otra entrada',...args.slice(3,-1),failedEntryKey]));
   assert.equal(await count(db,'finance_entries'),1);
   await db.exec('drop trigger audit_failure on public.admin_audit_log; drop function public.reject_finance_audit();');

   const obQuery=`select public.finance_create_manual_obligation(
      $1::text,$2::text,$3::text,$4::numeric,$5::date,$6::uuid,$7::uuid) as id`;
   const obArgs=['payable','Proveedor prueba','Prueba factura',500,'2026-10-25',sampleUser,obligationKey];
   const obligation=(await db.query(obQuery,obArgs)).rows[0].id;
   assert.equal((await db.query(obQuery,obArgs)).rows[0].id,obligation,'identical create retry reuses obligation');
   for(const changed of [
     obArgs.map((v,i)=>i===3?501:v),
     obArgs.map((v,i)=>i===4?'2026-10-26':v),
     obArgs.map((v,i)=>i===5?'00000000-0000-4000-8000-000000000099':v),
     obArgs.map((v,i)=>i===0?'receivable':v)
   ])await assert.rejects(()=>db.query(obQuery,changed),/IDEMPOTENCY_CONFLICT/);
   assert.equal(await count(db,'finance_obligations'),1,'modified replay cannot create obligations');
   assert.equal((await db.query("select count(*)::int n from public.admin_audit_log where action='finance_obligation_created'")).rows[0].n,1,'creation audit only once');
   await db.exec(`create function public.reject_obligation_audit() returns trigger language plpgsql
    as $audit$ begin raise exception 'AUDIT_DOWN'; end $audit$;
    create trigger reject_obligation_creation before insert on public.admin_audit_log
    for each row when (new.action='finance_obligation_created')
    execute function public.reject_obligation_audit();`);
   await assert.rejects(()=>db.query(obQuery,['payable','Proveedor prueba','Error de auditoría',20,'2026-10-25',sampleUser,obligationFailedKey]),/AUDIT_DOWN/);
   assert.equal(await count(db,'finance_obligations'),1,'failed audit rolls back obligation');
   await db.exec('drop trigger reject_obligation_creation on public.admin_audit_log; drop function public.reject_obligation_audit();');
   const payQuery=`select * from public.finance_record_manual_payment(
      $1::uuid,$2::numeric,$3::date,$4::uuid,$5::uuid)`;
   await db.query(payQuery,[obligation,200,'2026-10-12',sampleUser,key1]);
   const same=(await db.query(payQuery,[obligation,200,'2026-10-12',sampleUser,key1])).rows[0];
   assert.equal(Number(same.paid_total),200,'replayed payment must not duplicate');
   assert.equal(await count(db,'finance_obligation_payments'),1);
   // The identical key cannot silently acknowledge a different operation.
   const otherActor='00000000-0000-4000-8000-000000000099';
   for(const changed of [
     [obligation,201,'2026-10-12',sampleUser,key1],
     [obligation,200,'2026-10-13',sampleUser,key1],
     [obligation,200,'2026-10-12',otherActor,key1]
   ]){
     await assert.rejects(()=>db.query(payQuery,changed),/IDEMPOTENCY_CONFLICT/);
   }
   assert.equal(await count(db,'finance_obligation_payments'),1);
   assert.equal((await db.query("select count(*)::int n from public.admin_audit_log where action='finance_obligation_payment'")).rows[0].n,1);
   await db.query(payQuery,[obligation,300,'2026-10-14',sampleUser,key2]);
   assert.equal((await db.query('select amount_paid from public.finance_obligations where id=$1',[obligation])).rows[0].amount_paid,'500.00');
   await assert.rejects(()=>db.query(payQuery,[obligation,1,'2026-10-15',sampleUser,key3]));
   assert.equal(await count(db,'finance_obligation_payments'),2);
   assert.equal((await db.query("select count(*)::int n from public.admin_audit_log where action='finance_obligation_payment'")).rows[0].n,2);
   // A different obligation may never re-use a payment's idempotency key.
   const second=(await db.query(obQuery,['receivable','Cliente prueba','Prueba cobro',100,
                                     '2026-10-27',sampleUser,obligationKey2])).rows[0].id;
   await assert.rejects(()=>db.query(payQuery,[second,10,'2026-10-14',sampleUser,key1]));
 }finally{await db.close()}
});