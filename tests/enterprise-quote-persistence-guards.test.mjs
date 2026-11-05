import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const adapter=read('lib/enterprise-quote-persistence-server.ts');
const schema=read('docs/commercial/sql/enterprise_modular_quotes_REVIEW_ONLY.sql');
const rpc=read('docs/commercial/sql/enterprise_modular_quote_commit_REVIEW_ONLY.sql');

test('quote persistence is server-only, restricted to explicit sandbox with two separate flags',()=>{
 assert.match(adapter,/import 'server-only'/);
 assert.match(adapter,/workspaceSandboxEnabled\(env\)/);
 assert.match(adapter,/GARCILOGA_ENTERPRISE_QUOTE_WRITES/);
 assert.match(adapter,/GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED/);
 assert.match(adapter,/requireSandbox\(\);requireIdentifiers/);
 assert.doesNotMatch(adapter,/stripe\.|checkout\.sessions|subscription\.create/);
});
test('manager and platform owner are verified from active server-side membership',()=>{
 assert.match(adapter,/companyContext\(org\)/);
 assert.match(adapter,/!ctx\|\|!ctx\.manager/);
 assert.match(adapter,/platformInternalOrganizationForOwner\(session\.user\.id\)/);
 assert.match(adapter,/isPlatformInternalOrganization\(org\)/);
 assert.match(adapter,/current\.organizationId!==args\.organizationId/);
});
test('all mutations cross a single atomic RPC boundary, not client table writes',()=>{
 assert.match(adapter,/admin\.rpc\('enterprise_quote_commit'/);
 assert.match(adapter,/p_expected_revision:args\.expectedRevision/);
 assert.match(adapter,/p_request_key:args\.requestKey/);
 assert.match(adapter,/\.eq\('organization_id',args\.organizationId\)/);
 assert.doesNotMatch(adapter,/admin\.from\('enterprise_modular_quotes'\)\.insert/);
 assert.doesNotMatch(adapter,/admin\.from\('enterprise_modular_quote_revisions'\)\.insert/);
});
test('review SQL defines locked revision CAS with scoped idempotency and service-only execution',()=>{
 assert.match(rpc,/security invoker/);
 assert.match(rpc,/for update/);
 assert.match(rpc,/v_header\.current_revision<>p_expected_revision/);
 assert.match(rpc,/r\.organization_id=p_org and r\.request_key=p_request_key/);
 assert.match(rpc,/QUOTE_REVISION_CONFLICT/);
 assert.match(rpc,/QUOTE_CHANGED_AFTER_CONSENT/);
 assert.match(rpc,/QUOTE_PLATFORM_OWNER_REQUIRED/);
 assert.match(rpc,/grant execute on function public\.enterprise_quote_commit/);
 assert.match(rpc,/to service_role/);
 assert.match(rpc,/from public,anon,authenticated/);
 assert.match(schema,/unique\(quote_id,request_key\)/);
 assert.match(schema,/snapshot jsonb not null/);
 assert.match(schema,/snapshot->'request'=request_snapshot/);
 assert.match(schema,/enable row level security/);
});
test('review-only database sources must remain outside executable migrations',()=>{
 assert.match(schema,/DO NOT APPLY AS A PRODUCTION MIGRATION/);
 assert.match(rpc,/Do NOT apply to production/);
});

test('idempotency never replays a different decision payload or previous revision',()=>{
 assert.match(rpc,/p_expected_revision=\(v_existing->>'revision'\)::integer-1/);
 assert.match(rpc,/v_existing->'request'=p_snapshot->'request'/);
 assert.match(rpc,/v_existing->'quote'=p_snapshot->'quote'/);
 assert.match(rpc,/v_existing->>'decisionReason' is not distinct from p_snapshot->>'decisionReason'/);
 assert.match(rpc,/p_expected_revision=0 and v_existing_actor=p_actor/);
});
