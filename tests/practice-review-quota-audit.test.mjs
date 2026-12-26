import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync('supabase/migrations/20261103120000_practice_review_quota_idempotency.sql','utf8');

test('practice review checks idempotent replay before daily quota under a per-user transaction lock',()=>{
 const lock=migration.indexOf('pg_catalog.pg_advisory_xact_lock(');
 const existing=migration.indexOf('SELECT * INTO r FROM public.practice_review_events');
 const quota=migration.indexOf('count(*) FROM public.practice_review_events');
 const insert=migration.indexOf('INSERT INTO public.practice_review_events');
 assert.ok(lock>0&&existing>lock&&quota>existing&&insert>quota);
 assert.match(migration,/pg_catalog\.hashtextextended\('garciloga:practice-review:'\|\|actor::text/);
 assert.match(migration,/IF r\.sample_id IS DISTINCT FROM p_sample OR r\.outcome IS DISTINCT FROM p_outcome/);
 assert.match(migration,/RAISE EXCEPTION 'REQUEST_REUSED' USING errcode='23505'/);
 assert.match(migration,/RAISE EXCEPTION 'Too many review events' USING errcode='54000'/);
});

test('practice review RPC remains restricted to signed-in users, with no direct table writes granted',()=>{
 assert.match(migration,/auth\.uid\(\)/);
 assert.match(migration,/WHERE id=actor AND status='active' AND deleted_at IS NULL/);
 assert.match(migration,/SECURITY DEFINER/);
 assert.match(migration,/SET search_path = ''/);
 assert.match(migration,/REVOKE ALL ON FUNCTION public\.record_practice_review\(text,text,uuid\)[\s\S]*?FROM PUBLIC,anon/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.record_practice_review\(text,text,uuid\)[\s\S]*?TO authenticated,service_role/);
});
