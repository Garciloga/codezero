import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

/** PGlite: ephemeral PostgreSQL SQL engine, no cloud credentials, no live data.
 * PGlite is single-connection: concurrent transaction races require a separate
 * real PostgreSQL two-connection acceptance gate; do not assert they are covered.
 */
const migration = file => readFileSync(new URL('../supabase/drafts/2026-10/'+file,import.meta.url),'utf8');
const base=[
 '20261011121000_internal_rbac_finance_mx_draft.sql',
 '20261011124500_finance_obligation_tracking_draft.sql',
 '20261011130000_internal_staff_multirole_draft.sql',
 '20261013001500_finance_reconciliation_cfdi.DRAFT.sql',
];
const owner='00000000-0000-4000-8000-000000000001';
const reviewer='00000000-0000-4000-8000-000000000002';
const other='00000000-0000-4000-8000-000000000003';
const refUuid='e782e349-7463-4973-b1a0-b201c03840ca';
async function rowCount(db,table){
 const r=await db.query('select count(*)::int as n from public.'+table);
 return Number(r.rows[0].n);
}
const createOb=async(db,direction='receivable',sum=100)=>(
 await db.query('select public.finance_create_manual_obligation($1::text,$2::text,$3::text,$4::numeric,$5::date,$6::uuid) id',
 [direction,'Contraparte simulada','Factura hipotética',sum,'2026-11-01',owner])).rows[0].id;
const createEvidence=async(db,obligation,opts={})=>{
 const {
  reference='stripe_in_123456',source='stripe',amountMinor=8000,
  kind='collection',state='settled',submittedBy=owner
 }=opts;
 const result=await db.query(`insert into public.finance_external_evidence
 (source,external_ref,fingerprint_sha256,kind,currency,amount_minor,occurred_on,
  settlement_state,obligation_id,submitted_by)
 values($1,$2,$3,$4,'MXN',$5,'2026-10-13',$6,$7,$8)
 returning id`,
 [source,reference,'a'.repeat(64),kind,amountMinor,state,obligation,submittedBy]);
 return result.rows[0].id;
};
const apply=async(db,id,actor=reviewer)=>db.query(
 'select public.finance_apply_reviewed_evidence($1::uuid,$2::uuid) as payment_id',[id,actor]);

