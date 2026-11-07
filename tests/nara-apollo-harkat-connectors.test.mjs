import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateFromApolloAccount,candidateFromApolloContact,candidateFromInput} from '../lib/nara/sales/connector-records.ts';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Apollo company and contact normalize to distinct stable external IDs',()=>{
 const account=candidateFromApolloAccount({id:'abc123',name:'Empresa Test México',sanitized_phone:'+525555555555'});
 const contact=candidateFromApolloContact({id:'person123',first_name:'Ana',last_name:'López',
  organization_name:'Empresa Test México',email:'ANA@empresa.test'});
 assert.equal(account?.external_ref,'account:abc123');
 assert.equal(contact?.external_ref,'contact:person123');
 assert.equal(contact?.email,'ana@empresa.test');
 assert.equal(contact?.company,account?.company);
 assert.equal(contact?.provider,'apollo');
});
test('Apollo import fails closed for missing IDs, company or malformed email',()=>{
 assert.equal(candidateFromApolloAccount({id:'',name:'Sin ID'}),null);
 assert.equal(candidateFromApolloContact({id:'person',organization_name:'',email:'mail@example.org'}),null);
 assert.equal(candidateFromInput('nara',{external_ref:'nara_1',company:'Empresa',
  email:'wrong'}),null);
});
test('Nara manual intake and Apollo owner sync use identical ingest service',()=>{
 const shared=read('lib/nara/sales/ingest-server.ts');
 for(const token of ['crm_register_prospect','p_identity_source:candidate.provider',
  'p_external_ref:candidate.external_ref','IDENTITY_REVIEW_REQUIRED','KEPT_ARCHIVED'])
  assert.ok(shared.includes(token),'Missing '+token);
 const imports=['app/api/admin/nara-sales/import/route.ts',
  'app/api/admin/crm/import/route.ts','lib/nara/sales/apollo-sync-server.ts'];
 for(const path of imports)assert.match(read(path),/ingestSalesCandidate/);
});
test('Apollo only reads saved 0-credit records; auth and cron keep it disabled without owner key',()=>{
 const worker=read('lib/nara/sales/apollo-sync-server.ts');
 assert.match(worker,/api\/v1\/accounts\/search/);
 assert.match(worker,/api\/v1\/contacts\/search/);
 assert.match(worker,/cache:'no-store'/);
 assert.match(worker,/creditsSpent:0/);
 assert.doesNotMatch(worker,/api\\/v1\\/mixed_people|sendEmail|createCampaign|add_contact_ids|emailer/i);
 const cron=read('app/api/cron/apollo-harkat-sync/route.ts');
 assert.match(cron,/CRON_SECRET/);
 assert.match(cron,/timingSafeEqual/);
 assert.match(cron,/GARCILOGA_APOLLO_SYNC_ENABLED/);
 assert.match(cron,/GARCILOGA_APOLLO_API_KEY/);
 assert.match(cron,/OWNER_NOT_UNIQUE/);
 const manual=read('app/api/admin/nara-sales/apollo-sync/route.ts');
 assert.match(manual,/isTrustedBrowserRequest/);
 assert.match(manual,/staff\.profile\.role!=='owner'/);
});
test('Nara Sales visibly links Harkat import, Apollo state and manual sync',()=>{
 const page=read('app/admin/nara-sales/page.tsx');
 assert.match(page,/\/api\/admin\/nara-sales\/import/);
 assert.match(page,/\/api\/admin\/nara-sales\/apollo-sync/);
 assert.match(page,/GARCILOGA_APOLLO_API_KEY/);
 const vercel=JSON.parse(read('vercel.json'));
 assert.equal(vercel.crons.filter(x=>x.path==='/api/cron/apollo-harkat-sync').length,1);
});
