import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classifyHarkatAccount,previewHarkatAudience,validAudienceCategory} from '../lib/harkat/communications-audience.ts';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const row=(id,stage,organization_id=null,emails=[])=>({
 id,name:'Empresa '+id,stage,organization_id,
 crm_contacts:emails.map(email=>({full_name:'Contacto',email}))
});
const orgs=[{id:'active-org',active:true},{id:'inactive-org',active:false}];
const agreements=[{organization_id:'active-org',active:true,valid_until:'2027-06-01'}];
const base={
 accounts:[
  row('c','won','active-org',['directora@example.com']),
  row('p','contacted',null,['ventas@example.com','ventas@example.com']),
  row('l','lost',null,['perdido@example.com']),
  row('z','won','inactive-org',['churn@example.com']),
  row('u','won',null,['unverified@example.com']),
 ],
 organizations:orgs,contracts:agreements,archivedAccountIds:[],
 preferences:[],today:'2026-11-09'
};
test('Harkat makes active clients, prospects, lost and churn mutually exclusive',()=>{
 const statuses=base.accounts.map(a=>classifyHarkatAccount(a,new Map(orgs.map(x=>[x.id,x])),new Map([['active-org',agreements]]),'2026-11-09'));
 assert.deepEqual(statuses,['clients','prospects','lost','churn','unverified']);
 assert.equal(validAudienceCategory('lost','critical_incident'),false);
 assert.equal(validAudienceCategory('clients','critical_incident'),true);
});
test('Marketing does not interpret a CRM email as consent, respects opt-out and globally deduplicates',()=>{
 let x=previewHarkatAudience({...base,audience:'prospects',category:'marketing'});
 assert.equal(x.contactCount,1);
 assert.equal(x.duplicates,1);
 assert.equal(x.missingConsent,1);
 assert.equal(x.eligible.length,0);
 x=previewHarkatAudience({...base,audience:'prospects',category:'marketing',
  preferences:[{email:'ventas@example.com',marketing_opt_in_at:'2026-11-01',marketing_consent_source:'confirmed_signup',marketing_opt_out_at:null,blocked_at:null}]});
 assert.deepEqual(x.eligible.map(y=>y.email),['ventas@example.com']);
 x=previewHarkatAudience({...base,audience:'prospects',category:'marketing',
  preferences:[{email:'ventas@example.com',marketing_opt_in_at:'2026-11-01',marketing_consent_source:'confirmed_signup',marketing_opt_out_at:'2026-11-03',blocked_at:null}]});
 assert.equal(x.eligible.length,0);
});
test('Archived records and blocked recipients are excluded; urgent category is client-only',()=>{
 const x=previewHarkatAudience({...base,audience:'clients',category:'critical_incident',
  preferences:[{email:'directora@example.com',marketing_opt_in_at:null,marketing_opt_out_at:null,blocked_at:'2026-11-02'}]});
 assert.equal(x.eligible.length,0);assert.equal(x.blocked,1);
 const y=previewHarkatAudience({...base,audience:'churn',category:'product_update',archivedAccountIds:['z']});
 assert.equal(y.accountCount,0);assert.equal(y.archivedAccounts,1);
 assert.throws(()=>previewHarkatAudience({...base,audience:'lost',category:'service_notice'}));
});
test('Phase 1 is private, draft-only, and cannot send even after migration',()=>{
 const page=read('app/admin/crm/comunicaciones/page.tsx');
 const route=read('app/api/admin/crm/comunicaciones/route.ts');
 const sql=read('supabase/migrations/20261110192000_harkat_communications_drafts.sql');
 assert.match(page,/staff\.profile\.role!=='owner'/);
 assert.match(route,/isTrustedBrowserRequest\(req\)/);
 assert.match(route,/staff\.profile\.role!=='owner'/);
 assert.match(route,/status:'draft'/);
 assert.match(sql,/check \(status='draft'\)/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.harkat_communication_campaigns from public, anon, authenticated/);
 assert.doesNotMatch(route,/sendEmail|fetch\(|resend|smtp|mailgun|sendgrid|scheduleBatch/i);
});
