import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const runner=readFileSync(new URL('../scripts/p0-postgres-concurrency-check.mjs',import.meta.url),'utf8');
const sql=readFileSync(new URL('../scripts/p0-disposable-postgres-fixture.sql',import.meta.url),'utf8');

test('real database QA uses independent psql sessions and requires 1 winner of 20',()=>{
 assert.match(runner,/const attempts=Array\.from\(\{length:20\}/);
 assert.match(runner,/await Promise\.all\(attempts\)/);
 assert.match(runner,/spawn\('psql'/);
 assert.match(runner,/result\.accepted!==1\|\|result\.rejectedCapacity!==19/);
 assert.match(runner,/result\.rowsReserved!==1\|\|result\.pastRedemptions!==0/);
});
test('Postgres concurrency runner rejects remote access and existing DB state',()=>{
 assert.match(runner,/disposablePostgresTarget\(process\.env\.GARCILOGA_P0_LOCAL_PG_URL/);
 assert.match(runner,/DISPOSABLE_DATABASE_NOT_EMPTY/);
 assert.match(runner,/DISPOSABLE_DATABASE_IDENTITY_MISMATCH/);
 assert.match(runner,/DISPOSABLE_POSTGRES_CLUSTER_NOT_FRESH/);
 assert.match(runner,/DISPOSABLE_POSTGRES_SUPERUSER_REQUIRED/);
 assert.match(runner,/No existing user tables/);
 assert.doesNotMatch(runner,/\bdrop\s+database\b/i);
 assert.doesNotMatch(runner,/supabase\.co|stripe\.com/i);
});
test('synthetic fixture contains no customer identifiers or live credentials',()=>{
 assert.match(sql,/create schema auth/);
 assert.match(sql,/create role service_role bypassrls/);
 assert.match(sql,/00000000-0000-4000-8000-000000000002/);
 assert.doesNotMatch(sql,/sk_live_|sb_secret_|stripe_customer_id|supabase\.co/);
});
