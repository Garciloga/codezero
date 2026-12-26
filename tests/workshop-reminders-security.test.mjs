import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync('supabase/migrations/20261103100000_workshop_reminders_privileged_rpc_fix.sql','utf8');
const worker=readFileSync('lib/ops-server.ts','utf8');

test('workshop reminders privileged body is private and never directly exposed to users',()=>{
 assert.match(migration,/codezero_private\.workshop_reminders_privileged/);
 assert.match(migration,/ALTER FUNCTION codezero_private\.workshop_reminders_privileged\(text,text\)\s+SECURITY DEFINER/i);
 assert.match(migration,/SET search_path\s*=\s*''/);
 assert.match(migration,/REVOKE ALL ON FUNCTION codezero_private\.workshop_reminders_privileged\(text,text\)/);
 assert.match(migration,/FROM PUBLIC, anon, authenticated/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION codezero_private\.workshop_reminders_privileged\(text,text\)\s+TO service_role/);
 assert.doesNotMatch(migration,/GRANT\s+SELECT\s+ON\s+auth\.users/i);
});

test('public workshop RPC keeps service-only SECURITY INVOKER signature',()=>{
 assert.match(migration,/CREATE OR REPLACE FUNCTION public\.workshop_reminders\(p_sender text, p_app_url text\)/);
 assert.match(migration,/LANGUAGE sql SECURITY INVOKER SET search_path = ''/);
 assert.match(migration,/SELECT codezero_private\.workshop_reminders_privileged\(p_sender, p_app_url\)/);
 assert.match(migration,/REVOKE ALL ON FUNCTION public\.workshop_reminders\(text,text\)/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.workshop_reminders\(text,text\)\s+TO service_role/);
 assert.match(worker,/\.rpc\('workshop_reminders'/);
});
