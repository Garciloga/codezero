import test from 'node:test';
import assert from 'node:assert/strict';
import {validCompanyManagementActionForm as valid} from '../lib/company-manage-input.ts';
const samples={
 contract_create:{name:'QA Company',owner_email:'qa@example.test',reference:'QA-001',seats:'5',plan:'enterprise',valid_until:'2026-12-31'},
 contract_update:{organization_id:'00000000-0000-4000-8000-000000000001',reference:'QA-001',seats:'5',plan:'enterprise',valid_until:'2026-12-31',active:'1'},
 invite:{organization_id:'00000000-0000-4000-8000-000000000001',email:'qa@example.test',role:'learner',reports_to:'',team_id:''},
 retry_invite:{organization_id:'00000000-0000-4000-8000-000000000001',invitation_id:'00000000-0000-4000-8000-000000000002'},
 team:{organization_id:'00000000-0000-4000-8000-000000000001',team_id:'',name:'QA Team',user_id:'',member:'1',can_view:'1',can_invite:'1'},
 revoke:{organization_id:'00000000-0000-4000-8000-000000000001',invitation_id:'00000000-0000-4000-8000-000000000002'},
 brand_permission:{organization_id:'00000000-0000-4000-8000-000000000001',user_id:'00000000-0000-4000-8000-000000000002',enabled:'1'},
};
const make=(action,fields)=>{const f=new FormData();f.set('action',action);for(const [k,v] of Object.entries(fields))f.set(k,v);return f;};
for(const [action,fields] of Object.entries(samples)){
 test(`${action}: existing scalar form remains valid`,()=>assert.equal(valid(make(action,fields)),true));
 test(`${action}: unknown privilege field rejected`,()=>{const f=make(action,fields);f.set('is_platform_owner','1');assert.equal(valid(f),false);});
 test(`${action}: duplicate scalar rejected`,()=>{const f=make(action,fields);const key=Object.keys(fields)[0];f.append(key,'injected');assert.equal(valid(f),false);});
 test(`${action}: file in scalar rejected`,()=>{const f=make(action,fields);f.set(Object.keys(fields)[0],new Blob(['bad']),'bad.txt');assert.equal(valid(f),false);});
 test(`${action}: ambiguous action rejected`,()=>{const f=make(action,fields);f.append('action','contract_create');assert.equal(valid(f),false);});
}
test('unknown and inherited actions rejected',()=>{for(const a of ['','unknown','toString','constructor','__proto__'])assert.equal(valid(make(a,{})),false);});
test('checkboxes accept only absent or the submitted checked value',()=>{
 for(const [action,fields] of Object.entries(samples))for(const key of ['active','member','can_view','can_invite','enabled'].filter(k=>k in fields)){
  const f=make(action,fields);f.delete(key);assert.equal(valid(f),true);
  for(const value of ['0','false','true','','on','1 ','2']){f.set(key,value);assert.equal(valid(f),false,`${action}.${key}=${value}`);}
 }
});
test('team permission controls cannot be smuggled into an invitation',()=>{const f=make('invite',samples.invite);f.set('can_invite','1');assert.equal(valid(f),false);});
