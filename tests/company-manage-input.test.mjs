import test from 'node:test';
import assert from 'node:assert/strict';
import {unambiguousCompanyManagementForm,mexicoCityContractExpiry} from '../lib/company-manage-input.ts';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('existing enterprise actions have one unambiguous action and optional fields',()=>{
 for(const action of ['contract_create','contract_update','invite','retry_invite','team','revoke','brand_permission','create','refresh','member','assign']){
  const f=new FormData();f.set('action',action);f.set('organization_id','00000000-0000-4000-8000-000000000001');
  assert.equal(unambiguousCompanyManagementForm(f),true,action);
 }
});
test('all duplicate scalars, empty action, and uploaded files reject before privileged RPC',()=>{
 assert.equal(unambiguousCompanyManagementForm(new FormData()),false);
 for(const name of ['action','organization_id','seats','valid_until','plan','reference','name','owner_email','active','invitation_id','email','role','reports_to','team_id','user_id','member','can_view','can_invite','enabled','job_title','activity_key','competency']){
  const f=new FormData();f.set('action','invite');
  f.append(name,'first');f.append(name,'second');
  assert.equal(unambiguousCompanyManagementForm(f),false,'duplicate '+name);
  const file=new FormData();file.set('action','invite');file.set(name,new Blob(['bad']),'injected.txt');
  assert.equal(unambiguousCompanyManagementForm(file),false,'file '+name);
 }
});
test('company contract end-of-day preserves Mexico City calendar date and rejects impossible input',()=>{
 assert.equal(mexicoCityContractExpiry('2026-10-15'),'2026-10-16T05:59:59.999Z');
 assert.equal(mexicoCityContractExpiry('2028-02-29'),'2028-03-01T05:59:59.999Z');
 for(const value of ['',undefined,null,'2026-02-29','2026-04-31','2026-13-01','2026-00-15','2026-10-15T00:00:00Z','garbage',new Date()]){
  assert.equal(mexicoCityContractExpiry(value),null,String(value));
 }
});
test('both entrypoints reject ambiguous submitted fields before privilege use',()=>{
 const a=read('app/api/company/manage/route.ts');
 const b=read('app/api/teams/manage/route.ts');
 for(const body of [a,b]){
  assert.match(body,/unambiguousCompanyManagementForm\(form\)/);
  assert.ok(body.indexOf('unambiguousCompanyManagementForm(form)')<body.indexOf('createAdminSupabase()'));
 }
 assert.match(a,/mexicoCityContractExpiry\(form\.get\('valid_until'\)\)/);
 assert.match(a,/p_until:until/);
 assert.match(b,/consumeRateLimit\('team-manage:'\+context\.user\.id,120,600\)/);
});
