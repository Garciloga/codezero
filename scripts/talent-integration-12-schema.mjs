// Composed schema smoke on a disposable baseline stub; never a remote migration.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BASELINE_STUB,seedSql,users} from '../tests/fixtures/talent-foundation.mjs';
const db=new PGlite();
const files=[
 'scripts/talent-02/schema.sql',
 'docs/talent/schema-proposals/candidate-portal.sql',
 'scripts/talent-05/schema.sql',
 'scripts/talent-07/schema.sql',
 'supabase/migrations/20261105090100_talent_recruitment_finance.sql',
 'scripts/talent-09/schema.sql',
 'docs/talent/sql/posthire-proposal.sql',
 'supabase/migrations/20261105120000_talent_network.sql',
 'scripts/talent-integration-12/schema.sql',
];
const results=[];
try{
 await db.exec(BASELINE_STUB);
 await db.exec(`alter table auth.users add email text, add email_confirmed_at timestamptz;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,service_role;grant select,insert,delete on storage.objects to authenticated;`);
 await db.exec("create schema codezero_private; alter table public.profiles add column role text not null default 'user';");
 const crm=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
 await db.exec(crm.slice(crm.indexOf('create function codezero_private.is_platform_staff'),crm.indexOf('-- ───────────── ENT-IMPORT')));
 await db.exec(crm.match(/alter table public\.crm_(?:accounts|contacts|activities) enable row level security;/g).join('\n'));
 await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
 await db.exec(seedSql());
 await db.exec("update public.talent_vacancies set status='draft'; alter table public.organization_memberships add column learning_position_key text; create table public.learning_job_profiles(position_key text,version integer,primary key(position_key,version)); grant select on public.organization_memberships,public.organizations,public.learning_job_profiles to authenticated,service_role;");
 for(const file of files){await db.exec(readFileSync(file,'utf8'));results.push({file,status:'PASS'});console.log('PASS schema '+file);}
 const tables=(await db.query("select n.nspname as schema,c.relname as name,c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (c.relname like 'talent%' or n.nspname='talent_private') order by 1,2")).rows;
 assert.ok(tables.length>40);assert.ok(tables.every(t=>t.rls));
 const views=(await db.query("select c.relname,c.reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='v' and n.nspname='public' and c.relname like 'talent%'")).rows;
 assert.ok(views.every(v=>v.reloptions?.includes('security_invoker=true')));
 await db.exec(`select set_config('request.jwt.claim.sub','${users.ownerB}',false);set role authenticated`);
 // The 02 restrictive policy requires an explicit client grant; foundation role alone is insufficient.
 assert.equal((await db.query('select count(*)::int n from talent_candidates')).rows[0].n,0);
 await db.exec('reset role');
 console.log('PASS composed RLS metadata, INVOKER views and tenant B candidate scope');
 mkdirSync('reports/talent-integration-12',{recursive:true});
 writeFileSync('reports/talent-integration-12/schema.json',JSON.stringify({status:'PASS',scope:'PGlite with minimal baseline stub',certified:false,results,tables,views},null,2)+'\n');
}catch(error){
 mkdirSync('reports/talent-integration-12',{recursive:true});
 writeFileSync('reports/talent-integration-12/schema.json',JSON.stringify({status:'FAIL',scope:'PGlite with minimal baseline stub',results,error:String(error)},null,2)+'\n');
 console.error(String(error));process.exitCode=1;
}finally{await db.close();}