test('isolated finance SQL draft: RLS, dual approval, durable ledger invariants',async(t)=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create table public.profiles(id uuid primary key,role text not null default 'student');
   create table public.admin_audit_log(
     id bigint generated always as identity primary key,actor_user_id uuid,
     action text not null,target_type text not null,target_id text,
     metadata jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
   insert into public.profiles(id,role) values
     ('${owner}','owner'),('${reviewer}','student'),('${other}','student');
   grant usage on schema public to anon,authenticated,service_role;
   grant select,insert,update,delete on public.admin_audit_log to service_role;
   grant usage,select on sequence public.admin_audit_log_id_seq to service_role;`);
  for(const file of base)await db.exec(migration(file));

  await t.test('anonymous and authenticated denied SELECT/INSERT on evidence/CFDI and EXECUTE on approval RPC',async()=>{
   for(const role of ['anon','authenticated']){
    for(const table of ['finance_external_evidence','finance_cfdi_evidence']){
     for(const privilege of ['SELECT','INSERT','UPDATE','DELETE']){
      const result=await db.query('select has_table_privilege($1,$2,$3) as allowed',
       [role,'public.'+table,privilege]);
      assert.equal(result.rows[0].allowed,false,role+' '+privilege+' '+table);
     }
    }
    const fun=await db.query(`select has_function_privilege($1,
     'public.finance_apply_reviewed_evidence(uuid,uuid)',$2) as allowed`,
     [role,'EXECUTE']);
    assert.equal(fun.rows[0].allowed,false,role+' may not execute RPC');
    await db.exec('BEGIN; SET LOCAL ROLE '+role+';');
    await assert.rejects(()=>db.query('select * from public.finance_external_evidence'),/permission denied/);
    await db.exec('ROLLBACK');
   }
  });

  await t.test('separate reviewer atomically posts payment, updates balance, audits and deduplicates replay',async()=>{
   const ob=await createOb(db);
   const evidence=await createEvidence(db,ob);
   await assert.rejects(()=>apply(db,evidence,owner),/SECOND_REVIEWER_REQUIRED/);
   assert.equal(await rowCount(db,'finance_obligation_payments'),0);
   const first=(await apply(db,evidence)).rows[0].payment_id;
   assert.ok(first);
   const again=(await apply(db,evidence)).rows[0].payment_id;
   assert.equal(again,first,'same payment UUID must be returned on replay');
   assert.equal(await rowCount(db,'finance_obligation_payments'),1);
   const balance=await db.query('select amount_paid from public.finance_obligations where id=$1',[ob]);
   assert.equal(balance.rows[0].amount_paid,'80.00');
   const event=await db.query(`select count(*)::int as n from public.admin_audit_log
     where action='finance_external_evidence_applied'`);
   assert.equal(Number(event.rows[0].n),1);
  });

  await t.test('external reference uniqueness prevents conflicting duplicate settlement',async()=>{
   const ob=await createOb(db,'receivable',100);
   await assert.rejects(()=>createEvidence(db,ob,{amountMinor:3000}),/duplicate key value/);
   const existing=await db.query(`select count(*)::int n from public.finance_external_evidence
     where source='stripe' and external_ref='stripe_in_123456'`);
   assert.equal(Number(existing.rows[0].n),1);
  });

  await t.test('overpayment, wrong direction, pending and refunds are all rejected',async()=>{
   for(const [direction,kind,state,minor] of [
    ['receivable','collection','settled',11000],
    ['payable','collection','settled',1500],
    ['receivable','collection','pending',1500],
    ['receivable','refund','settled',1500],
   ]){
    const ob=await createOb(db,direction);
    const evidence=await createEvidence(db,ob,{reference:'ev_'+direction+'_'+kind+'_'+state+'_'+minor,amountMinor:minor,kind,state});
    await assert.rejects(()=>apply(db,evidence));
    const {rows}=await db.query('select amount_paid from public.finance_obligations where id=$1',[ob]);
    assert.equal(rows[0].amount_paid,'0.00');
   }
  });

  await t.test('audit outage rolls back payment, balance and evidence approval together',async()=>{
   const ob=await createOb(db,'receivable',100);
   const evidence=await createEvidence(db,ob,{reference:'stripe_in_audit_exception',amountMinor:3000});
   const before=await rowCount(db,'finance_obligation_payments');
   await db.exec(`create function public.reject_evidence_audit() returns trigger language plpgsql as $$
     begin raise exception 'FINANCE_AUDIT_DOWN'; end $$;
    create trigger evidence_audit_outage before insert on public.admin_audit_log
    for each row when (new.action='finance_external_evidence_applied')
    execute function public.reject_evidence_audit();`);
   await assert.rejects(()=>apply(db,evidence),/FINANCE_AUDIT_DOWN/);
   assert.equal(await rowCount(db,'finance_obligation_payments'),before);
   const o=await db.query('select amount_paid from public.finance_obligations where id=$1',[ob]);
   assert.equal(o.rows[0].amount_paid,'0.00');
   const e=await db.query('select review_state from public.finance_external_evidence where id=$1',[evidence]);
   assert.equal(e.rows[0].review_state,'pending');
   await db.exec('drop trigger evidence_audit_outage on public.admin_audit_log; drop function public.reject_evidence_audit();');
   assert.ok((await apply(db,evidence)).rows[0].payment_id,'retry succeeds after audit recovery');
  });

  await t.test('CFDI is not considered officially verified without evidence and duplicate UUID forbidden',async()=>{
   const q=`insert into public.finance_cfdi_evidence
    (cfdi_uuid,issuer_rfc,receiver_rfc,issued_on,currency,total_minor,created_by)
    values ($1,'ABC010203AA1','XAXX010101000','2026-10-13','MXN',11600,$2)
    returning id,validation_state`;
   const first=await db.query(q,[refUuid,owner]);
   assert.equal(first.rows[0].validation_state,'unverified');
   await assert.rejects(()=>db.query(q,[refUuid,owner]),/duplicate key value/);
   await assert.rejects(()=>db.query(`update public.finance_cfdi_evidence
    set validation_state='verified' where id=$1`,[first.rows[0].id]),/check constraint/);
  });
 }finally{await db.close();}
});
