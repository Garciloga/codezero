import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261104112000_performance_launch_all_orgs.sql',import.meta.url),'utf8');
test('go-live grants current and future orgs without overriding configured entitlements',()=>{
 assert.match(sql,/update public\.commercial_modules[\s\S]*set active=true[\s\S]*key='performance_reviews'/i);
 assert.match(sql,/insert into public\.organization_module_entitlements/i);
 assert.match(sql,/from public\.organizations o/i);
 assert.match(sql,/after insert on public\.organizations/i);
 assert.match(sql,/on conflict \(organization_id,entitlement_key\) do nothing/gi);
 assert.equal(sql.match(/on conflict \(organization_id,entitlement_key\) do nothing/gi)?.length,2);
});
test('included launch access is not a Stripe invoice or bypass of tenant RLS',()=>{
 assert.match(sql,/seat_limit,valid_until,active,sources/);
 assert.match(sql,/launch_included_unbilled_20261104/);
 assert.match(sql,/revoke all on function codezero_private\.grant_performance_launch_to_new_org\(\)/i);
 assert.doesNotMatch(sql,/grant execute[\s\S]+(?:anon|public)/i);
 assert.doesNotMatch(sql,/alter table .*disable row level security|drop policy|stripe\.checkout|stripe_secret|insert into .*subscriptions|insert into .*stripe/i);
 assert.match(sql,/security definer set search_path = ''/i);
});
