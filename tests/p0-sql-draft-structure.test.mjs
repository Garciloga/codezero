import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql',import.meta.url),'utf8');
test('SQL draft cannot be mistaken for a live migration',()=>{
 assert.match(sql,/P0 DRAFT ONLY/);
 assert.match(sql,/NOT a production migration/);
 assert.match(sql,/begin;[\s\S]*commit;/);
});
test('each PL/pgSQL function has a valid dollar-quoted body',()=>{
 const definitions=sql.match(/create or replace function public\.p0_[\s\S]*?(?=revoke all on function public\.p0_)/g)??[];
 assert.equal(definitions.length,2);
 for(const body of definitions){
  assert.match(body,/\bas \$\$/);
  assert.match(body,/\n\$\$;/);
  assert.doesNotMatch(body,/\bas \$\s*\n/);
  assert.doesNotMatch(body,/\n\$;/);
 }
});
test('discount tables are private and grants do not have client policies',()=>{
 for(const table of ['p0_discount_grants','p0_discount_grant_events']){
  assert.ok(sql.includes('alter table public.'+table+' enable row level security;'));
  assert.ok(sql.includes('revoke all on table public.'+table+' from anon, authenticated;'));
 }
 assert.match(sql,/grant execute on function public\.p0_discount_grant_create[\s\S]*?to service_role/);
 assert.match(sql,/grant execute on function public\.p0_discount_grant_revoke[\s\S]*?to service_role/);
 assert.doesNotMatch(sql,/\bcreate policy\b/i);
});
test('support ticket snapshot protects original author and creation date',()=>{
 assert.match(sql,/add column if not exists plan_at_creation/);
 assert.match(sql,/new\.user_id is distinct from old\.user_id/);
 assert.match(sql,/new\.created_at is distinct from old\.created_at/);
 assert.match(sql,/TICKET_HISTORY_IMMUTABLE/);
 assert.match(sql,/Do NOT retrospectively fill old rows/);
});
test('discount management supports idempotency and audit events',()=>{
 assert.match(sql,/on conflict \(id\) do nothing/);
 assert.match(sql,/IDEMPOTENCY_PAYLOAD_CONFLICT_OR_REVOKED/);
 assert.match(sql,/insert into public\.p0_discount_grant_events/);
 assert.match(sql,/percent_off between 5 and 80 and percent_off % 5 = 0/);
});


test('server-side discount grant creation rejects an already elapsed end date',()=>{
 assert.match(sql,/p_end<=p_start or p_end<=clock_timestamp\(\)/);
 assert.match(sql,/raise exception 'INVALID_GRANT'/);
});
