import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261104100200_business_ops_rpc_privileges.sql');
const nav=read('lib/navigation-workspaces.ts');
const layout=read('app/business/operations/[organizationId]/layout.tsx');
test('all privileged trigger procedures disallow direct API execution',()=>{
 const section=sql.split('from public, anon, authenticated;')[0];
 for(const x of ['audit_trg','touch','handoff_guard','handoff_item_guard','task_guard','task_after','article_guard','article_after','onboarding_guard','onboarding_task_guard','role_guard','role_after'])assert.ok(section.includes('public.business_ops_'+x+'()'),x);
});
test('membership helpers reject anonymous RPC calls',()=>{
 const segment=sql.split('from public, anon, authenticated;')[1].split('from public, anon;')[0];
 for(const x of ['directory(uuid)','role(uuid)','is_lead(uuid)','is_admin(uuid)','is_member_of(uuid,uuid)'])assert.ok(segment.includes('public.business_ops_'+x),x);
});
test('production requires an explicit business module release switch',()=>{
 assert.match(layout,/VERCEL_ENV==='production'/);
 assert.match(layout,/GARCILOGA_BUSINESS_OPERATIONS_ENABLED/);
 assert.match(layout,/notFound\(\)/);
});
test('business menu is scoped to active organization and controlled by release flag',()=>{
 // The entry lives in the company pages (never in the global menu) and disappears while the module is closed.
 assert.doesNotMatch(nav,/\/business\/operations\//);
 const release=read('lib/business-operations/release.ts');
 assert.match(release,/VERCEL_ENV!=='production'/);
 assert.match(release,/GARCILOGA_BUSINESS_OPERATIONS_ENABLED/);
 for(const [page,org] of [['modules','org'],['ampliar','organizationId']]){
  const source=read('app/teams/[organizationId]/'+page+'/page.tsx');
  assert.match(source,/await companyContext\(/,page);
  assert.equal(source.split("href={'/business/operations/'+"+org+'}').length,2,page);
  assert.match(source,new RegExp("\\{businessModuleReleased\\('operations'\\)&&<Link [^\\n]*'/business/operations/'\\+"+org),page);
 }
});

test('entitlements enforce explicit per-organization allocation even if global release is on',()=>{
 const gate=read('lib/business-operations/server.ts');
 const acl=read('supabase/migrations/20261104100400_business_module_entitlements.sql');
 assert.match(gate,/business_module_entitlements/);
 assert.match(gate,/intelligence_enabled/);
 assert.match(gate,/operations_enabled/);
 assert.match(acl,/grant select on public\.business_module_entitlements to authenticated/);
 assert.doesNotMatch(acl,/grant (insert|update|delete|all) on public\.business_module_entitlements to authenticated/i);
});

test('API loaders also respect global release switches in production',()=>{
 const gate=read('lib/business-operations/server.ts');
 assert.match(gate,/const globalFlag=product==='operations'/);
 assert.match(gate,/if\(globalFlag!=='1'\)return null/);
});

test('business ops storage blocks direct authenticated bucket reads despite inherited broad policies',()=>{
 const s=read('supabase/migrations/20261104100600_business_ops_storage_read_deny.sql');
 assert.match(s,/storage\.objects as restrictive for select to authenticated/);
 assert.match(s,/bucket_id <> 'business-ops'/);
});
