import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {suiteLeadIntake,parseSuiteLead} from '../lib/suite-lead-intake.ts';
import {formToken} from '../lib/talent/commercial/intake.ts';
import {commercialDb,ACTOR} from './fixtures/talent-commercial-db.mjs';
const secret='qa-only-suite-secret-'.repeat(3),now=Date.UTC(2026,10,3,14,10);
const form=(changes={})=>new URLSearchParams({company:'Empresa Suite QA',name:'Contacto QA',email:'suite@example.test',solution:'intelligence',source:'demo',consent:'yes',token:formToken(secret,now-3000),...changes});
const request=(body,origin='https://qa.local')=>new Request('https://qa.local/api/commercial/leads',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body});
test('public lead HTTP → actual CRM SQL: exact retries and repeated contact update one account, owner notifications, consent and private receipts',async()=>{
 const qa=await commercialDb();try{
  await qa.db.exec(`reset role;create table user_inbox_notifications(user_id uuid,dedupe_key text,category text,title text,href text,unique(user_id,dedupe_key));grant select,insert on user_inbox_notifications to service_role;`);
  const communications=readFileSync('supabase/migrations/20261103125656_master_suite_communications.sql','utf8');
  await qa.db.exec(communications.slice(communications.indexOf('create function codezero_private.notify_new_prospect'),communications.lastIndexOf('commit;')));
  await qa.db.exec(readFileSync('supabase/migrations/20261103130043_master_suite_lead_intake.sql','utf8'));
  await qa.db.exec('set role service_role');
  const deps={secret,origin:'https://qa.local',now,consume:async()=>true,save:async(lead,key)=>{await qa.db.query('select capture_suite_lead($1,$2,$3,$4,$5,$6,$7)',[ACTOR,key,lead.company,lead.name,lead.email,lead.solution,lead.origin]);}};
  const body=form();assert.equal((await suiteLeadIntake(request(body),deps)).status,201);assert.equal((await suiteLeadIntake(request(body),deps)).status,201);
  assert.equal((await qa.db.query('select count(*)::int n from crm_accounts')).rows[0].n,1);assert.equal((await qa.db.query('select count(*)::int n from suite_lead_receipts')).rows[0].n,1);
  assert.equal((await qa.db.query('select count(*)::int n from user_inbox_notifications')).rows[0].n,1);
  assert.equal((await suiteLeadIntake(request(form({source:'quote'})),deps)).status,201);
  assert.equal((await qa.db.query('select count(*)::int n from crm_accounts')).rows[0].n,1);assert.equal((await qa.db.query('select count(*)::int n from user_inbox_notifications')).rows[0].n,2);
  const activities=await qa.db.query("select metadata from crm_activities where kind='note'");assert.equal(activities.rows.length,2);assert.equal(activities.rows[0].metadata.consent,'suite-contact-v1');
  assert.equal((await suiteLeadIntake(request(form(),'https://evil.local'),deps)).status,403);assert.equal((await suiteLeadIntake(request(form({consent:'no'})),deps)).status,422);
  await qa.db.exec('reset role;set role anon');await assert.rejects(()=>qa.db.query('select * from suite_lead_receipts'));
  await assert.rejects(()=>qa.db.query('select capture_suite_lead($1,$2,$3,$4,$5,$6,$7)',[ACTOR,'a'.repeat(64),'Empresa QA','Persona QA','qa@example.test','suite','contact']));
 }finally{await qa.db.close();}
});
test('intake rejects duplicate scalars, forged solutions, bot traps and missing setup',async()=>{
 const f=new FormData();for(const [key,value]of form())f.set(key,value);f.append('email','other@example.test');assert.equal(parseSuiteLead(f),null);
 const deps={secret,origin:'https://qa.local',now,consume:async()=>true,save:async()=>{throw Error('unexpected');}};
 assert.equal((await suiteLeadIntake(request(form({solution:'owner-access'})),deps)).status,422);
 assert.equal((await suiteLeadIntake(request(form({website:'bot'})),deps)).status,422);
 assert.equal((await suiteLeadIntake(request(form()),{...deps,secret:undefined})).status,503);
});
