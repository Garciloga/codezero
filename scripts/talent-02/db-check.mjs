import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB,seedSql,uuid,users as u,ids,ORG_A,ORG_B} from '../../tests/fixtures/talent-foundation.mjs';
import {operationsHttp} from '../../lib/talent/operations/http.ts';
import {executeCommand} from '../../lib/talent/operations/executor.ts';
import {TalentError,talentErrorFromDb} from '../../lib/talent/core/index.ts';
const db=new PGlite(), source=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
const schema=readFileSync('scripts/talent-02/schema.sql','utf8');
const as=async(user,fn)=>{await db.exec(`reset role; select set_config('request.jwt.claim.sub','${user??''}',false); set role ${user?'authenticated':'anon'};`);try{return await fn();}finally{await db.exec('reset role');}};
const query=(sql,args=[])=>db.query(sql,args);
const rejects=(p,code)=>assert.rejects(p,e=>String(e.message).includes(code));
const value=r=>r.rows[0]?.value;
let blocks=0; const pass=s=>{blocks++;console.log('PASS '+s);};
const spec={requirements:['Experiencia comprobable'],competencies:['Comunicación'],responsibilities:['Resolver consultas'],observableCriteria:['Confirma entendimiento con el cliente']};
const payload={title:'Customer Support',openings:1,salary_min_cents:null,salary_max_cents:null,currency:'MXN',spec,program_key:'customer_support'};
let clientA,clientA2,clientB;const vac=uuid(700),vacB=uuid(701);
const command=async(actor,client,id,expected,action,data={},request=uuid(800+expected))=>{
 const org=client===clientB?ORG_B:ORG_A;
 const response=await operationsHttp(new Request('http://localhost/api/talent/operations/'+org,{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},
  body:JSON.stringify({action:'vacancy',clientId:client,vacancyId:id,expectedVersion:expected,operation:action,payload:data,requestId:request})}),org,{
   enabled:()=>true,authorize:async()=>({userId:actor}),consume:async()=>true,read:async()=>{throw Error('unexpected read');},
   execute:async(o,c)=>executeCommand(o,c,{
    rpc:async(name,args)=>{
     assert.equal(name,'talent02_vacancy_v1');
     try{return value(await as(actor,()=>query('select public.talent02_vacancy_v1($1,$2,$3,$4,$5,$6,$7::jsonb) as value',
      [args.p_org,args.p_client,args.p_id,args.p_expected,args.p_request,args.p_action,JSON.stringify(args.p_payload)])));}
     catch(e){throw new TalentError(talentErrorFromDb(e.message));}
    },apply:async()=>{throw Error('unexpected application');},move:async()=>{throw Error('unexpected move');},
   }),
  });
 const result=await response.json();if(!response.ok)throw Error(result.code);return result;
};
try{
 await db.exec(BASELINE_STUB);
 await db.exec("create schema codezero_private; alter table public.profiles add column role text not null default 'user';");
 await db.exec(source.slice(source.indexOf('create function codezero_private.is_platform_staff'),source.indexOf('-- ───────────── ENT-IMPORT')));
 await db.exec(source.match(/alter table public\.crm_(?:accounts|contacts|activities) enable row level security;/g).join('\n'));
 await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
 await db.exec(seedSql());
 await rejects(db.exec(schema),'TALENT_PREFLIGHT'); await db.exec('rollback');
 await db.exec("update public.talent_vacancies set status='draft';");
 await db.exec(schema);pass('preflight rejects existing non-draft publication; extension applies on reconciled stub');
 await db.exec(`update public.profiles set role='admin' where id='${u.recruiterA}';`);
 // Exact existing commercial CRM RPC: lead creates only CRM rows, without consent or vacancy.
 const before=(await query('select (select count(*) from talent_vacancies) v,(select count(*) from talent_candidates) c,(select count(*) from talent_consents) s,(select count(*) from talent_billing_events) b')).rows[0];
 const accounts=[];
 for(const name of ['Empresa A','Cliente A2','Empresa B']){
  accounts.push(value(await query("select public.crm_create_account($1,$2,'web','Contacto','contact@example.test',null,null,null,'Contactar',now()) as value",[u.recruiterA,name])));
 }
 const after=(await query('select (select count(*) from talent_vacancies) v,(select count(*) from talent_candidates) c,(select count(*) from talent_consents) s,(select count(*) from talent_billing_events) b')).rows[0];
 assert.deepEqual(after,before);pass('commercial CRM capture creates no vacancy, candidate, consent or charge');
 const contactA=(await query('select id from crm_contacts where account_id=$1',[accounts[0]])).rows[0].id;
 const contactB=(await query('select id from crm_contacts where account_id=$1',[accounts[2]])).rows[0].id;
 for(const [i,org] of [[0,ORG_A],[1,ORG_A],[2,ORG_B]]){
  await query('insert into talent02_private.crm_scopes values($1,$2,$3,$4)',[org,accounts[i],u.recruiterA,'QA enterprise approved scope']);
 }
 for(const [org,account,user,authorize] of [[ORG_A,accounts[0],u.ownerA,true],[ORG_A,accounts[0],u.recruiterA,false],[ORG_A,accounts[1],u.hmA2,false],[ORG_B,accounts[2],u.ownerB,true]]){
  await query('insert into talent02_private.account_grants values($1,$2,$3,true,$4,true)',[org,account,user,authorize]);
 }
 for(const org of [ORG_A,ORG_B]) await query("insert into talent_feature_flags(organization_id,flag,enabled) values($1,'talent.core',true),($1,'talent.pipeline',true)",[org]);
 const provision=[u.recruiterA,ORG_A,accounts[0],u.recruiterA,true,false,u.ownerA,'Business owner approval QA-02'];
 await rejects(as(u.recruiterA,()=>query('select talent02_grant_account_v1($1,$2,$3,$4,$5,$6,$7,$8)',provision)),'permission denied');
 await db.exec('set role service_role');
 await query('select talent02_grant_account_v1($1,$2,$3,$4,$5,$6,$7,$8)',provision);
 await rejects(query('select talent02_grant_account_v1($1,$2,$3,$4,$5,$6,$7,$8)',[...provision.slice(0,6),u.recruiterA,provision[7]]),'TALENT_FORBIDDEN');
 await db.exec('reset role');
 assert.equal((await query('select role from talent_private.member_roles where organization_id=$1 and user_id=$2',[ORG_A,u.recruiterA])).rows[0].role,'recruiter');
 pass('server-only scope provisioning requires business approval; platform operator stays recruiter');
 await rejects(as(u.ownerA,()=>query('select talent02_client_v1($1,$2,$3)',[ORG_A,accounts[0],contactB])),'foreign key');
 clientA=value(await as(u.ownerA,()=>query('select talent02_client_v1($1,$2,$3) as value',[ORG_A,accounts[0],contactA])));
 assert.equal(value(await as(u.recruiterA,()=>query('select talent02_client_v1($1,$2,$3) as value',[ORG_A,accounts[0],contactA]))),clientA);
 clientB=value(await as(u.ownerB,()=>query('select talent02_client_v1($1,$2,$3) as value',[ORG_B,accounts[2],contactB])));
 await query('insert into talent02_private.account_grants values($1,$2,$3,true,true,true)',[ORG_A,accounts[1],u.ownerA]);
 clientA2=value(await as(u.ownerA,()=>query('select talent02_client_v1($1,$2,null) as value',[ORG_A,accounts[1]])));
 await command(u.ownerA,clientA2,uuid(702),0,'create',payload,uuid(902));
 await query('insert into talent02_private.candidate_assignments values($1,$2,$3)',[ORG_A,clientA2,ids.candA2]);
 await query('update talent02_private.account_grants set active=false where user_id=$1 and account_id=$2',[u.ownerA,accounts[1]]);
 pass('client links real CRM account/contact; contact mismatch rejected; repeated creation returns same client');
 assert.equal((await as(u.ownerA,()=>query('select id from crm_accounts'))).rows.length,1);
 assert.equal((await as(u.ownerB,()=>query('select id from talent_clients'))).rows.length,1);
 await rejects(as(u.ownerA,()=>query('select talent02_client_v1($1,$2,null)',[ORG_A,accounts[1]])),'TALENT_FORBIDDEN');
 assert.equal((await as(u.ownerA,()=>query('select id from talent_vacancies where client_id=$1',[clientA2]))).rows.length,0);
 assert.equal((await as(u.recruiterA,()=>query('select id from talent_clients where id=$1',[clientA2]))).rows.length,0);
 await rejects(as(u.ownerA,()=>query('update crm_accounts set stage=\'won\' where id=$1',[accounts[0]])),'permission denied');
 pass('RLS scopes CRM by account, tenant and client; commercial stage cannot be changed through Talent');
 const created=await command(u.recruiterA,clientA,vac,0,'create',payload,uuid(900));assert.equal(created.phase,'draft');
 assert.equal((await command(u.recruiterA,clientA,vac,0,'create',payload,uuid(900))).replay,true);
 await rejects(command(u.recruiterA,clientA,vac,0,'create',{...payload,title:'Changed'},uuid(900)),'TALENT_IDEMPOTENCY_CONFLICT');
 await rejects(as(u.recruiterA,()=>query("update talent_vacancies set status='open' where id=$1",[vac])),'TALENT_FORBIDDEN');
 await rejects(as(u.ownerA,()=>query("update talent_vacancies set status='open' where id=$1",[vac])),'TALENT_FORBIDDEN');
 await rejects(as(u.recruiterA,()=>query("select talent02_vacancy_v1($1,$2,$3,null,$4,'save',$5::jsonb)",[ORG_A,clientA,vac,uuid(990),JSON.stringify(payload)])),'TALENT_INVALID_INPUT');
 await rejects(command(u.recruiterA,clientA,vac,1,'publish'),'TALENT_INVALID_TRANSITION');
 pass('draft + Architect persist; create retry is idempotent; direct and RPC publication without authorization denied');
 await rejects(command(u.recruiterA,clientA,vac,2,'save',payload),'TALENT_VERSION_CONFLICT');
 let r=await command(u.recruiterA,clientA,vac,1,'save',{...payload,title:'Support Lead'}); assert.equal(r.version,2);
 r=await command(u.recruiterA,clientA,vac,r.version,'submit');
 await rejects(command(u.ownerA,clientA,vac,r.version,'authorize',{evidence:'Approved contract QA'}),'TALENT_FORBIDDEN');
 r=await command(u.recruiterA,clientA,vac,r.version,'review');
 await rejects(command(u.recruiterA,clientA,vac,r.version,'authorize',{evidence:'Approved contract QA'}),'TALENT_FORBIDDEN');
 r=await command(u.ownerA,clientA,vac,r.version,'authorize',{evidence:'Enterprise authorization QA-02'});
 pass('CAS, review prerequisite and explicit business publication permission enforced');
 await as(u.recruiterA,()=>query("update talent_vacancies set title='Edited after authorization' where id=$1",[vac]));
 assert.equal((await as(u.recruiterA,()=>query('select phase from talent02_briefs where vacancy_id=$1',[vac]))).rows[0].phase,'draft');
 await rejects(as(u.recruiterA,()=>query("update talent_vacancies set status='open' where id=$1",[vac])),'TALENT_FORBIDDEN');
 r.version++;
 r=await command(u.recruiterA,clientA,vac,r.version,'submit');
 r=await command(u.recruiterA,clientA,vac,r.version,'review');
 r=await command(u.ownerA,clientA,vac,r.version,'authorize',{evidence:'Enterprise authorization QA-03'});
 await query('update talent02_private.account_grants set authorize_publication=false where user_id=$1',[u.ownerA]);
 await rejects(command(u.recruiterA,clientA,vac,r.version,'publish'),'TALENT_FORBIDDEN');
 await query('update talent02_private.account_grants set authorize_publication=true where user_id=$1',[u.ownerA]);
 await query("update profiles set status='suspended' where id=$1",[u.ownerA]);
 await rejects(command(u.recruiterA,clientA,vac,r.version,'publish'),'TALENT_FORBIDDEN');
 await query("update profiles set status='active' where id=$1",[u.ownerA]);
 r=await command(u.recruiterA,clientA,vac,r.version,'publish',{},uuid(999)); assert.equal(r.phase,'published');
 assert.equal((await command(u.recruiterA,clientA,vac,r.version-1,'publish',{},uuid(999))).replay,true);
 await rejects(command(u.recruiterA,clientA,vac,r.version,'save',payload),'TALENT_INVALID_TRANSITION');
 r=await command(u.recruiterA,clientA,vac,r.version,'revoke');assert.equal(r.phase,'draft');
 assert.equal((await as(u.recruiterA,()=>query('select status from talent_vacancies where id=$1',[vac]))).rows[0].status,'draft');
 r=await command(u.recruiterA,clientA,vac,r.version,'save',{...payload,title:'Revised published vacancy'});
 await rejects(command(u.recruiterA,clientA,vac,r.version,'publish'),'TALENT_INVALID_TRANSITION');
 r=await command(u.recruiterA,clientA,vac,r.version,'submit');r=await command(u.recruiterA,clientA,vac,r.version,'review');
 r=await command(u.ownerA,clientA,vac,r.version,'authorize',{evidence:'Enterprise authorization QA-04'});
 r=await command(u.recruiterA,clientA,vac,r.version,'publish');
 assert.equal(r.id,vac);
 const versions=await as(u.ownerA,()=>query("select definition->'vacancy'->>'title' as title from talent02_brief_versions where vacancy_id=$1 and definition->'brief'->>'phase'='authorized'",[vac]));
 assert.ok(versions.rows.some(v=>v.title==='Support Lead'));assert.ok(versions.rows.some(v=>v.title==='Revised published vacancy'));
 await rejects(as(u.ownerA,()=>query('delete from talent02_brief_versions where vacancy_id=$1',[vac])),'permission denied');
 pass('editing invalidates authorization; revoked approver blocks publication; authorized publish and retry work');
 await query('insert into talent02_private.candidate_assignments values($1,$2,$3)',[ORG_A,clientA,ids.candA]);
 const app=await as(u.recruiterA,()=>query('insert into talent_applications(organization_id,vacancy_id,candidate_id,created_by) values($1,$2,$3,$4) returning id',[ORG_A,vac,ids.candA,u.recruiterA]));
 const applicationId=app.rows[0].id;
 await rejects(as(u.recruiterA,()=>query('insert into talent_applications(organization_id,vacancy_id,candidate_id,created_by) values($1,$2,$3,$4)',[ORG_A,vac,ids.candA,u.recruiterA])),'duplicate key');
 await rejects(as(u.recruiterA,()=>query('insert into talent_applications(organization_id,vacancy_id,candidate_id,created_by) values($1,$2,$3,$4)',[ORG_A,vac,ids.candA2,u.recruiterA])),'TALENT_FORBIDDEN');
 pass('application links existing authorized candidate; duplicate and unauthorized candidate rejected');
 const move=()=>as(u.recruiterA,()=>query("select talent_move_application_v1($1,1,'screening',$2) as value",[applicationId,uuid(1001)])).then(value);
 assert.equal((await move()).replay,false);assert.equal((await move()).replay,true);
 await rejects(as(u.recruiterA,()=>query("select talent_move_application_v1($1,1,'interview',$2)",[applicationId,uuid(1002)])),'TALENT_VERSION_CONFLICT');
 await rejects(as(u.recruiterA,()=>query("select talent_move_application_v1($1,1,'assessment',$2)",[applicationId,uuid(1001)])),'TALENT_IDEMPOTENCY_CONFLICT');
 pass('real shared SQL pipeline move, replay, version conflict and idempotency conflict');
 assert.equal((await as(u.ownerB,()=>query('select id from talent_applications where id=$1',[applicationId]))).rows.length,0);
 assert.equal((await as(u.ownerA,()=>query('select id from talent_candidates'))).rows.length,1);
 assert.equal((await as(u.hmA2,()=>query('select id from talent_candidates'))).rows.length,0);
 await rejects(as(u.recruiterA,()=>query('insert into talent02_audit(organization_id,client_id,entity_id,entity,action,summary) values($1,$2,$3,\'fake\',\'fake\',\'{}\')',[ORG_A,clientA,vac])),'permission denied');
 assert.ok((await as(u.recruiterA,()=>query('select * from talent02_audit where client_id=$1',[clientA]))).rows.length>0);
 pass('cross-tenant/client candidate and application isolation; audit append-only for users');
 const followup=()=>as(u.recruiterA,()=>query("select talent02_followup_v1($1,$2,$3,'Commercial followup','Authorized next step',null) as value",[ORG_A,accounts[0],uuid(1200)])).then(value);
 assert.equal(await followup(),await followup());
 await rejects(as(u.recruiterA,()=>query("select talent02_followup_v1($1,$2,$3,'Changed followup','Authorized next step',null)",[ORG_A,accounts[0],uuid(1200)])),'TALENT_IDEMPOTENCY_CONFLICT');
 pass('commercial capture → scoped CRM followup → explicit client/vacancy action');
 await query("update talent_feature_flags set enabled=false where organization_id=$1 and flag='talent.pipeline'",[ORG_A]);
 assert.equal((await as(u.recruiterA,()=>query('select id from crm_accounts'))).rows.length,0);
 await rejects(command(u.recruiterA,clientA,vac,r.version,'close'),'TALENT_FORBIDDEN');
 await query("update talent_feature_flags set enabled=true where organization_id=$1 and flag='talent.pipeline'",[ORG_A]);
 await query('update talent02_private.account_grants set active=false where user_id=$1',[u.recruiterA]);
 assert.equal((await as(u.recruiterA,()=>query('select id from talent_vacancies'))).rows.length,0);
 await query('update talent02_private.account_grants set active=true where user_id=$1',[u.recruiterA]);
 await query('update organization_memberships set active=false where user_id=$1 and organization_id=$2',[u.recruiterA,ORG_A]);
 assert.equal((await as(u.recruiterA,()=>query('select id from crm_accounts'))).rows.length,0);
 pass('org flag, account grant and membership revocation deny next operation');
 r=await command(u.ownerA,clientA,vac,r.version,'close');assert.equal(r.phase,'closed');
 await rejects(as(u.ownerA,()=>query("update talent_vacancies set status='open' where id=$1",[vac])),'TALENT_FORBIDDEN');
 await rejects(command(u.ownerA,clientA,vac,r.version,'save',payload),'TALENT_INVALID_TRANSITION');
 pass('closed vacancy cannot publish or edit');
 const countBefore=(await query('select count(*)::int n from talent_candidates')).rows[0].n;
 await db.exec(readFileSync('scripts/talent-02/rollback.sql','utf8'));
 assert.equal((await query('select count(*)::int n from talent_candidates')).rows[0].n,countBefore);
 assert.equal((await query('select count(*)::int n from talent_applications where id=$1',[applicationId])).rows[0].n,1);
 // Reapplication requires explicit status reconciliation; exercise in disposable DB only.
 await db.exec("update talent_vacancies set status='draft';");
 await db.exec(schema);pass('rollback preserves shared candidates/applications/CRM; proposal reapplies after explicit reconciliation');
 console.log(`ALL ${blocks} TALENT 02 DB BLOCKS PASSED (PGlite; baseline stub, not hosted QA)`);
}catch(error){console.error('DB FAIL',error.message,error.where??'');process.exitCode=1;}finally{await db.close();}
