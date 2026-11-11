import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
export const now=new Date('2026-11-11T12:00:00.000Z');
export const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export const stages=['lead','contacting','contacted','qualified','demo','proposal','negotiation','nurture','on_hold','won','lost'];
export const legacySql=`select to_jsonb(a) as row from crm_accounts a order by updated_at desc,id desc`;
export async function createFixture(size=2362){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create table crm_accounts(id uuid primary key,name text,stage text,source text,organization_id uuid,expected_seats integer,expected_mxn_cents bigint,next_step text,next_step_at timestamptz,lost_reason text,updated_at timestamptz,closed_at timestamptz);
  create index crm_accounts_stage_idx on crm_accounts(stage,updated_at desc);
  create table crm_outbound_account_archives(account_id uuid primary key,archived_at timestamptz default now());
  alter table crm_accounts enable row level security;alter table crm_outbound_account_archives enable row level security;
  grant select on all tables in schema public to service_role;`);
 await db.exec(readFileSync(new URL('../../supabase/migrations/20261111025405_harkat_workspace_overview.sql',import.meta.url),'utf8'));
 const rows=Array.from({length:size},(_,i)=>({id:id(i+1),name:'Empresa '+(i+1),stage:stages[i%11],source:'web',organization_id:null,expected_seats:i%3?5:null,expected_mxn_cents:i%13===0?null:[1,3,5,7,11,13,19,99,101,1001,10001][i%11],next_step:'Revisar seguimiento y confirmar disponibilidad del equipo '+i,next_step_at:i%6===0?null:new Date(now.getTime()+[-86400000,-3600000,0,86400000,7*86400000+11*3600000,8*86400000][i%6]).toISOString(),lost_reason:null,updated_at:new Date(now.getTime()-(i%5)*1000).toISOString(),closed_at:['won','lost'].includes(stages[i%11])?(i%2?'2026-10-31T23:59:59.999Z':'2026-11-01T00:00:00.000Z'):null}));
 await insertRows(db,rows);
 await db.exec(`insert into crm_outbound_account_archives(account_id) select id from crm_accounts where right(id::text,1) in ('0','7')`);
 return db;
}
export async function insertRows(db,rows){
 await db.query(`insert into crm_accounts select x.* from jsonb_populate_recordset(null::crm_accounts,$1) x`,[JSON.stringify(rows)]);
}
export async function legacyRows(db){return (await db.query(legacySql)).rows.map(r=>r.row);}
export async function legacyActive(db){const archived=new Set((await db.query('select account_id from crm_outbound_account_archives')).rows.map(r=>r.account_id));return (await legacyRows(db)).filter(r=>!archived.has(r.id));}
export async function overview(db,view='resumen',page=1,at=now){return (await db.query('select public.crm_workspace_overview($1,$2,$3) as data',[view,at?.toISOString()??null,page])).rows[0].data;}
