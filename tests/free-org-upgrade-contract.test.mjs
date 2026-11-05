import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const migration=read('supabase/migrations/20261108110000_free_org_upgrade_paid_activation.sql');
const upgrade=read('app/api/organizations/free/upgrade/route.ts');
const free=read('app/organizations/free/[organizationId]/page.tsx');
const invitation=read('app/organizations/free/join/page.tsx');

test('upgrade can only be activated by a verified paid seat sync',()=>{
 assert.match(migration,/if not p_active or not p_paid or p_until<=now\(\)/);
 assert.match(migration,/if free_used>p_seats then raise exception 'SEATS_BELOW_USAGE'/);
 assert.match(migration,/insert into public\.organizations\(id,name\) values\(org,free_row\.name\)/);
 assert.match(migration,/upgraded_organization_id=org/);
 assert.match(upgrade,/validSeatPrice/);
 assert.match(upgrade,/checkout\.sessions\.create/);
 assert.match(upgrade,/free_org_upgrade_reserve/);
 assert.doesNotMatch(upgrade,/\.from\(['"]organizations['"]\)\.insert/);
});

test('members and pending invite links carry over with unchanged org UUID',()=>{
 assert.match(migration,/insert into public\.organization_memberships/);
 assert.match(migration,/from public\.free_organization_memberships m where m\.organization_id=org/);
 assert.match(migration,/insert into public\.organization_invitations\(id,organization_id,email,role,created_by,expires_at\)/);
 assert.match(migration,/select i\.id,org,i\.email/);
 assert.match(invitation,/redirect\('\/teams\/join\?id='/);
 assert.match(free,/redirect\('\/teams\/'\+organizationId\)/);
});

test('authorization binds every checkout to current owner and whitelisted price',()=>{
 assert.match(upgrade,/\.eq\('owner_id',session\.user\.id\)/);
 assert.match(upgrade,/\.eq\('free_organization_id',org\)/);
 assert.match(upgrade,/trustedWorkspaceMutation/);
 assert.match(upgrade,/form\.get\('payment_authorization'\)!=='1'/);
 assert.match(upgrade,/garciloga_seat_order:orderId/);
 assert.match(upgrade,/idempotencyKey:'free-org-upgrade-'/);
 assert.match(upgrade,/free_upgrade_checkout_id:'creating:'/);
 assert.match(upgrade,/const expiration=claimTime\?/);
});

test('upgrade is not automatically completed by returning from Stripe',()=>{
 assert.match(free,/upgrade==='processing'/);
 assert.match(free,/La organización seguirá gratuita hasta que se confirme el pago/);
 assert.match(migration,/upgrade_checkout_expires_at/);
 assert.match(migration,/raise exception 'UPGRADE_PENDING'/);
});
