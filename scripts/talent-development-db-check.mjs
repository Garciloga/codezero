import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB,seedSql,users as u,ids,ORG_A as A,ORG_B as B,uuid} from '../tests/fixtures/talent-foundation.mjs';
const db=new PGlite();
let checks=0;
const pass=message=>{checks++;console.log('PASS '+message);};
const rejects=(p,pattern)=>assert.rejects(p,e=>String(e.message).includes(pattern));
async function as(actor,role,run){
 await db.exec(`reset role;select set_config('request.jwt.claim.sub','${actor??''}',false);set role ${role};`);
 try{return await run();}finally{await db.exec('reset role');}
}
const command=(actor,action,version,data={},org=A,id=uuid(800))=>as(actor,'service_role',()=>db.query(
 'select public.talent_development_command_v1($1,$2,$3,$4,$5,$6) as id',[org,actor,action,id,version,JSON.stringify(data)]));
const count=(actor,table,org=A)=>as(actor,'authenticated',async()=>Number((await db.query(`select count(*)::int as n from public.${table} where organization_id=$1`,[org])).rows[0].n));
const revision=async()=>Number((await db.query('select version from public.talent_development_bridges where id=$1',[uuid(800)])).rows[0].version);
const review=phase=>({phase,retained:true,adaptation:'on_track',summary:'Objetivo revisado, siguiente actividad acordada.',next_review_on:'2099-01-01'});
try{
 await db.exec(BASELINE_STUB);
 await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
 await db.exec(`alter table public.organization_memberships add column learning_position_key text;
 create table public.learning_job_profiles(position_key text,version integer,primary key(position_key,version));
 insert into public.learning_job_profiles values('customer_success',1),('account_manager',1),('manager_team_lead',1);
 grant select on public.organization_memberships,public.organizations,public.learning_job_profiles to authenticated,service_role;
 grant update on public.organization_memberships to service_role;`);
 await db.exec(readFileSync('docs/talent/sql/posthire-proposal.sql','utf8'));
 await db.exec(seedSql());
 await db.exec(`insert into public.organization_memberships(organization_id,user_id,role) values('${A}','${u.candidateA}','learner');
 insert into public.talent_feature_flags(organization_id,flag,enabled) values('${A}','talent.core',true),('${A}','talent.outcomes',true),('${B}','talent.core',true),('${B}','talent.outcomes',true);`);
 // A real hired placement through the foundation state machine.
 await db.exec(`update public.talent_offers set status='accepted' where application_id='${ids.appA}';
 update public.talent_applications set stage='screening' where id='${ids.appA}';
 update public.talent_applications set stage='interview' where id='${ids.appA}';
 update public.talent_applications set stage='shortlisted' where id='${ids.appA}';
 update public.talent_applications set stage='offer' where id='${ids.appA}';
 update public.talent_applications set stage='hired' where id='${ids.appA}';
 insert into public.talent_placements(id,organization_id,application_id,offer_id,start_date,fee_cents)
 select '${uuid(700)}','${A}','${ids.appA}',id,current_date-100,0 from public.talent_offers where application_id='${ids.appA}';`);
 await db.exec(`insert into public.talent_offers(id,organization_id,application_id,status,salary_cents) values('${uuid(702)}','${A}','${ids.appA2}','draft',100);
 insert into public.talent_placements(id,organization_id,application_id,offer_id,start_date,fee_cents) values('${uuid(701)}','${A}','${ids.appA2}','${uuid(702)}',current_date,0);`);
 const invite={placement_id:uuid(700),position_key:'customer_success'};
 await rejects(command(u.ownerA,'invite',0,{...invite,placement_id:uuid(701)}),'TALENT_HIRE_REQUIRES_ACCEPTED_OFFER');
 await rejects(command(u.recruiterA,'invite',0,invite),'TALENT_FORBIDDEN');
 await rejects(command(u.ownerB,'invite',0,invite,B),'TALENT_NOT_FOUND');
 await db.exec(`update public.organization_memberships set active=false where organization_id='${A}' and user_id='${u.candidateA}'`);
 await rejects(command(u.ownerA,'invite',0,invite),'TALENT_FORBIDDEN');
 await db.exec(`update public.organization_memberships set active=true where organization_id='${A}' and user_id='${u.candidateA}'`);
 await command(u.ownerA,'invite',0,invite);
 pass('invite requires hired placement, confirmed identity and active same-tenant membership; recruiter and foreign tenant denied');
 let row=(await db.query('select * from public.talent_development_bridges')).rows[0];
 assert.equal(row.state,'invited');assert.equal(row.skills_shared,false);assert.equal(row.mobility_shared,false);assert.equal(row.accepted_at,null);
 await rejects(command(u.ownerA,'review',1,review(30)),'TALENT_FORBIDDEN');
 await rejects(command(u.ownerA,'consent',1,{enroll:true,policy_version:'talent-development-v1'}),'TALENT_FORBIDDEN');
 await rejects(command(u.candidateA,'consent',1,{enroll:true,policy_version:'old'}),'TALENT_INVALID_INPUT');
 await command(u.candidateA,'consent',1,{enroll:true,skills_shared:false,mobility_shared:true,policy_version:'talent-development-v1'});
 row=(await db.query('select * from public.talent_development_bridges')).rows[0];assert.equal(row.state,'active');assert.equal(row.mobility_shared,false);
 pass('explicit self-only consent, current policy, mobility cannot imply learning disclosure');
 await rejects(command(u.ownerA,'review',1,review(30)),'TALENT_VERSION_CONFLICT');
 await rejects(command(u.ownerA,'review',2,review(60)),'TALENT_INVALID_TRANSITION');
 await db.exec('update public.talent_development_bridges set start_date=current_date where id=$1'.replace('$1',`'${uuid(800)}'`));
 await rejects(command(u.ownerA,'review',2,review(30)),'TALENT_INVALID_TRANSITION');
 await db.exec('update public.talent_development_bridges set start_date=current_date-100 where id=$1'.replace('$1',`'${uuid(800)}'`));
 await command(u.candidateA,'review',2,review(30));
 assert.equal((await db.query('select count(*)::int n from public.talent_outcomes')).rows[0].n,0);
 await command(u.ownerA,'review',3,review(30));
 await command(u.ownerA,'review',4,review(60));
 await command(u.ownerA,'review',5,review(90));
 assert.deepEqual((await db.query("select phase from public.talent_development_reviews where source='observed' order by phase")).rows.map(r=>r.phase),[30,60,90]);
 assert.equal((await db.query('select count(*)::int n from public.talent_outcomes')).rows[0].n,3);
 await rejects(command(u.ownerA,'review',6,review(90)),'unique constraint');
 assert.equal(await revision(),6);
 pass('sequential 30/60/90, CAS conflicts and atomic duplicate rollback; self report separated from canonical observed outcomes');
 await rejects(command(u.ownerA,'position_changed',6,{position_key:'account_manager',vacancy_id:ids.vacancyB}),'TALENT_NOT_FOUND');
 await command(u.ownerA,'position_changed',6,{position_key:'account_manager',vacancy_id:ids.vacancyA2});
 await command(u.ownerA,'promoted',7,{position_key:'manager_team_lead',vacancy_id:ids.vacancyA2});
 const positions=(await db.query("select kind,position_key,profile_version from public.talent_development_events where kind in ('invited','position_changed','promoted') order by version")).rows;
 assert.deepEqual(positions.map(r=>r.position_key),['customer_success','account_manager','manager_team_lead']);
 assert.ok(positions.every(r=>r.profile_version===1));
 assert.equal((await db.query('select learning_position_key from public.organization_memberships where organization_id=$1 and user_id=$2',[A,u.candidateA])).rows[0].learning_position_key,'manager_team_lead');
 pass('tenant-scoped vacancy, role changes, promotion, canonical membership update and preserved temporal/profile-version history');
 for(const table of ['talent_development_bridges','talent_development_reviews','talent_development_events']){
  assert.ok(await count(u.candidateA,table)>0);
  assert.ok(await count(u.ownerA,table)>0);
  assert.equal(await count(u.ownerB,table),0);assert.equal(await count(u.outsider,table),0);assert.equal(await count(u.recruiterA,table),0);
  await rejects(as(null,'anon',()=>db.query(`select * from public.${table}`)),'permission denied');
  await rejects(as(u.candidateA,'authenticated',()=>db.query(`delete from public.${table}`)),'permission denied');
 }
 await rejects(as(u.candidateA,'authenticated',()=>db.query('select public.talent_development_command_v1($1,$2,$3,$4,$5,$6)',[A,u.ownerA,'review',uuid(800),8,'{}'])),'permission denied');
 pass('RLS self/authorized owner only; unrelated staff, foreign tenant, outsider, anon and direct RPC/ledger mutations denied');
 await command(u.candidateA,'consent',8,{enroll:true,skills_shared:true,mobility_shared:true,policy_version:'talent-development-v1'});
 await command(u.candidateA,'consent',9,{enroll:false,skills_shared:true,mobility_shared:true,policy_version:'talent-development-v1'});
 row=(await db.query('select * from public.talent_development_bridges')).rows[0];assert.equal(row.state,'withdrawn');assert.equal(row.skills_shared,false);assert.equal(row.mobility_shared,false);
 await rejects(command(u.ownerA,'review',10,review(30)),'TALENT_FORBIDDEN');
 await db.exec(`update public.talent_feature_flags set enabled=false where organization_id='${A}' and flag='talent.outcomes'`);
 await rejects(command(u.candidateA,'consent',10,{enroll:true,policy_version:'talent-development-v1'}),'TALENT_DISABLED');
 await db.exec(`update public.organization_memberships set active=false where organization_id='${A}' and user_id='${u.candidateA}'`);
 assert.equal(await count(u.candidateA,'talent_development_bridges'),0);
 pass('revocation stops sharing and progression; tenant flag and membership removal fail closed immediately');
 const def=(await db.query("select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prosecdef and proname like '%development%' ")).rows;
 assert.deepEqual(def,[]);
 assert.equal((await db.query("select count(*)::int n from pg_class where relname like 'talent_development_%' and relkind='r' and not relrowsecurity")).rows[0].n,0);
 pass('no added SECURITY DEFINER and RLS enabled on every extension table');
 await db.exec(readFileSync('docs/talent/sql/posthire-proposal.down.sql','utf8'));
 assert.equal((await db.query("select to_regclass('public.talent_development_bridges') as t")).rows[0].t,null);
 assert.ok((await db.query("select to_regclass('public.talent_placements') as t")).rows[0].t);
 await db.exec(readFileSync('docs/talent/sql/posthire-proposal.sql','utf8'));
 pass('extension rollback/reapply leaves foundation intact (destructive extension rollback is disposable QA only)');
 console.log(`${checks} database scenarios passed (disposable baseline stub, no production).`);
}finally{await db.close();}
