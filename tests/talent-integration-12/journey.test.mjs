import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integratedFixture,users,ORG_A,ORG_B,uuid} from '../fixtures/talent-integrated.mjs';
import {quote,accept} from '../../lib/talent/finance/domain.ts';
import {invitationHash} from '../../lib/talent/network/invitation.ts';
import {contactHash} from '../../lib/talent/network/identity.ts';

// Browser/HTTP tests reuse this same composed fixture; no schema or engine substitutes.
test('composed publication → own application → pipeline → offer → finance placement → onboarding, with atomic rollback',async()=>{
 const f=await integratedFixture(),{db,as,rpc,vacancy,clients}=f;
 try{
  assert.equal((await as(users.candidateA,'select * from talent_candidate_vacancies')).rows.length,0);
  await f.publish();
  const publicRows=(await as(users.candidateA,'select * from talent_candidate_vacancies')).rows;
  assert.equal(publicRows.length,1);assert.equal(publicRows[0].modality,null);
  assert.equal((await as(users.candidateA,'select * from talent_vacancies')).rows.length,0,'no private vacancy source fields exposed');
  assert.equal((await as(users.candidateB,'select * from talent_candidate_vacancies')).rows.length,0);
  const app=(await as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),vacancy])).rows[0].id;
  assert.equal((await as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),vacancy])).rows[0].id,app);
  assert.equal((await db.query('select count(*)::int n from talent02_private.candidate_assignments where organization_id=$1 and client_id=$2 and candidate_id=$3',[ORG_A,clients[0].id,uuid(121)])).rows[0].n,1);
  assert.equal((await as(users.recruiterA,'select id from talent_candidates where id=$1',[uuid(121)])).rows.length,1);
  await assert.rejects(as(users.recruiterA,"update talent_applications set stage='screening' where id=$1",[app]),/TALENT_VERSION_CONFLICT/);
  for(const stage of ['screening','interview','assessment','shortlisted','offer']){
   const v=(await db.query('select version from talent_applications where id=$1',[app])).rows[0].version;
   await as(users.recruiterA,'select talent_move_application_v1($1,$2,$3,$4)',[app,v,stage,crypto.randomUUID()]);
  }
  const offer=uuid(630),terms={salary_cents:2000000,currency:'MXN',start_date:new Date().toISOString().slice(0,10),expires_at:new Date(Date.now()+86400000).toISOString(),conditions:'Condiciones de QA sujetas a revisión legal',legal_version:'qa-v1'};
  const base={offerId:offer,applicationId:app,requestId:crypto.randomUUID(),expectedVersion:0,termsVersion:0,action:'revise',reason:'QA oferta',terms};
  let o=await rpc('talent07_offer_command',ORG_A,users.recruiterA,base);
  for(const [action,actor] of [['review',users.recruiterA],['authorize',users.ownerA],['publish',users.recruiterA]])o=await rpc('talent07_offer_command',ORG_A,actor,{...base,terms:undefined,expectedVersion:o.version,termsVersion:o.termsVersion,requestId:crypto.randomUUID(),action});
  assert.equal((await rpc('talent07_catalog',ORG_A,users.candidateA,true)).offers.length,1);
  const foreign=(await rpc('talent07_catalog',ORG_A,users.outsider,true)).offers;assert.deepEqual(foreign,[]);
  await assert.rejects(as(users.candidateB,'select talent07_read_offer($1,$2,$3,true)',[ORG_A,users.candidateB,offer],'service_role'),/TALENT_NOT_FOUND/);
  o=await rpc('talent07_offer_command',ORG_A,users.candidateA,{...base,terms:undefined,expectedVersion:o.version,termsVersion:o.termsVersion,requestId:crypto.randomUUID(),action:'accept'});
  assert.equal(o.status,'accepted');
  const event=(await db.query('select * from talent07_accepted_outbox where offer_id=$1',[offer])).rows[0];
  const project=uuid(640),q=quote({kind:'success',tier:'essential',monthlyFixedSalary:2000000,taxBps:1600});
  const state=accept({quote:q,termsText:'QA contrato',termsVersion:'qa-1',expiresAt:terms.expires_at,status:'sent',work:[],commissions:[],evidence:{}},'qa-hash',users.ownerA,'QA Company',new Date());
  await as(users.ownerA,'select talent_finance_save_v1($1,$2,$3,$4,$5,0,$6,$7,$8,$9,$10)',[ORG_A,project,clients[0].id,vacancy,users.ownerA,state,'qa-hash',crypto.randomUUID(),'qa-create','create'],'service_role');
  const command={eventId:event.id,projectId:project,projectVersion:1,startDate:terms.start_date,evidence:'QA effective start confirmed',requestId:crypto.randomUUID()};
  await assert.rejects(rpc('talent12_confirm_hire',ORG_A,users.recruiterA,command),/TALENT_FORBIDDEN/);
  await assert.rejects(rpc('talent12_confirm_hire',ORG_B,users.ownerB,command),/TALENT_NOT_FOUND/);
  await db.exec(`create function public.qa_fail_hire() returns trigger language plpgsql as $$begin raise exception 'QA_INJECTED_FAILURE';end$$;
   create trigger qa_fail_hire before insert on public.talent12_events for each row execute function public.qa_fail_hire();`);
  await assert.rejects(rpc('talent12_confirm_hire',ORG_A,users.ownerA,command),/QA_INJECTED_FAILURE/);
  assert.equal((await db.query('select count(*)::int n from talent12_hire_inbox')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from talent_placements')).rows[0].n,0);
  assert.equal((await db.query('select acknowledged_at from talent07_accepted_outbox where id=$1',[event.id])).rows[0].acknowledged_at,null);
  assert.equal((await db.query('select version from talent_finance_projects where id=$1',[project])).rows[0].version,1);
  assert.equal((await db.query('select stage from talent_applications where id=$1',[app])).rows[0].stage,'offer');
  await db.exec('drop trigger qa_fail_hire on public.talent12_events;drop function public.qa_fail_hire()');
  const hire=await rpc('talent12_confirm_hire',ORG_A,users.ownerA,command);
  assert.equal(hire.replay,false);
  assert.equal((await rpc('talent12_confirm_hire',ORG_A,users.ownerA,{...command,requestId:crypto.randomUUID()})).placementId,hire.placementId);
  await assert.rejects(rpc('talent12_confirm_hire',ORG_A,users.ownerA,{...command,evidence:'Different confirmation'}),/TALENT_IDEMPOTENCY_CONFLICT/);
  assert.equal((await db.query('select stage from talent_applications where id=$1',[app])).rows[0].stage,'hired');
  assert.equal((await db.query("select actor_id from talent_pipeline_events where application_id=$1 and to_stage='hired'",[app])).rows[0].actor_id,users.ownerA);
  assert.ok((await db.query('select acknowledged_at from talent07_accepted_outbox where id=$1',[event.id])).rows[0].acknowledged_at);
  const placement=(await db.query('select * from talent_placements where id=$1',[hire.placementId])).rows[0];assert.equal(Number(placement.fee_cents),q.lines.find(l=>l.key==='fee').cents);
  assert.equal((await db.query('select state from talent_finance_projects where id=$1',[project])).rows[0].state.evidence.effective_start,hire.placementId);
  assert.equal((await db.query('select count(*)::int n from talent_finance_invoices')).rows[0].n,0,'does not activate charges');
  // Existing enterprise membership is independent of hiring; never auto-create seats.
  await assert.rejects(as(users.ownerA,'select talent_development_command_v1($1,$2,$3,$4,0,$5)',[ORG_A,users.ownerA,'invite',uuid(650),{placement_id:hire.placementId,position_key:'customer_support'}],'service_role'),/TALENT_FORBIDDEN/);
  await db.query("insert into organization_memberships(organization_id,user_id,role) values($1,$2,'learner')",[ORG_A,users.candidateA]);
  await as(users.ownerA,'select talent_development_command_v1($1,$2,$3,$4,0,$5)',[ORG_A,users.ownerA,'invite',uuid(650),{placement_id:hire.placementId,position_key:'customer_support'}],'service_role');
  await as(users.candidateA,'select talent_development_command_v1($1,$2,$3,$4,1,$5)',[ORG_A,users.candidateA,'consent',uuid(650),{enroll:true,skills_shared:false,mobility_shared:false,policy_version:'talent-development-v1'}],'service_role');
  assert.equal((await db.query('select state from talent_development_bridges where id=$1',[uuid(650)])).rows[0].state,'active');
 }finally{await f.close();}
});

