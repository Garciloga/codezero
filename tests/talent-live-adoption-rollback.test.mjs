import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB} from './fixtures/talent-foundation.mjs';
import {buildTalentLiveSchemaBundle} from '../scripts/talent-live/schema-bundle-lib.mjs';
test('complete adoption is atomic: rollback preserves baseline tables, functions, grants and storage',async()=>{
 const db=new PGlite();try{
 await db.exec(BASELINE_STUB);
 await db.exec(`create schema codezero_private;alter table profiles add role text default 'user';alter table auth.users add email text,add email_confirmed_at timestamptz;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid,bucket_id text,name text);alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,service_role;grant select,insert,delete on storage.objects to authenticated;
 alter table organization_memberships add learning_position_key text;create table learning_job_profiles(position_key text,version integer,primary key(position_key,version));`);
 const crm=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
 await db.exec(crm.slice(crm.indexOf('create function codezero_private.is_platform_staff'),crm.indexOf('-- ───────────── ENT-IMPORT')));
 await db.exec(crm.match(/alter table public\.crm_(?:accounts|contacts|activities) enable row level security;/g).join('\n'));
 const baseline=async()=>JSON.stringify((await db.query("select n.nspname,c.relname,c.relkind,c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','codezero_private','storage') order by 1,2,3")).rows);
 const before=await baseline();
 await db.exec('begin;'+buildTalentLiveSchemaBundle().sql+'\nrollback;');
 assert.equal(await baseline(),before);
 assert.equal((await db.query("select to_regclass('public.talent_live_accounts') r")).rows[0].r,null);
 assert.equal((await db.query("select count(*)::int n from storage.buckets")).rows[0].n,0);
 assert.equal((await db.query("select count(*)::int n from pg_trigger where tgname='talent_membership_sync'")).rows[0].n,0);
 }finally{await db.close();}
});
