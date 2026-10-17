import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCompanyInvitationAcceptance as parse} from '../lib/company-invitation-acceptance.ts';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const id='00000000-0000-4000-8000-000000000007';
function form(invite=id,name='Learner QA'){
 const f=new FormData();f.set('invitation_id',invite);f.set('display_name',name);return f;
}
test('company acceptance needs one UUID and one trimmed human name',()=>{
 assert.deepEqual(parse(form(id,'  Learner QA  ')),{invitation_id:id,display_name:'Learner QA'});
 for(const bad of ['', 'not-an-id','00000000-0000-4000-8000-00000000000x'])assert.equal(parse(form(bad)),null);
 for(const bad of ['', '   ','X'.repeat(121),'two\nlines'])assert.equal(parse(form(id,bad)),null);
});
test('company acceptance refuses parameter pollution and uploaded scalar data',()=>{
 for(const key of ['invitation_id','display_name']){
  const dup=form();dup.append(key,'another');assert.equal(parse(dup),null,key+' duplicate');
  const file=form();file.set(key,new Blob(['binary']),'payload.txt');
  assert.equal(parse(file),null,key+' file');
 }
 const unexpected=form();unexpected.set('organization_role','owner');assert.equal(parse(unexpected),null);
 const absent=new FormData();assert.equal(parse(absent),null);
});
test('HTTP route authenticates and throttles before calling the privileged RPC',()=>{
 const source=read('app/api/teams/accept/route.ts');
 for(const token of ['workspaceEnabled()','trustedWorkspaceMutation(req','workspaceUser()','email_confirmed_at','consumeRateLimit(','boundedForm(req,4096)','readCompanyInvitationAcceptance(form)','accept_company_invitation']){
  assert.ok(source.includes(token),token);
 }
 assert.ok(source.indexOf('readCompanyInvitationAcceptance(form)')<source.indexOf('createAdminSupabase().rpc('));
 assert.match(source,/status:429/);assert.match(source,/FORM_TOO_LARGE.*\?413:400|status:413/);
 assert.doesNotMatch(source,/\.rpc\("accept_workspace_invitation"/);
});
test('QA-only company acceptance enforces verified email, seat ownership, team and atomic audit',()=>{
 const sql=read('supabase/qa/migrations/20261015_company_accept_invitation_qa_only.sql');
 for(const token of ['QA_COMPANY_ACCEPTANCE_DEPENDENCIES_MISSING','CREATE FUNCTION public.accept_company_invitation',
  'codezero_private.company_verified_email','organization_team_members','company_seat_usage','organization_audit_log',
  'REVOKE ALL ON FUNCTION','TO service_role'])assert.ok(sql.includes(token),token);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION public\.accept_workspace_invitation/);
 for(const path of ['supabase/qa/smoke_company_acceptance_transaction_rollback.sql',
 'supabase/qa/smoke_company_acceptance_denials_rollback.sql',
 'supabase/qa/smoke_company_acceptance_role_denial.sql']){
  const proof=read(path);assert.match(proof,/ROLLBACK;/);
 }
 const config=JSON.parse(read('vercel.json'));
 assert.equal(config.git.deploymentEnabled['gpt-work/launch-cycles-21-25-invite-accept-20261015'],false);
});