test('consent order ignores forged timestamps, revocation and expiry propagate to 05/06/07',async()=>{
 const f=await integratedFixture(),{db,as}=f;
 try{
  for(const granted of [true,false])await as(users.candidateA,'insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by,recorded_at) values($1,$2,$3,$4,$5,$6,$7)',[ORG_A,uuid(121),'processing',granted,'qa',users.candidateA,'2099-01-01'],'service_role');
  const state=(await as(users.candidateA,'select * from talent_consent_state where candidate_id=$1',[uuid(121)])).rows[0];assert.equal(state.granted,false);assert.ok(new Date(state.recorded_at)<new Date('2099-01-01'));
  assert.equal((await db.query("select granted from talent07_consent_state where candidate_id=$1 and purpose='processing'",[uuid(121)])).rows[0].granted,false);
  await assert.rejects(as(users.candidateA,'update talent_consents set granted=true where candidate_id=$1',[uuid(121)]),/permission denied/);
  await assert.rejects(as(users.candidateA,'insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by,ledger_order) overriding system value values($1,$2,$3,true,$4,$5,99999)',[ORG_A,uuid(121),'processing','qa',users.candidateA]),/permission denied/);
  await as(users.candidateA,"insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by,expires_at) values($1,$2,'assessments',true,'qa',$3,clock_timestamp()+interval '200 milliseconds')",[ORG_A,uuid(121),users.candidateA]);
  assert.equal((await db.query("select granted from talent07_consent_state where candidate_id=$1 and purpose='assessments'",[uuid(121)])).rows[0].granted,true);
  await db.query('select pg_sleep(0.3)');
  assert.equal((await db.query("select granted from talent_consent_state where candidate_id=$1 and purpose='assessments'",[uuid(121)])).rows[0].granted,false);
  assert.equal((await db.query("select granted from talent07_consent_state where candidate_id=$1 and purpose='assessments'",[uuid(121)])).rows[0].granted,false);
 }finally{await f.close();}
});

