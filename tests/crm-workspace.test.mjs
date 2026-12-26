import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {crmSegment,filterCrmRows,crmTasks,serviceHealth,ledgerTaxes,parseCrmView} from '../lib/crm-workspace.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const row=(id,stage,extra={})=>({id,name:'Cuenta '+id,stage,source:'web',next_step:null,next_step_at:null,crm_contacts:[],...extra});
test('segments map stages without overlap',()=>{
 assert.deepEqual(['lead','contacted','demo','proposal','won','lost'].map(crmSegment),['prospectos','prospectos','oportunidades','oportunidades','clientes','perdidos']);
 assert.equal(parseCrmView('x'),'resumen');assert.equal(parseCrmView('pipeline'),'pipeline');
});
test('search is accent-insensitive across contacts and filters combine',()=>{
 const rows=[row('1','lead',{name:'Logística Ñandú',crm_contacts:[{full_name:'Ana',email:'ana@x.mx',phone:null}]}),row('2','won',{source:'event'})];
 assert.deepEqual(filterCrmRows(rows,{q:'LOGISTICA'}).map(r=>r.id),['1']);
 assert.deepEqual(filterCrmRows(rows,{q:'ana@x'}).map(r=>r.id),['1']);
 assert.deepEqual(filterCrmRows(rows,{segment:'clientes'}).map(r=>r.id),['2']);
 assert.deepEqual(filterCrmRows(rows,{source:'event',stage:'lead'}),[]);
 assert.equal(filterCrmRows(rows,{stage:'bogus'}).length,2);
});
test('tasks only include open deals and bucket by date',()=>{
 const now=new Date('2026-11-03T18:00:00Z');
 const t=crmTasks([row('a','lead',{next_step_at:'2026-10-30T00:00:00Z'}),row('b','demo',{next_step_at:'2026-11-03T20:00:00Z'}),row('c','proposal',{next_step_at:'2026-11-07T00:00:00Z'}),row('d','won',{next_step_at:'2026-10-01T00:00:00Z'}),row('e','lead',{next_step_at:'2026-12-30T00:00:00Z'})],now);
 assert.deepEqual(t.map(x=>x.id+':'+x.bucket),['a:vencida','b:hoy','c:semana','e:despues']);
});
test('service health counts records and never infers revenue',()=>{
 const now=new Date('2026-11-03T00:00:00Z');
 const h=serviceHealth([{organization_id:'o1',plan_name:'pro',seat_limit:10,valid_until:'2026-12-01T00:00:00Z',active:true},{organization_id:'o2',plan_name:'starter',seat_limit:5,valid_until:'2026-10-01T00:00:00Z',active:true},{organization_id:'o3',plan_name:'pro',seat_limit:9,valid_until:'2027-06-01T00:00:00Z',active:false}],
  [{organization_id:'o1',plan:'growth',status:'active',current_period_end:'2026-11-20T00:00:00Z'},{organization_id:'o2',plan:'starter',status:'canceled',current_period_end:null}],now);
 assert.equal(h.activeContracts,1);assert.equal(h.contractedSeats,10);assert.equal(h.renewals.length,1);assert.equal(h.expired.length,1);assert.equal(h.inactive,1);
 assert.equal(h.cancellations,1);assert.equal(h.subRenewals.length,1);assert.ok(!('revenue' in h));
});
test('ledger taxes use confirmed entries only',()=>{
 const t=ledgerTaxes([{kind:'income',amount_net:'1000.00',iva_amount:'160.00',withheld_isr:0,withheld_iva:0,status:'confirmed'},{kind:'income',amount_net:'500',iva_amount:'80',withheld_isr:0,withheld_iva:0,status:'void'},{kind:'expense',amount_net:'200',iva_amount:'32',withheld_isr:'20',withheld_iva:'21.33',status:'confirmed'}]);
 assert.deepEqual(t,{incomeCents:100000,expenseCents:20000,marginCents:80000,ivaChargedCents:16000,ivaPaidCents:3200,withheldCents:4133,count:2});
});
test('CRM page is private: staff gate, no support sessions, finance owner-only, read-only finance',()=>{
 const p=read('app/admin/crm/page.tsx');
 assert.match(p,/const staff=await operationsStaff\(\);if\(!staff\)notFound\(\)/);
 assert.match(p,/if\(await supportSession\(\)\)notFound\(\)/);
 assert.match(p,/financeOn=isOwner&&financeEnabled\(\)/);
 assert.match(p,/\{isOwner&&<section className="crm-card"><h2>Ingresos e impuestos/);
 assert.doesNotMatch(p,/\.(insert|upsert|update|delete)\(/);
 assert.doesNotMatch(p,/use client/);
 const css=read('app/admin/crm/crm-premium.css');assert.doesNotMatch(css,/@keyframes|animation:/);
});
test('CRM tables stay closed to browser roles (RLS + revoke)',()=>{
 const sql=read('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql');
 for(const t of ['crm_accounts','crm_contacts','crm_activities','retention_alerts'])assert.match(sql,new RegExp(`alter table public\\.${t} enable row level security`));
 assert.match(sql,/revoke all on public\.crm_accounts,public\.crm_contacts,public\.crm_activities,[^;]*retention_alerts[^;]* from public,anon,authenticated/);
 assert.match(read('supabase/migrations/20261021130000_finance_base.sql'),/REVOKE ALL ON public\.finance_entries FROM PUBLIC, anon, authenticated/);
 assert.match(read('lib/admin.ts'),/\["owner", "admin"\]\.includes\(data\.role\)/);
});
