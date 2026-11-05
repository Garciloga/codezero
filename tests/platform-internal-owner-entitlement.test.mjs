import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261108130000_platform_internal_owner_unrestricted.sql');
const unlimitedInvites=read('supabase/migrations/20261108131000_platform_internal_invites_unlimited.sql');
const owner=read('lib/platform-internal-server.ts');
const profile=read('app/profile/page.tsx');
const company=read('app/teams/[organizationId]/ampliar/page.tsx');
const billing=read('lib/commercial-billing-server.ts');
const admin=read('app/api/company/manage/route.ts');

test('internal founder tenant stays isolated from customer organizations',()=>{
 assert.match(sql,/internal_key='garciloga_platform'/);
 assert.match(sql,/INTERNAL_GARCILOGA_SOURCE_NOT_FOUND/);
 assert.match(sql,/ANOTHER_INTERNAL_ORGANIZATION_EXISTS/);
 assert.match(sql,/o\.name<>'Garciloga'/);
 assert.match(sql,/where id='028b4041-8f7b-4065-bce1-8522df021fba'/);
 assert.match(sql,/platform_owner_id=new\.user_id/);
 assert.match(unlimitedInvites,/not codezero_private\.platform_internal_org\(p_org\) and public\.company_seat_usage\(p_org\)>=limit_seats/);
 assert.match(sql,/p\.role='owner'/);
 assert.match(sql,/platform_internal_org\(p_org\)/);
 assert.match(sql,/raise exception 'PLATFORM_OWNER_PRIVATE'/);
 assert.match(sql,/if codezero_private\.platform_internal_org\(p_org\) then raise exception 'INTERNAL_ORG_NO_CHARGE'/);
 assert.match(owner,/eq\('platform_owner_id',userId\)/);
 assert.match(owner,/member\?\.role!=='owner'/);
});

test('founder has real enterprise membership, no Stripe order and no Free limitations',()=>{
 assert.match(sql,/insert into public\.organizations\(id,name\) values\(o\.id,o\.name\)/);
 assert.match(sql,/insert into public\.organization_memberships/);
 assert.match(sql,/insert into public\.organization_contracts/);
 assert.match(sql,/GARCILOGA-PLATFORM-INTERNAL-NO-CHARGE/);
 assert.match(sql,/plan_name='enterprise'/);
 assert.match(sql,/upgraded_organization_id=o\.id/);
 assert.match(sql,/insert into public\.business_module_entitlements/);
 assert.match(sql,/insert into public\.organization_module_entitlements/);
 assert.match(sql,/seat_limit=0/);
 assert.match(sql,/insert into public\.tt_employees/);
 assert.match(sql,/insert into public\.tt_policy_assignments/);
 assert.doesNotMatch(sql,/stripe\.checkout|stripe\.subscriptions\.create/);
});

test('personal quotas are unlimited only through verified founder entitlement',()=>{
 assert.match(sql,/create or replace view public\.account_entitlements/);
 assert.match(sql,/when founder\.internal then \(-1\)::integer/g);
 assert.match(sql,/codezero_private\.platform_internal_org\(m\.organization_id\)/);
 assert.match(sql,/end as ai_query_limit/);
 assert.match(profile,/internalOrganization\?/);
 assert.match(profile,/Cuenta propietaria|cuotas internas|cuenta propietaria/i);
});

test('internal company cannot accidentally be commercially invoiced',()=>{
 assert.match(billing,/if\(await isPlatformInternalOrganization\(o\.org\)\)throw Error\("INTERNAL_ORG_NO_CHARGE"\)/);
 assert.match(admin,/INTERNAL_ORG_NO_CHARGE/);
 assert.match(company,/if\(await isPlatformInternalOrganization\(organizationId\)\)/);
 assert.match(company,/No se necesita Stripe/);
 assert.match(company,/sin cargo/i);
});