test('sourcing invitation binds verified identity, explicit consents and one CRM client atomically',async()=>{
 const f=await integratedFixture(),{db,as}=f;
 try{
  await f.publish();
  const source=uuid(700),network=uuid(701),token='I'.repeat(32),hash=invitationHash(token),pepper='qa-only-pepper-at-least-thirty-two-characters';
  const emailHash=contactHash('ana@example.test',pepper);
  await db.query(`insert into talent_network_sources(id,kind,name,origin,legal_basis,evidence,owner,approved,approved_by,expires_at)
   values($1,'manual_human','QA sourcing','Human QA','consent','Explicit source QA',$2,true,$3,now()+interval '1 day')`,[source,users.recruiterA,users.ownerA]);
  await db.query(`insert into talent_network_candidates(id,display_name,email_hash,source,source_id,consents) values($1,'QA Prospect',$2,'manual_human',$3,$4)`,[network,emailHash,source,[{purpose:'contact',basis:'consent',granted_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),withdrawn_at:null,evidence:'QA consent'}]]);
  const issue=async(actor,req=uuid(702),h=hash)=>as(actor,'select talent12_network_invite($1,$2,$3,$4,$5,$6) r',[ORG_A,actor,network,f.vacancy,req,h],'service_role');
  await issue(users.recruiterA);assert.equal((await issue(users.recruiterA)).rows[0].r.replay,true);
  const preview=(user,h)=>as(user,'select talent12_invitation_preview($1,$2,$3) r',[hash,user,h],'service_role');
  assert.equal((await preview(users.candidateA,emailHash)).rows[0].r.company,'Integrated A');
  await assert.rejects(preview(users.outsider,'wrong-hash'),/TALENT_NOT_FOUND/);
  await assert.rejects(issue(users.ownerB),/TALENT_FORBIDDEN/);
  const decide=(actor,h=emailHash,processing=true,sharing=true)=>as(actor,'select talent12_network_decide($1,$2,$3,$4,$5,$6,false,false) r',[hash,actor,h,'accept',processing,sharing],'service_role');
  await assert.rejects(decide(users.outsider,contactHash(users.outsider+'@example.test',pepper)),/TALENT_FORBIDDEN/);
  await assert.rejects(decide(users.candidateA,emailHash,true,false),/TALENT_FORBIDDEN/);
  assert.equal((await db.query('select count(*)::int n from talent12_network_links')).rows[0].n,0);
  const result=(await decide(users.candidateA)).rows[0].r;
  assert.ok(result.applicationId);assert.equal(result.organizationId,ORG_A);
  assert.equal((await decide(users.candidateA)).rows[0].r.replay,true);
  const assignments=(await db.query('select * from talent02_private.candidate_assignments where candidate_id=$1',[uuid(121)])).rows;
  assert.equal(assignments.length,1);assert.equal(assignments[0].client_id,f.clients[0].id);
  const purposes=(await db.query('select purpose from talent_consent_state where candidate_id=$1 and granted order by purpose',[uuid(121)])).rows.map(r=>r.purpose);
  assert.deepEqual(purposes,['processing','sharing_with_client'],'no implicit CV/assessment/pool reuse');
  assert.equal((await as(users.candidateA,'select * from talent_applications where id=$1',[result.applicationId])).rows.length,1);
 }finally{await f.close();}
});

