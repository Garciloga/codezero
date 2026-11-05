import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const draft=read('docs/commercial/sql/enterprise_modular_quotes_REVIEW_ONLY.sql');
const lifecycle=read('lib/enterprise-quote-lifecycle-proposal.ts');

test('review-only quote schema is not installed in Supabase migrations',()=>{
 assert.match(draft,/DO NOT APPLY AS A PRODUCTION MIGRATION/);
 assert.match(draft,/create table if not exists public\.enterprise_modular_quotes/);
 assert.match(draft,/create table if not exists public\.enterprise_modular_quote_revisions/);
 assert.match(draft,/primary key\(quote_id,revision\)/);
 assert.match(draft,/foreign key \(quote_id,organization_id\) references public\.enterprise_modular_quotes\(id,organization_id\)/);
});
test('all exposed quote tables enable RLS and deny direct client access',()=>{
 for(const table of ['enterprise_modular_quotes','enterprise_modular_quote_revisions']){
  assert.match(draft,new RegExp('alter table public\\.'+table+' enable row level security'));
  assert.match(draft,new RegExp('revoke all on public\\.'+table+' from public,anon,authenticated'));
 }
 assert.doesNotMatch(draft,/grant (?:select|insert|update|delete) on public\.enterprise_modular_quotes to authenticated/i);
 assert.doesNotMatch(draft,/grant (?:select|insert|update|delete) on public\.enterprise_modular_quote_revisions to authenticated/i);
});
test('revision events append only, and owner approval never confers entitlements',()=>{
 assert.match(draft,/before update or delete on public\.enterprise_modular_quote_revisions/);
 assert.match(draft,/QUOTE_HISTORY_APPEND_ONLY/);
 assert.match(draft,/SELECT \.\.\. FOR UPDATE/);
 assert.match(lifecycle,/QUOTE_REVISION_CONFLICT/);
 assert.match(lifecycle,/ACTOR_TENANT_MISMATCH/);
 assert.match(lifecycle,/owner_approved/);
 assert.doesNotMatch(lifecycle,/stripe\.checkout|subscriptions\.create|createAdminSupabase/);
});

test('draft transaction cannot accept NULL/missing JSON fields as valid quotes',()=>{
 const rpc=read('docs/commercial/sql/enterprise_modular_quote_commit_REVIEW_ONLY.sql');
 assert.match(rpc,/jsonb_typeof\(p_snapshot->'quote'\) is distinct from 'object'/);
 assert.match(rpc,/jsonb_typeof\(p_snapshot->'request'\) is distinct from 'object'/);
 assert.match(rpc,/v_revision is null or v_seats is null/);
 assert.match(rpc,/is distinct from \(v_monthly\*v_seats\*12\)/);
 assert.match(draft,/snapshot \? 'quoteId'/);
 assert.match(draft,/snapshot \? 'request'/);
 assert.match(draft,/snapshot \? 'quote'/);
});