test('finance subscription receipts retain their original client scope after a plan reassignment',async()=>{
 const f=await integratedFixture(),{db,as,clients}=f;
 try{
  for(const [i,client] of clients.slice(0,2).entries())await db.query('insert into talent_finance_customers values($1,$2,$3)',[ORG_A,client.id,'cus_test_'+i]);
  await db.query("insert into talent_finance_subscriptions(organization_id,client_id,plan,channel,interval,stripe_customer_id,price_id) values($1,$2,'desk','enterprise','month','cus_test_0','price_fixture_only')",[ORG_A,clients[0].id]);
  await db.query("insert into talent_finance_receipts(stripe_invoice_id,organization_id,net_cents,tax_cents,gross_cents) values('in_fixture_1',$1,100,16,116)",[ORG_A]);
  await db.query('update talent_finance_subscriptions set client_id=$1,stripe_customer_id=$2 where organization_id=$3',[clients[1].id,'cus_test_1',ORG_A]);
  await db.query("insert into talent_finance_receipts(stripe_invoice_id,organization_id,net_cents,tax_cents,gross_cents) values('in_fixture_2',$1,100,16,116)",[ORG_A]);
  const rows=(await as(users.ownerA,'select stripe_invoice_id,client_id from talent_finance_receipts')).rows;
  assert.deepEqual(rows,[{stripe_invoice_id:'in_fixture_1',client_id:clients[0].id}]);
  assert.equal((await as(users.ownerB,'select * from talent_finance_receipts')).rows.length,0);
 }finally{await f.close();}
});

test('publication revocation stops fresh application and client grant revocation stops access',async()=>{
 const f=await integratedFixture(),{db,as}=f;
 try{
  await f.publish();assert.equal((await as(users.candidateA,'select * from talent_candidate_vacancies where published')).rows.length,1);
  await f.vacancyCommand('revoke');
  assert.equal((await as(users.candidateA,'select * from talent_candidate_vacancies where published')).rows.length,0);
  await assert.rejects(as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3)',[ORG_A,uuid(121),f.vacancy]),/TALENT_FORBIDDEN/);
  await f.publish();
  await db.query('update talent02_private.account_grants set active=false where organization_id=$1 and account_id=$2 and user_id=$3',[ORG_A,f.clients[0].account,users.ownerA]);
  assert.equal((await as(users.candidateA,'select * from talent_candidate_vacancies where published')).rows.length,0,'approval actor revoked');
  assert.equal((await as(users.ownerA,'select * from talent_clients where id=$1',[f.clients[0].id])).rows.length,0);
  await assert.rejects(f.rpc('talent07_room_command',ORG_A,users.ownerA,{action:'create',vacancyId:f.vacancy}),/TALENT_FORBIDDEN/);
 }finally{await f.close();}
});

test('candidate withdrawal uses CAS and cannot move another candidate or advance themselves',async()=>{
 const f=await integratedFixture(),{as,db}=f;
 try{
  await f.publish();const app=(await as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),f.vacancy])).rows[0].id;
  await assert.rejects(as(users.candidateA,"update talent_applications set stage='withdrawn' where id=$1",[app]),/TALENT_VERSION_CONFLICT/);
  await assert.rejects(as(users.candidateA,"select talent_move_application_v1($1,1,'screening',$2)",[app,crypto.randomUUID()]),/TALENT_FORBIDDEN/);
  const request=crypto.randomUUID();
  await as(users.candidateA,"select talent_move_application_v1($1,1,'withdrawn',$2)",[app,request]);
  assert.equal((await as(users.candidateA,"select talent_move_application_v1($1,1,'withdrawn',$2) r",[app,request])).rows[0].r.replay,true);
  await assert.rejects(as(users.candidateB,"select talent_move_application_v1($1,1,'withdrawn',$2)",[app,crypto.randomUUID()]),/TALENT_NOT_FOUND/);
  assert.equal((await db.query('select stage from talent_applications where id=$1',[app])).rows[0].stage,'withdrawn');
 }finally{await f.close();}
});
